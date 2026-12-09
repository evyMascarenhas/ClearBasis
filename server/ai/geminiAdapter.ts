import { AI_PROVIDER_CATALOG } from '../../shared/domain/config.ts';
import { createServerLog } from '../observability/serverLogger.ts';
import {
  AiProviderError,
  dedupeSources,
  type AiConnectionTestResult,
  type AiDocumentExtractionResult,
  type AiDocumentPart,
  type AiMarketCompsResult,
  type AiProviderPort,
} from './types.ts';

const log = createServerLog('AI:Gemini');

type GeminiSdkModule = typeof import('@google/genai');
type GeminiClient = InstanceType<GeminiSdkModule['GoogleGenAI']>;

export interface GeminiAdapterOptions {
  apiKey: string;
  model?: string;
  loadSdk?: () => Promise<GeminiSdkModule>;
}

const RETIRED_GEMINI_MODEL_PATTERN =
  /^(?:models\/)?(?:gemini-1\.5-|gemini-2\.0-|gemini-2\.5-|gemini-pro$|gemini-3\.1-flash-lite$)/i;

function normalizeGeminiModel(rawModel?: string): string {
  const trimmed = rawModel?.trim() || '';
  if (!trimmed || RETIRED_GEMINI_MODEL_PATTERN.test(trimmed)) {
    return AI_PROVIDER_CATALOG.gemini.defaultModel;
  }
  return trimmed.replace(/^models\//i, '');
}

/**
 * Google Gemini Adapter implementing AiProviderPort.
 * Supports Google Search grounding for market comps and multimodal PDF/image extraction.
 */
export class GeminiAdapter implements AiProviderPort {
  public readonly id = 'gemini' as const;
  public readonly model: string;
  private readonly apiKey: string;
  private readonly loadSdk: () => Promise<GeminiSdkModule>;

  constructor(options: GeminiAdapterOptions) {
    this.apiKey = options.apiKey.trim();
    this.model = normalizeGeminiModel(options.model);
    this.loadSdk = options.loadSdk ?? (() => import('@google/genai'));
  }

  private async createClient(): Promise<GeminiClient> {
    const { GoogleGenAI } = await this.loadSdk();
    return new GoogleGenAI({
      apiKey: this.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  private mapError(err: unknown): AiProviderError {
    if (err instanceof AiProviderError) return err;
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return new AiProviderError('gemini', 'RATE_LIMITED', 429, msg);
    }
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('401')) {
      return new AiProviderError('gemini', 'AUTH_INVALID', 401, msg);
    }
    if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand') || msg.includes('overloaded')) {
      return new AiProviderError('gemini', 'UNAVAILABLE', 503, msg);
    }
    return new AiProviderError('gemini', 'UPSTREAM_ERROR', 502, msg);
  }

  private isModelNotFound(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err);
    return msg.includes('NOT_FOUND') || msg.includes('404') || msg.includes('no longer available');
  }

  private async generateWithFallback(
    ai: GeminiClient,
    buildRequest: (modelName: string) => Parameters<GeminiClient['models']['generateContent']>[0]
  ) {
    const candidateModels = Array.from(
      new Set([this.model, 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'])
    );
    let lastErr: unknown = null;

    for (const modelName of candidateModels) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        const started = Date.now();
        try {
          const response = await ai.models.generateContent(buildRequest(modelName));
          log.debug('generate.ok', { model: modelName, attempt, durationMs: Date.now() - started });
          return { response, usedModel: modelName };
        } catch (err: unknown) {
          lastErr = err;
          if (this.isModelNotFound(err)) {
            log.warn('generate.model_not_found_fallback', { model: modelName });
            break; // Try next active model immediately
          }
          const mapped = this.mapError(err);
          if (mapped.code === 'RATE_LIMITED') {
            log.warn('generate.rate_limited_fallback', { model: modelName });
            break; // Try next fallback model immediately
          }
          if (mapped.code === 'UNAVAILABLE') {
            log.warn('generate.unavailable_retry', { model: modelName, attempt });
            if (attempt < 2) {
              await new Promise((resolve) => setTimeout(resolve, attempt * 900));
              continue;
            }
            break;
          }
          log.error('generate.failed', { model: modelName, code: mapped.code });
          throw mapped;
        }
      }
    }

    throw this.mapError(lastErr ?? new Error('503 UNAVAILABLE'));
  }

  public async searchMarketComps(req: {
    systemInstruction: string;
    userPrompt: string;
  }): Promise<AiMarketCompsResult> {
    const ai = await this.createClient();
    const { response, usedModel } = await this.generateWithFallback(ai, (modelName) => ({
      model: modelName,
      contents: req.userPrompt,
      config: {
        systemInstruction: req.systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    }));

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = dedupeSources(
      chunks.map((c) => ({ title: c.web?.title, uri: c.web?.uri }))
    );

    return {
      rawText: response.text ?? '',
      sources,
      provider: 'gemini',
      model: usedModel,
      usedWebSearch: true,
    };
  }

  public async extractDocuments(req: {
    promptText: string;
    parts: AiDocumentPart[];
    geminiResponseSchema?: Record<string, unknown>;
  }): Promise<AiDocumentExtractionResult> {
    const ai = await this.createClient();
    const geminiParts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    for (const part of req.parts) {
      if (part.kind === 'binary' && part.base64Data) {
        geminiParts.push({ text: `[Uploaded File: ${part.fileName}]` });
        geminiParts.push({
          inlineData: {
            mimeType: part.mimeType,
            data: part.base64Data,
          },
        });
      } else {
        geminiParts.push({
          text: `[Uploaded File: ${part.fileName}]\n${part.text ?? ''}`,
        });
      }
    }
    geminiParts.push({ text: req.promptText });

    const config: Record<string, unknown> = {
      responseMimeType: 'application/json',
    };
    if (req.geminiResponseSchema) {
      config.responseSchema = req.geminiResponseSchema;
    }

    const { response, usedModel } = await this.generateWithFallback(ai, (modelName) => ({
      model: modelName,
      contents: [{ role: 'user', parts: geminiParts }],
      config,
    }));

    return {
      rawText: response.text ?? '',
      provider: 'gemini',
      model: usedModel,
    };
  }

  public async testConnection(): Promise<AiConnectionTestResult> {
    const started = Date.now();
    try {
      const ai = await this.createClient();
      const { usedModel } = await this.generateWithFallback(ai, (modelName) => ({
        model: modelName,
        contents: 'Reply with OK.',
      }));
      return {
        ok: true,
        provider: 'gemini',
        model: usedModel,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      throw this.mapError(err);
    }
  }
}

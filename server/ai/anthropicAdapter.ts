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

const log = createServerLog('AI:Anthropic');
const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

export interface AnthropicAdapterOptions {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

interface AnthropicResponsePayload {
  content?: Array<{
    type?: string;
    text?: string;
    citations?: Array<{
      url?: string;
      title?: string;
    }>;
    content?: Array<{
      type?: string;
      url?: string;
      title?: string;
    }>;
  }>;
  error?: { type?: string; message?: string };
}

function extractAnthropicTextAndSources(payload: AnthropicResponsePayload): {
  text: string;
  sources: Array<{ title?: string; uri?: string }>;
} {
  const texts: string[] = [];
  const sources: Array<{ title?: string; uri?: string }> = [];

  for (const block of payload.content ?? []) {
    if (block.type === 'text' && typeof block.text === 'string') {
      texts.push(block.text);
      for (const cite of block.citations ?? []) {
        if (cite.url) {
          sources.push({ title: cite.title, uri: cite.url });
        }
      }
    } else if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
      for (const item of block.content) {
        if (item.url) {
          sources.push({ title: item.title, uri: item.url });
        }
      }
    }
  }

  return { text: texts.join('\n').trim(), sources };
}

/**
 * Anthropic (Claude) Adapter implementing AiProviderPort via the Messages API.
 * Uses native fetch, supports Claude's web_search_20250305 server tool for market comps,
 * and native PDF `document` + `image` base64 content blocks for document extraction.
 */
export class AnthropicAdapter implements AiProviderPort {
  public readonly id = 'anthropic' as const;
  public readonly model: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AnthropicAdapterOptions) {
    this.apiKey = options.apiKey.trim();
    this.model = options.model?.trim() || AI_PROVIDER_CATALOG.anthropic.defaultModel;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async postMessages(body: Record<string, unknown>): Promise<AnthropicResponsePayload> {
    const started = Date.now();
    const resp = await this.fetchImpl(ANTHROPIC_MESSAGES_URL, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = (await resp.json().catch(() => ({}))) as AnthropicResponsePayload;
    if (!resp.ok) {
      const msg = data.error?.message || `Anthropic API error (${resp.status})`;
      log.warn('messages.failed', { model: this.model, status: resp.status, durationMs: Date.now() - started });
      if (resp.status === 401 || resp.status === 403) {
        throw new AiProviderError('anthropic', 'AUTH_INVALID', resp.status, msg);
      }
      if (resp.status === 429) {
        throw new AiProviderError('anthropic', 'RATE_LIMITED', 429, msg);
      }
      if (resp.status === 529 || resp.status === 503 || resp.status === 502) {
        throw new AiProviderError('anthropic', 'UNAVAILABLE', 503, msg);
      }
      throw new AiProviderError('anthropic', 'UPSTREAM_ERROR', 502, msg);
    }

    log.debug('messages.ok', { model: this.model, durationMs: Date.now() - started });
    return data;
  }

  public async searchMarketComps(req: {
    systemInstruction: string;
    userPrompt: string;
  }): Promise<AiMarketCompsResult> {
    let usedWebSearch = true;
    let payload: AnthropicResponsePayload;

    try {
      payload = await this.postMessages({
        model: this.model,
        max_tokens: 4096,
        system: req.systemInstruction,
        tools: [
          {
            type: 'web_search_20250305',
            name: 'web_search',
            max_uses: 5,
          },
        ],
        messages: [{ role: 'user', content: req.userPrompt }],
      });
    } catch (err) {
      // If web_search is not enabled on the user's Anthropic workspace, fall back gracefully
      if (err instanceof AiProviderError && err.code === 'UPSTREAM_ERROR') {
        usedWebSearch = false;
        payload = await this.postMessages({
          model: this.model,
          max_tokens: 4096,
          system: req.systemInstruction,
          messages: [{ role: 'user', content: req.userPrompt }],
        });
      } else {
        throw err;
      }
    }

    const { text, sources } = extractAnthropicTextAndSources(payload);
    return {
      rawText: text,
      sources: dedupeSources(sources),
      provider: 'anthropic',
      model: this.model,
      usedWebSearch,
    };
  }

  public async extractDocuments(req: {
    promptText: string;
    parts: AiDocumentPart[];
  }): Promise<AiDocumentExtractionResult> {
    const content: Array<Record<string, unknown>> = [];

    for (const part of req.parts) {
      if (part.kind === 'binary' && part.base64Data) {
        content.push({ type: 'text', text: `[Uploaded File: ${part.fileName}]` });
        if (part.mimeType === 'application/pdf') {
          content.push({
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: part.base64Data,
            },
          });
        } else {
          content.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: part.mimeType,
              data: part.base64Data,
            },
          });
        }
      } else {
        content.push({
          type: 'text',
          text: `[Uploaded File: ${part.fileName}]\n${part.text ?? ''}`,
        });
      }
    }

    const jsonSchemaHint = `${req.promptText}

Return ONLY a single valid JSON object (no markdown fences or commentary) matching:
{
  "summary": "string",
  "extractedFields": [{ "fieldKey": "purchasePrice|downPaymentDollar|buyerClosingDollar|interestRate|loanTermYears|monthsOwned|remainingBalance|annualPropertyTax|annualInsurance|monthlyCondoFees|fixedSellingCosts|propertyAddress|bedrooms|bathrooms|sqft", "rawValue": "string", "numericValue": 0, "sourceFile": "string", "evidence": "string", "confidence": "High|Medium|Low" }],
  "extractedImprovements": [{ "name": "string", "category": "kitchen_bath|roof_exterior|systems_mechanical|flooring_interior|addition_structural|landscaping_outdoor|other", "cost": 0, "sourceFile": "string", "evidence": "string", "confidence": "High|Medium|Low" }],
  "warnings": ["string"]
}`;

    content.push({ type: 'text', text: jsonSchemaHint });

    const payload = await this.postMessages({
      model: this.model,
      max_tokens: 4096,
      messages: [{ role: 'user', content }],
    });

    const { text } = extractAnthropicTextAndSources(payload);
    return {
      rawText: text,
      provider: 'anthropic',
      model: this.model,
    };
  }

  public async testConnection(): Promise<AiConnectionTestResult> {
    const started = Date.now();
    await this.postMessages({
      model: this.model,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'Reply with OK.' }],
    });
    return {
      ok: true,
      provider: 'anthropic',
      model: this.model,
      latencyMs: Date.now() - started,
    };
  }
}

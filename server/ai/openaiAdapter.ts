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

const log = createServerLog('AI:OpenAI');
const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';

export interface OpenAiAdapterOptions {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

interface OpenAiResponsePayload {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{
        type?: string;
        title?: string;
        url?: string;
      }>;
    }>;
  }>;
  error?: { message?: string; code?: string };
}

function extractOpenAiTextAndSources(payload: OpenAiResponsePayload): {
  text: string;
  sources: Array<{ title?: string; uri?: string }>;
} {
  const texts: string[] = [];
  const sources: Array<{ title?: string; uri?: string }> = [];

  for (const item of payload.output ?? []) {
    if (item.type !== 'message') continue;
    for (const block of item.content ?? []) {
      if (typeof block.text === 'string') {
        texts.push(block.text);
      }
      for (const ann of block.annotations ?? []) {
        if (ann.type === 'url_citation' && ann.url) {
          sources.push({ title: ann.title, uri: ann.url });
        }
      }
    }
  }

  const combined = texts.join('\n').trim() || payload.output_text?.trim() || '';
  return { text: combined, sources };
}

/**
 * OpenAI (ChatGPT) Adapter implementing AiProviderPort via the Responses API.
 * Uses zero extra SDK dependencies (native fetch), supports web_search_preview grounding
 * for market comps and multimodal PDF/image input blocks for document parsing.
 */
export class OpenAiAdapter implements AiProviderPort {
  public readonly id = 'openai' as const;
  public readonly model: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenAiAdapterOptions) {
    this.apiKey = options.apiKey.trim();
    this.model = options.model?.trim() || AI_PROVIDER_CATALOG.openai.defaultModel;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async postResponses(body: Record<string, unknown>): Promise<OpenAiResponsePayload> {
    const started = Date.now();
    const resp = await this.fetchImpl(OPENAI_RESPONSES_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = (await resp.json().catch(() => ({}))) as OpenAiResponsePayload;
    if (!resp.ok) {
      const msg = data.error?.message || `OpenAI API error (${resp.status})`;
      log.warn('responses.failed', { model: this.model, status: resp.status, durationMs: Date.now() - started });
      if (resp.status === 401 || resp.status === 403) {
        throw new AiProviderError('openai', 'AUTH_INVALID', resp.status, msg);
      }
      if (resp.status === 429) {
        throw new AiProviderError('openai', 'RATE_LIMITED', 429, msg);
      }
      if (resp.status === 503 || resp.status === 502 || resp.status === 504) {
        throw new AiProviderError('openai', 'UNAVAILABLE', 503, msg);
      }
      throw new AiProviderError('openai', 'UPSTREAM_ERROR', 502, msg);
    }

    log.debug('responses.ok', { model: this.model, durationMs: Date.now() - started });
    return data;
  }

  public async searchMarketComps(req: {
    systemInstruction: string;
    userPrompt: string;
  }): Promise<AiMarketCompsResult> {
    let usedWebSearch = true;
    let payload: OpenAiResponsePayload;

    try {
      payload = await this.postResponses({
        model: this.model,
        instructions: req.systemInstruction,
        input: req.userPrompt,
        tools: [{ type: 'web_search_preview' }],
      });
    } catch (err) {
      // If a model/account does not support web_search_preview, retry once without the tool
      if (err instanceof AiProviderError && err.code === 'UPSTREAM_ERROR') {
        usedWebSearch = false;
        payload = await this.postResponses({
          model: this.model,
          instructions: req.systemInstruction,
          input: req.userPrompt,
          text: { format: { type: 'json_object' } },
        });
      } else {
        throw err;
      }
    }

    const { text, sources } = extractOpenAiTextAndSources(payload);
    return {
      rawText: text,
      sources: dedupeSources(sources),
      provider: 'openai',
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
        content.push({ type: 'input_text', text: `[Uploaded File: ${part.fileName}]` });
        if (part.mimeType === 'application/pdf') {
          content.push({
            type: 'input_file',
            filename: part.fileName,
            file_data: `data:application/pdf;base64,${part.base64Data}`,
          });
        } else {
          content.push({
            type: 'input_image',
            image_url: `data:${part.mimeType};base64,${part.base64Data}`,
          });
        }
      } else {
        content.push({
          type: 'input_text',
          text: `[Uploaded File: ${part.fileName}]\n${part.text ?? ''}`,
        });
      }
    }

    const jsonSchemaHint = `${req.promptText}

Return ONLY a single valid JSON object matching:
{
  "summary": "string",
  "extractedFields": [{ "fieldKey": "purchasePrice|downPaymentDollar|buyerClosingDollar|interestRate|loanTermYears|monthsOwned|remainingBalance|annualPropertyTax|annualInsurance|monthlyCondoFees|fixedSellingCosts|propertyAddress|bedrooms|bathrooms|sqft", "rawValue": "string", "numericValue": 0, "sourceFile": "string", "evidence": "string", "confidence": "High|Medium|Low" }],
  "extractedImprovements": [{ "name": "string", "category": "kitchen_bath|roof_exterior|systems_mechanical|flooring_interior|addition_structural|landscaping_outdoor|other", "cost": 0, "sourceFile": "string", "evidence": "string", "confidence": "High|Medium|Low" }],
  "warnings": ["string"]
}`;

    content.push({ type: 'input_text', text: jsonSchemaHint });

    const payload = await this.postResponses({
      model: this.model,
      input: [{ role: 'user', content }],
      text: { format: { type: 'json_object' } },
    });

    const { text } = extractOpenAiTextAndSources(payload);
    return {
      rawText: text,
      provider: 'openai',
      model: this.model,
    };
  }

  public async testConnection(): Promise<AiConnectionTestResult> {
    const started = Date.now();
    await this.postResponses({
      model: this.model,
      input: 'Reply with OK.',
      max_output_tokens: 16,
    });
    return {
      ok: true,
      provider: 'openai',
      model: this.model,
      latencyMs: Date.now() - started,
    };
  }
}

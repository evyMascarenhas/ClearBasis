import type { AiProviderId } from '../../shared/domain/config.ts';

export type AiErrorCode =
  | 'MISSING_KEY'
  | 'AUTH_INVALID'
  | 'RATE_LIMITED'
  | 'UNAVAILABLE'
  | 'UPSTREAM_ERROR';

export class AiProviderError extends Error {
  public readonly code: AiErrorCode;
  public readonly statusCode: number;
  public readonly provider: AiProviderId;

  constructor(
    provider: AiProviderId,
    code: AiErrorCode,
    statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'AiProviderError';
    this.provider = provider;
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface AiDocumentPart {
  kind: 'text' | 'binary';
  fileName: string;
  mimeType: string;
  text?: string;
  base64Data?: string;
}

export interface AiSourceLink {
  title: string;
  uri: string;
}

export interface AiMarketCompsResult {
  rawText: string;
  sources: AiSourceLink[];
  provider: AiProviderId;
  model: string;
  usedWebSearch: boolean;
}

export interface AiDocumentExtractionResult {
  rawText: string;
  provider: AiProviderId;
  model: string;
}

export interface AiConnectionTestResult {
  ok: true;
  provider: AiProviderId;
  model: string;
  latencyMs: number;
}

/**
 * Hexagonal Outbound Port for LLM / multimodal AI capabilities.
 * Concrete adapters (Gemini, OpenAI, Anthropic) implement this contract so
 * Express routes and services stay completely vendor-agnostic.
 */
export interface AiProviderPort {
  readonly id: AiProviderId;
  readonly model: string;

  searchMarketComps(req: {
    systemInstruction: string;
    userPrompt: string;
  }): Promise<AiMarketCompsResult>;

  extractDocuments(req: {
    promptText: string;
    parts: AiDocumentPart[];
    geminiResponseSchema?: Record<string, unknown>;
  }): Promise<AiDocumentExtractionResult>;

  testConnection(): Promise<AiConnectionTestResult>;
}

export function sanitizeHttpUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function dedupeSources(raw: Array<{ title?: unknown; uri?: unknown }>): AiSourceLink[] {
  const seen = new Set<string>();
  const out: AiSourceLink[] = [];
  for (const item of raw) {
    const uri = sanitizeHttpUrl(item.uri);
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : new URL(uri).hostname.replace(/^www\./, '');
    out.push({ title, uri });
  }
  return out;
}

import type { Request } from 'express';
import {
  AI_PROVIDER_CATALOG,
  isAiProviderId,
  type AiProviderId,
} from '../../shared/domain/config.ts';
import type { ServerConfigStore } from '../config/configStore.ts';
import { AnthropicAdapter } from './anthropicAdapter.ts';
import { GeminiAdapter } from './geminiAdapter.ts';
import { OpenAiAdapter } from './openaiAdapter.ts';
import { AiProviderError, type AiProviderPort } from './types.ts';

export interface CreateAiProviderParams {
  provider: AiProviderId;
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Factory Pattern: instantiates the concrete AiProviderPort adapter for the requested vendor.
 */
export function createAiProvider(params: CreateAiProviderParams): AiProviderPort {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    throw new AiProviderError(
      params.provider,
      'MISSING_KEY',
      503,
      `Missing API key for ${AI_PROVIDER_CATALOG[params.provider].label}`
    );
  }

  switch (params.provider) {
    case 'gemini':
      return new GeminiAdapter({ apiKey, model: params.model });
    case 'openai':
      return new OpenAiAdapter({
        apiKey,
        model: params.model,
        fetchImpl: params.fetchImpl,
      });
    case 'anthropic':
      return new AnthropicAdapter({
        apiKey,
        model: params.model,
        fetchImpl: params.fetchImpl,
      });
  }
}

function readHeaderString(req: Request, name: string, maxLen = 512): string {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

/**
 * Resolves the active AI provider for an HTTP request using strict precedence:
 *   1. Per-request BYOK headers (`X-AI-Provider`, `X-AI-Api-Key`, `X-AI-Model`)
 *   2. Persisted server config / environment variables via `ServerConfigStore`
 */
export function resolveAiProviderForRequest(
  req: Request,
  configStore: ServerConfigStore,
  override?: { provider?: unknown; apiKey?: unknown; model?: unknown }
): AiProviderPort {
  const headerProvider = readHeaderString(req, 'x-ai-provider', 32).toLowerCase();
  const headerKey = readHeaderString(req, 'x-ai-api-key', 512);
  const headerModel = readHeaderString(req, 'x-ai-model', 120);

  const overrideProvider =
    typeof override?.provider === 'string' ? override.provider.trim().toLowerCase() : '';
  const overrideKey =
    typeof override?.apiKey === 'string' ? override.apiKey.trim().slice(0, 512) : '';
  const overrideModel =
    typeof override?.model === 'string' ? override.model.trim().slice(0, 120) : '';

  const provider: AiProviderId = isAiProviderId(overrideProvider)
    ? overrideProvider
    : isAiProviderId(headerProvider)
    ? headerProvider
    : configStore.getActiveAiProvider();

  const apiKey = overrideKey || headerKey || configStore.getAiApiKey(provider).value;
  const model = overrideModel || headerModel || configStore.getAiModel(provider);

  return createAiProvider({ provider, apiKey, model });
}

export function formatAiProviderError(
  err: unknown,
  isFr: boolean,
  context: 'market' | 'documents' | 'test'
): { status: number; error: string } {
  if (err instanceof AiProviderError) {
    const label = AI_PROVIDER_CATALOG[err.provider].label;
    if (err.code === 'MISSING_KEY') {
      return {
        status: 503,
        error: isFr
          ? `Aucune clé API ${label} n’est configurée. Ouvrez Configuration pour ajouter votre clé (session ou serveur).`
          : `No ${label} API key is configured. Open Configuration to add your API key (BYOK session or server config).`,
      };
    }
    if (err.code === 'AUTH_INVALID') {
      return {
        status: 401,
        error: isFr
          ? `Clé API ${label} invalide ou refusée. Vérifiez votre clé dans Configuration.`
          : `${label} rejected the API key. Verify your key in Configuration.`,
      };
    }
    if (err.code === 'RATE_LIMITED') {
      if (context === 'market') {
        return {
          status: 429,
          error: isFr
            ? `Quota ${label} atteint pour la recherche de marché. Vous pouvez saisir un prix de marché manuel ci-dessous, changer de fournisseur dans Configuration ou sélectionner une clé API facturée dans Paramètres > Secrets.`
            : `${label} market search quota reached. You can enter a manual realistic market price below, switch providers in Configuration, or select a billing-enabled API key in Settings > Secrets.`,
        };
      }
      return {
        status: 429,
        error: isFr
          ? `Limite de requêtes ${label} atteinte. Essayez un autre fournisseur dans Configuration, sélectionnez une clé facturée dans Paramètres > Secrets ou réessayez sous peu.`
          : `${label} rate or quota limit reached. Switch providers in Configuration, select a billing-enabled API key in Settings > Secrets, or try again shortly.`,
      };
    }
    if (err.code === 'UNAVAILABLE') {
      return {
        status: 503,
        error: isFr
          ? `Le service ${label} est temporairement surchargé. Veuillez réessayer dans quelques secondes.`
          : `${label} is temporarily overloaded. Please wait a few seconds and try again.`,
      };
    }
    if (context === 'test') {
      return {
        status: 502,
        error: isFr
          ? `Échec du test ${label} : ${err.message}`
          : `${label} connection test failed: ${err.message}`,
      };
    }
  }

  return {
    status: 502,
    error:
      context === 'market'
        ? isFr
          ? 'Impossible de compléter la recherche de comparables pour le moment. Veuillez réessayer sous peu.'
          : 'Unable to complete the market comps search right now. Please try again shortly.'
        : context === 'documents'
        ? isFr
          ? 'Impossible d’analyser ces documents pour le moment. Veuillez réessayer.'
          : 'Unable to analyze these documents right now. Please try again shortly.'
        : isFr
        ? 'Impossible de tester la connexion IA pour le moment.'
        : 'Unable to test the AI connection right now.',
  };
}

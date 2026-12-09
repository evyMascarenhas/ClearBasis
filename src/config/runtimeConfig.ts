import {
  isAiProviderId,
  isValidClientFirebaseConfig,
  type AiProviderId,
  type ByokAiSessionConfig,
  type ClientFirebaseConfig,
  type ClientRuntimeConfig,
} from '../../shared/domain/config.ts';

export const RUNTIME_CONFIG_STORAGE_KEY = 'clearbasis_runtime_config_v1';

export type FirebaseConfigSource = 'override' | 'env' | 'default' | 'none';

export function loadClientRuntimeConfig(): ClientRuntimeConfig {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const out: ClientRuntimeConfig = {};
    if (isAiProviderId(parsed.preferredAiProvider)) {
      out.preferredAiProvider = parsed.preferredAiProvider;
    }
    if (typeof parsed.preferredAiModel === 'string' && parsed.preferredAiModel.trim()) {
      out.preferredAiModel = parsed.preferredAiModel.trim().slice(0, 120);
    }
    if (typeof parsed.googleMapsApiKey === 'string' && parsed.googleMapsApiKey.trim()) {
      out.googleMapsApiKey = parsed.googleMapsApiKey.trim().slice(0, 200);
    }
    if (parsed.firebase && typeof parsed.firebase === 'object' && !Array.isArray(parsed.firebase)) {
      const fb = parsed.firebase as Record<string, unknown>;
      const cleanStr = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 240) : '');
      const cleaned: Partial<ClientFirebaseConfig> = {
        projectId: cleanStr(fb.projectId),
        apiKey: cleanStr(fb.apiKey),
        authDomain: cleanStr(fb.authDomain),
        appId: cleanStr(fb.appId),
        firestoreDatabaseId: cleanStr(fb.firestoreDatabaseId),
        storageBucket: cleanStr(fb.storageBucket),
        messagingSenderId: cleanStr(fb.messagingSenderId),
      };
      if (Object.values(cleaned).some(Boolean)) {
        out.firebase = cleaned;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveClientRuntimeConfig(config: ClientRuntimeConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors in restricted iframe environments
  }
}

export function resolveEffectiveGoogleMapsKey(
  runtimeConfig: ClientRuntimeConfig,
  envKey?: string
): { apiKey: string; source: 'override' | 'env' | 'none' } {
  const override = runtimeConfig.googleMapsApiKey?.trim() ?? '';
  if (override) return { apiKey: override, source: 'override' };
  const fromEnv = envKey?.trim() ?? '';
  if (fromEnv) return { apiKey: fromEnv, source: 'env' };
  return { apiKey: '', source: 'none' };
}

export function resolveEffectiveFirebaseConfig(
  runtimeConfig: ClientRuntimeConfig,
  envConfig: Partial<ClientFirebaseConfig>,
  defaultConfig?: Partial<ClientFirebaseConfig> | null
): { config: ClientFirebaseConfig | null; source: FirebaseConfigSource } {
  if (isValidClientFirebaseConfig(runtimeConfig.firebase)) {
    return { config: runtimeConfig.firebase, source: 'override' };
  }
  if (isValidClientFirebaseConfig(envConfig)) {
    return { config: envConfig, source: 'env' };
  }
  if (isValidClientFirebaseConfig(defaultConfig)) {
    return { config: defaultConfig, source: 'default' };
  }
  return { config: null, source: 'none' };
}

/**
 * Builds optional per-request AI provider/model/BYOK headers sent to the Express BFF.
 * Note: BYOK API keys come strictly from in-memory React state, never from localStorage.
 */
export function buildAiRequestHeaders(
  byok: ByokAiSessionConfig | null,
  runtimeConfig: ClientRuntimeConfig
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (byok && byok.apiKey.trim()) {
    headers['X-AI-Provider'] = byok.provider;
    headers['X-AI-Api-Key'] = byok.apiKey.trim();
    if (byok.model?.trim()) {
      headers['X-AI-Model'] = byok.model.trim();
    }
    return headers;
  }

  if (runtimeConfig.preferredAiProvider) {
    headers['X-AI-Provider'] = runtimeConfig.preferredAiProvider;
  }
  if (runtimeConfig.preferredAiModel?.trim()) {
    headers['X-AI-Model'] = runtimeConfig.preferredAiModel.trim();
  }
  return headers;
}

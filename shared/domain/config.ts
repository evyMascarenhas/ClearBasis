export type AiProviderId = 'gemini' | 'openai' | 'anthropic';

export const AI_PROVIDER_IDS: readonly AiProviderId[] = ['gemini', 'openai', 'anthropic'] as const;

export interface AiProviderDescriptor {
  id: AiProviderId;
  label: string;
  vendor: string;
  envVar: string;
  defaultModel: string;
  suggestedModels: readonly string[];
  keyPlaceholder: string;
  docsUrl: string;
  capabilities: {
    pdfMultimodal: boolean;
    imageMultimodal: boolean;
    liveWebSearch: boolean;
  };
}

export const AI_PROVIDER_CATALOG: Readonly<Record<AiProviderId, AiProviderDescriptor>> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    vendor: 'Google AI',
    envVar: 'GEMINI_API_KEY',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    keyPlaceholder: 'AIzaSy...',
    docsUrl: 'https://aistudio.google.com/apikey',
    capabilities: {
      pdfMultimodal: true,
      imageMultimodal: true,
      liveWebSearch: true,
    },
  },
  openai: {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    vendor: 'OpenAI',
    envVar: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4.1-mini',
    suggestedModels: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o'],
    keyPlaceholder: 'sk-proj-...',
    docsUrl: 'https://platform.openai.com/api-keys',
    capabilities: {
      pdfMultimodal: true,
      imageMultimodal: true,
      liveWebSearch: true,
    },
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    vendor: 'Anthropic',
    envVar: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-sonnet-4-20250514',
    suggestedModels: [
      'claude-sonnet-4-20250514',
      'claude-3-7-sonnet-latest',
      'claude-3-5-haiku-latest',
    ],
    keyPlaceholder: 'sk-ant-api03-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    capabilities: {
      pdfMultimodal: true,
      imageMultimodal: true,
      liveWebSearch: true,
    },
  },
};

export function isAiProviderId(val: unknown): val is AiProviderId {
  return val === 'gemini' || val === 'openai' || val === 'anthropic';
}

export interface ClientFirebaseConfig {
  projectId: string;
  apiKey: string;
  authDomain: string;
  appId: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

/**
 * Public client-side configuration persisted in browser localStorage.
 * NEVER stores private server secrets (AI API keys or YNAB client secret).
 */
export interface ClientRuntimeConfig {
  preferredAiProvider?: AiProviderId;
  preferredAiModel?: string;
  googleMapsApiKey?: string;
  firebase?: Partial<ClientFirebaseConfig>;
}

/**
 * Bring-Your-Own-Key (BYOK) session override kept strictly in JS memory.
 * Sent per-request over HTTPS headers to the Express BFF and never written to disk/localStorage.
 */
export interface ByokAiSessionConfig {
  provider: AiProviderId;
  apiKey: string;
  model?: string;
}

export type ConfigSource = 'env' | 'file' | 'none';

export interface ServerAiProviderStatus {
  configured: boolean;
  source: ConfigSource;
  maskedKey: string | null;
  model: string;
}

export interface ServerConfigStatus {
  canPersistServerConfig: boolean;
  requiresAdminSecret: boolean;
  ai: {
    activeProvider: AiProviderId;
    activeModel: string;
    providers: Record<AiProviderId, ServerAiProviderStatus>;
  };
  ynab: {
    configured: boolean;
    source: ConfigSource;
    maskedClientId: string | null;
    hasClientSecret: boolean;
    redirectUri: string;
  };
  app: {
    appUrl: string;
    hasSessionSecret: boolean;
    isProd: boolean;
  };
}

export function maskSecret(raw: string | undefined | null): string | null {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return null;
  if (val.length <= 8) return '••••••••';
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

export function isValidClientFirebaseConfig(
  cfg: Partial<ClientFirebaseConfig> | null | undefined
): cfg is ClientFirebaseConfig {
  if (!cfg) return false;
  return Boolean(
    cfg.projectId?.trim() &&
      cfg.apiKey?.trim() &&
      cfg.authDomain?.trim() &&
      cfg.appId?.trim()
  );
}

/**
 * Generates a ready-to-deploy `.env` file for self-hosters from the current configuration form.
 */
export function generateEnvFileContent(params: {
  aiProvider: AiProviderId;
  aiModel?: string;
  aiKeys?: Partial<Record<AiProviderId, string>>;
  appUrl?: string;
  ynabClientId?: string;
  ynabClientSecret?: string;
  googleMapsApiKey?: string;
  firebase?: Partial<ClientFirebaseConfig>;
}): string {
  const quote = (v: string | undefined) =>
    `"${String(v ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '')}"`;

  const lines = [
    '# ClearBasis Self-Hosted Configuration',
    `# Generated ${new Date().toISOString().slice(0, 10)}`,
    '',
    '# --- AI Provider ---',
    `AI_PROVIDER=${quote(params.aiProvider)}`,
    `AI_MODEL=${quote(params.aiModel?.trim() || '')}`,
    `GEMINI_API_KEY=${quote(params.aiKeys?.gemini?.trim() || '')}`,
    `OPENAI_API_KEY=${quote(params.aiKeys?.openai?.trim() || '')}`,
    `ANTHROPIC_API_KEY=${quote(params.aiKeys?.anthropic?.trim() || '')}`,
    '',
    '# --- App Origin & Session Security ---',
    `APP_URL=${quote(params.appUrl?.trim() || 'http://localhost:3000')}`,
    'SESSION_SECRET="" # Recommended: run `openssl rand -hex 32`',
    'CONFIG_ADMIN_SECRET="" # Optional: protects PUT /api/config/server in production',
    '',
    '# --- YNAB OAuth 2.0 ---',
    `YNAB_CLIENT_ID=${quote(params.ynabClientId?.trim() || '')}`,
    `YNAB_CLIENT_SECRET=${quote(params.ynabClientSecret?.trim() || '')}`,
    '',
    '# --- Google Maps Places ---',
    `VITE_GOOGLE_MAPS_API_KEY=${quote(params.googleMapsApiKey?.trim() || '')}`,
    '',
    '# --- Firebase Web Config ---',
    `VITE_FIREBASE_API_KEY=${quote(params.firebase?.apiKey?.trim() || '')}`,
    `VITE_FIREBASE_AUTH_DOMAIN=${quote(params.firebase?.authDomain?.trim() || '')}`,
    `VITE_FIREBASE_PROJECT_ID=${quote(params.firebase?.projectId?.trim() || '')}`,
    `VITE_FIREBASE_APP_ID=${quote(params.firebase?.appId?.trim() || '')}`,
    `VITE_FIREBASE_FIRESTORE_DATABASE_ID=${quote(params.firebase?.firestoreDatabaseId?.trim() || '')}`,
    `VITE_FIREBASE_STORAGE_BUCKET=${quote(params.firebase?.storageBucket?.trim() || '')}`,
    `VITE_FIREBASE_MESSAGING_SENDER_ID=${quote(params.firebase?.messagingSenderId?.trim() || '')}`,
    '',
  ];
  return lines.join('\n');
}

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AI_PROVIDER_CATALOG,
  AI_PROVIDER_IDS,
  isAiProviderId,
  maskSecret,
  type AiProviderId,
  type ConfigSource,
  type ServerAiProviderStatus,
  type ServerConfigStatus,
} from '../../shared/domain/config.ts';

export interface PersistedServerConfig {
  aiProvider?: AiProviderId;
  aiModels?: Partial<Record<AiProviderId, string>>;
  aiApiKeys?: Partial<Record<AiProviderId, string>>;
  ynabClientId?: string;
  ynabClientSecret?: string;
  appUrl?: string;
}

export interface ServerConfigPatch {
  aiProvider?: AiProviderId;
  aiModels?: Partial<Record<AiProviderId, string | null>>;
  aiApiKeys?: Partial<Record<AiProviderId, string | null>>;
  ynabClientId?: string | null;
  ynabClientSecret?: string | null;
  appUrl?: string | null;
}

export interface ConfigStoreOptions {
  filePath?: string;
  env?: NodeJS.ProcessEnv;
  port?: number;
}

const DEFAULT_CONFIG_FILE = path.resolve(process.cwd(), '.clearbasis.config.json');
const ENCRYPTED_ENVELOPE_MARKER = 'clearbasis_enc_v1';
const CONFIG_FILE_AAD = Buffer.from('clearbasis:server-config:v1', 'utf8');

function deriveFileEncryptionKey(sessionSecret: string): Buffer {
  return Buffer.from(
    crypto.hkdfSync('sha256', sessionSecret, 'clearbasis-config-salt-v1', 'clearbasis:config-file', 32)
  );
}

function sanitizeOptionalString(val: unknown, maxLen = 512): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeHttpOriginUrl(val: unknown): string | undefined {
  const s = sanitizeOptionalString(val, 256);
  if (!s) return undefined;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * 12-Factor + Self-Hosted Runtime Configuration Repository.
 *
 * Resolution precedence:
 *   1. Per-request BYOK header (handled by providerFactory for AI routes)
 *   2. Persisted local server config file (`.clearbasis.config.json`, 0o600 permissions;
 *      encrypted with AES-256-GCM at rest whenever `SESSION_SECRET` is configured)
 *   3. Process environment variables (`process.env`)
 *
 * Security invariant: `getPublicStatus()` NEVER returns plaintext secrets.
 */
export class ServerConfigStore {
  private readonly filePath: string;
  private readonly env: NodeJS.ProcessEnv;
  private readonly port: number;
  private cachedFileConfig: PersistedServerConfig;

  constructor(options: ConfigStoreOptions = {}) {
    this.filePath = options.filePath ?? DEFAULT_CONFIG_FILE;
    this.env = options.env ?? process.env;
    this.port = options.port ?? (Number(this.env.PORT) || 3000);
    this.cachedFileConfig = this.loadFromDisk();
  }

  private getSessionSecret(): string {
    return this.env.SESSION_SECRET?.trim() ?? '';
  }

  private loadFromDisk(): PersistedServerConfig {
    try {
      if (!fs.existsSync(this.filePath)) return {};
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;

      if (parsed && parsed.format === ENCRYPTED_ENVELOPE_MARKER) {
        const secret = this.getSessionSecret();
        if (!secret || secret.length < 32) {
          console.warn('Encrypted .clearbasis.config.json found, but SESSION_SECRET is missing.');
          return {};
        }
        const iv = Buffer.from(String(parsed.iv ?? ''), 'base64url');
        const tag = Buffer.from(String(parsed.tag ?? ''), 'base64url');
        const data = Buffer.from(String(parsed.data ?? ''), 'base64url');
        const decipher = crypto.createDecipheriv('aes-256-gcm', deriveFileEncryptionKey(secret), iv);
        decipher.setAAD(CONFIG_FILE_AAD);
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return JSON.parse(decrypted) as PersistedServerConfig;
      }

      return parsed as PersistedServerConfig;
    } catch {
      return {};
    }
  }

  private saveToDisk(config: PersistedServerConfig): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const secret = this.getSessionSecret();
    let serialized: string;

    if (secret.length >= 32) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', deriveFileEncryptionKey(secret), iv);
      cipher.setAAD(CONFIG_FILE_AAD);
      const encrypted = Buffer.concat([
        cipher.update(Buffer.from(JSON.stringify(config), 'utf8')),
        cipher.final(),
      ]);
      serialized = JSON.stringify(
        {
          format: ENCRYPTED_ENVELOPE_MARKER,
          iv: iv.toString('base64url'),
          tag: cipher.getAuthTag().toString('base64url'),
          data: encrypted.toString('base64url'),
        },
        null,
        2
      );
    } else {
      serialized = JSON.stringify(config, null, 2);
    }

    fs.writeFileSync(this.filePath, serialized, { encoding: 'utf8', mode: 0o600 });
    try {
      fs.chmodSync(this.filePath, 0o600);
    } catch {
      // Ignore chmod errors on non-POSIX filesystems
    }
  }

  public isProduction(): boolean {
    return this.env.NODE_ENV === 'production';
  }

  public getAdminSecret(): string {
    return this.env.CONFIG_ADMIN_SECRET?.trim() ?? '';
  }

  public canPersistServerConfig(): boolean {
    if (!this.isProduction()) return true;
    return this.getAdminSecret().length >= 16;
  }

  public requiresAdminSecret(): boolean {
    return this.getAdminSecret().length > 0;
  }

  public verifyAdminSecret(candidate: string | undefined): boolean {
    const expected = this.getAdminSecret();
    if (!expected) {
      // In production without CONFIG_ADMIN_SECRET, server-side mutation is disabled by default.
      return !this.isProduction();
    }
    if (!candidate) return false;
    const a = Buffer.from(candidate.trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public getActiveAiProvider(): AiProviderId {
    if (isAiProviderId(this.cachedFileConfig.aiProvider)) {
      return this.cachedFileConfig.aiProvider;
    }
    const envProvider = this.env.AI_PROVIDER?.trim().toLowerCase();
    if (isAiProviderId(envProvider)) {
      return envProvider;
    }
    // Auto-select first provider that has an API key configured
    for (const id of AI_PROVIDER_IDS) {
      if (this.getAiApiKey(id).value) {
        return id;
      }
    }
    return 'gemini';
  }

  public getAiApiKey(provider: AiProviderId): { value: string; source: ConfigSource } {
    const fileVal = this.cachedFileConfig.aiApiKeys?.[provider]?.trim();
    if (fileVal) return { value: fileVal, source: 'file' };

    const envVar = AI_PROVIDER_CATALOG[provider].envVar;
    const envVal = this.env[envVar]?.trim();
    if (envVal) return { value: envVal, source: 'env' };

    return { value: '', source: 'none' };
  }

  public getAiModel(provider: AiProviderId): string {
    const fileModel = this.cachedFileConfig.aiModels?.[provider]?.trim();
    if (fileModel) return fileModel;

    const envProvider = this.env.AI_PROVIDER?.trim().toLowerCase();
    const envModel = this.env.AI_MODEL?.trim();
    if (envModel && (!envProvider || envProvider === provider)) {
      return envModel;
    }

    return AI_PROVIDER_CATALOG[provider].defaultModel;
  }

  public getYnabCredentials(): {
    clientId: string;
    clientSecret: string;
    source: ConfigSource;
  } {
    const fileId = this.cachedFileConfig.ynabClientId?.trim() ?? '';
    const fileSecret = this.cachedFileConfig.ynabClientSecret?.trim() ?? '';
    const envId = this.env.YNAB_CLIENT_ID?.trim() ?? '';
    const envSecret = this.env.YNAB_CLIENT_SECRET?.trim() ?? '';

    const clientId = fileId || envId;
    const clientSecret = fileSecret || envSecret;
    const source: ConfigSource =
      fileId || fileSecret ? 'file' : envId || envSecret ? 'env' : 'none';

    return { clientId, clientSecret, source };
  }

  public getAppUrl(): string {
    const fileUrl = sanitizeHttpOriginUrl(this.cachedFileConfig.appUrl);
    if (fileUrl) return fileUrl;
    const envUrl = sanitizeHttpOriginUrl(this.env.APP_URL);
    if (envUrl) return envUrl;
    return `http://localhost:${this.port}`;
  }

  public getYnabRedirectUri(): string {
    return `${this.getAppUrl().replace(/\/+$/, '')}/auth/ynab/callback`;
  }

  public update(patch: ServerConfigPatch): ServerConfigStatus {
    const next: PersistedServerConfig = {
      ...this.cachedFileConfig,
      aiModels: { ...(this.cachedFileConfig.aiModels ?? {}) },
      aiApiKeys: { ...(this.cachedFileConfig.aiApiKeys ?? {}) },
    };

    if (patch.aiProvider !== undefined && isAiProviderId(patch.aiProvider)) {
      next.aiProvider = patch.aiProvider;
    }

    if (patch.aiModels && typeof patch.aiModels === 'object') {
      for (const id of AI_PROVIDER_IDS) {
        const val = patch.aiModels[id];
        if (val === null || val === '') {
          delete next.aiModels![id];
        } else if (typeof val === 'string') {
          const clean = sanitizeOptionalString(val, 100);
          if (clean) next.aiModels![id] = clean;
        }
      }
    }

    if (patch.aiApiKeys && typeof patch.aiApiKeys === 'object') {
      for (const id of AI_PROVIDER_IDS) {
        const val = patch.aiApiKeys[id];
        if (val === null || val === '') {
          delete next.aiApiKeys![id];
        } else if (typeof val === 'string') {
          const clean = sanitizeOptionalString(val, 512);
          if (clean) next.aiApiKeys![id] = clean;
        }
      }
    }

    if (patch.ynabClientId === null || patch.ynabClientId === '') {
      delete next.ynabClientId;
    } else if (typeof patch.ynabClientId === 'string') {
      const clean = sanitizeOptionalString(patch.ynabClientId, 200);
      if (clean) next.ynabClientId = clean;
    }

    if (patch.ynabClientSecret === null || patch.ynabClientSecret === '') {
      delete next.ynabClientSecret;
    } else if (typeof patch.ynabClientSecret === 'string') {
      const clean = sanitizeOptionalString(patch.ynabClientSecret, 512);
      if (clean) next.ynabClientSecret = clean;
    }

    if (patch.appUrl === null || patch.appUrl === '') {
      delete next.appUrl;
    } else if (typeof patch.appUrl === 'string') {
      const clean = sanitizeHttpOriginUrl(patch.appUrl);
      if (clean) next.appUrl = clean;
    }

    this.cachedFileConfig = next;
    this.saveToDisk(next);
    return this.getPublicStatus();
  }

  public getPublicStatus(): ServerConfigStatus {
    const activeProvider = this.getActiveAiProvider();
    const providers = {} as Record<AiProviderId, ServerAiProviderStatus>;

    for (const id of AI_PROVIDER_IDS) {
      const { value, source } = this.getAiApiKey(id);
      providers[id] = {
        configured: value.length > 0,
        source,
        maskedKey: maskSecret(value),
        model: this.getAiModel(id),
      };
    }

    const ynab = this.getYnabCredentials();

    return {
      canPersistServerConfig: this.canPersistServerConfig(),
      requiresAdminSecret: this.requiresAdminSecret(),
      ai: {
        activeProvider,
        activeModel: this.getAiModel(activeProvider),
        providers,
      },
      ynab: {
        configured: ynab.clientId.length > 0 && ynab.clientSecret.length > 0,
        source: ynab.source,
        maskedClientId: maskSecret(ynab.clientId),
        hasClientSecret: ynab.clientSecret.length > 0,
        redirectUri: this.getYnabRedirectUri(),
      },
      app: {
        appUrl: this.getAppUrl(),
        hasSessionSecret: this.getSessionSecret().length >= 32,
        isProd: this.isProduction(),
      },
    };
  }
}

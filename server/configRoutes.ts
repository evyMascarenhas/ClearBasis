import type { Express } from 'express';
import { isAiProviderId } from '../shared/domain/config.ts';
import {
  formatAiProviderError,
  resolveAiProviderForRequest,
} from './ai/providerFactory.ts';
import type { ServerConfigPatch, ServerConfigStore } from './config/configStore.ts';
import { createRateLimiter } from './middleware/security.ts';
import { createServerLog } from './observability/serverLogger.ts';

const log = createServerLog('Config');

export function registerConfigRoutes(app: Express, configStore: ServerConfigStore): void {
  const configReadLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 120,
    messageEn: 'Too many configuration status requests. Please wait a moment.',
    messageFr: 'Trop de requêtes de statut de configuration. Veuillez patienter.',
  });

  const configWriteLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 25,
    messageEn: 'Too many configuration updates. Please wait a few minutes.',
    messageFr: 'Trop de mises à jour de configuration. Veuillez patienter quelques minutes.',
  });

  const testAiLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 20,
    messageEn: 'Too many AI connection tests. Please wait a few minutes.',
    messageFr: 'Trop de tests de connexion IA. Veuillez patienter quelques minutes.',
  });

  // 1. Safe masked configuration status (never returns plaintext secrets)
  app.get('/api/config/status', configReadLimiter, (_req, res) => {
    res.json(configStore.getPublicStatus());
  });

  // 2. Persist server-side configuration for self-hosted deployments
  app.put('/api/config/server', configWriteLimiter, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isFr = body.locale === 'fr';

    if (!configStore.canPersistServerConfig()) {
      log.warn('server_config.write_disabled_prod');
      res.status(403).json({
        error: isFr
          ? 'La sauvegarde serveur est désactivée en production sans CONFIG_ADMIN_SECRET. Utilisez le mode clé de session (BYOK) ou exportez un fichier .env.'
          : 'Server-side config persistence is disabled in production unless CONFIG_ADMIN_SECRET is set. Use BYOK session mode or export a .env file.',
      });
      return;
    }

    const adminHeader =
      typeof req.headers['x-config-admin-secret'] === 'string'
        ? req.headers['x-config-admin-secret']
        : undefined;

    if (!configStore.verifyAdminSecret(adminHeader)) {
      log.warn('server_config.admin_secret_rejected');
      res.status(403).json({
        error: isFr
          ? 'Secret d’administration invalide (X-Config-Admin-Secret).'
          : 'Invalid admin secret (X-Config-Admin-Secret).',
      });
      return;
    }

    const patch: ServerConfigPatch = {};

    if (body.aiProvider !== undefined) {
      if (!isAiProviderId(body.aiProvider)) {
        res.status(400).json({
          error: isFr ? 'Fournisseur IA non pris en charge.' : 'Unsupported AI provider.',
        });
        return;
      }
      patch.aiProvider = body.aiProvider;
    }

    if (body.aiModels && typeof body.aiModels === 'object' && !Array.isArray(body.aiModels)) {
      patch.aiModels = body.aiModels as ServerConfigPatch['aiModels'];
    }
    if (body.aiApiKeys && typeof body.aiApiKeys === 'object' && !Array.isArray(body.aiApiKeys)) {
      patch.aiApiKeys = body.aiApiKeys as ServerConfigPatch['aiApiKeys'];
    }
    if (body.ynabClientId !== undefined) {
      patch.ynabClientId = body.ynabClientId as string | null;
    }
    if (body.ynabClientSecret !== undefined) {
      patch.ynabClientSecret = body.ynabClientSecret as string | null;
    }
    if (body.appUrl !== undefined) {
      patch.appUrl = body.appUrl as string | null;
    }

    const updated = configStore.update(patch);
    log.info('server_config.updated', {
      activeAiProvider: updated.activeAiProvider,
      updatedFields: Object.keys(patch),
    });
    res.json(updated);
  });

  // 3. Test AI provider credentials (supports both BYOK headers/body and server config)
  app.post('/api/config/test-ai', testAiLimiter, async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isFr = body.locale === 'fr';

    try {
      const provider = resolveAiProviderForRequest(req, configStore, {
        provider: body.provider,
        apiKey: body.apiKey,
        model: body.model,
      });
      const result = await provider.testConnection();
      log.info('ai_connection_test.ok', {
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
      });
      res.json(result);
    } catch (err: unknown) {
      const { status, error } = formatAiProviderError(err, isFr, 'test');
      log.warn('ai_connection_test.failed', { status, provider: body.provider });
      res.status(status).json({ ok: false, error });
    }
  });
}

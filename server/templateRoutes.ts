import type { Express } from 'express';
import type { ServerConfigStore } from './config/configStore.ts';
import type { ExtractionTemplateStore } from './extraction/templateStore.ts';
import { createRateLimiter } from './middleware/security.ts';
import { createServerLog } from './observability/serverLogger.ts';

const SAFE_TEMPLATE_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
const log = createServerLog('Templates');

export function registerTemplateRoutes(
  app: Express,
  templateStore: ExtractionTemplateStore,
  configStore: ServerConfigStore
): void {
  const templateReadLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 120,
    messageEn: 'Too many template requests. Please wait a moment.',
    messageFr: 'Trop de requêtes de modèles. Veuillez patienter.',
  });

  const templateWriteLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 30,
    messageEn: 'Too many template updates. Please wait a few minutes.',
    messageFr: 'Trop de modifications de modèles. Veuillez patienter.',
  });

  app.get('/api/extraction-templates', templateReadLimiter, (_req, res) => {
    const templates = templateStore.listAll();
    log.debug('templates.listed', { count: templates.length });
    res.json({ templates });
  });

  app.delete('/api/extraction-templates/:id', templateWriteLimiter, (req, res) => {
    const isFr = req.query.locale === 'fr';
    const id = String(req.params.id || '').trim();
    if (!SAFE_TEMPLATE_ID_REGEX.test(id)) {
      log.warn('templates.delete_invalid_id');
      res.status(400).json({ error: isFr ? 'Identifiant de modèle invalide.' : 'Invalid template ID.' });
      return;
    }

    const adminHeader =
      typeof req.headers['x-config-admin-secret'] === 'string'
        ? req.headers['x-config-admin-secret']
        : undefined;
    if (!configStore.verifyAdminSecret(adminHeader)) {
      log.warn('templates.delete_unauthorized', { id });
      res.status(403).json({
        error: isFr
          ? 'Autorisation requise pour supprimer un modèle en production.'
          : 'Admin authorization required to delete templates in production.',
      });
      return;
    }

    const deleted = templateStore.deleteLearnedTemplate(id);
    if (!deleted) {
      log.warn('templates.delete_not_found', { id });
      res.status(404).json({
        error: isFr
          ? 'Modèle appris introuvable (les modèles intégrés ne peuvent pas être supprimés).'
          : 'Learned template not found (built-in templates cannot be deleted).',
      });
      return;
    }

    log.info('templates.deleted', { id });
    res.json({ deleted: true, id });
  });
}

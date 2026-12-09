import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { createRateLimiter, getCanonicalAppOrigin } from './middleware/security';

const YNAB_OAUTH_AUTHORIZE_URL = 'https://app.ynab.com/oauth/authorize';
const YNAB_OAUTH_TOKEN_URL = 'https://app.ynab.com/oauth/token';
const YNAB_API_BASE = 'https://api.ynab.com/v1';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const STATE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

const ALLOWED_TARGETS = new Set([
  'ignore',
  'annualPropertyTax',
  'annualInsurance',
  'monthlyCondoFees',
  'monthlyMaintenance',
  'monthlyOtherCarrying',
  'mortgagePayment',
  'extraMonthlyPrincipal',
  'lumpSumPrincipal',
  'buyerClosingDollar',
  'fixedSellingCosts',
  'improvement',
]);

const ALLOWED_IMPROVEMENT_CATEGORIES = new Set([
  'kitchen_bath',
  'roof_exterior',
  'systems_mechanical',
  'flooring_interior',
  'addition_structural',
  'landscaping_outdoor',
  'other',
]);

interface YnabSessionPayload {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  issuedAt: number;
}

interface YnabApiTransaction {
  id: string;
  date: string;
  amount: number;
  memo?: string | null;
  payee_name?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  deleted?: boolean;
  subtransactions?: Array<{
    id: string;
    amount: number;
    memo?: string | null;
    payee_name?: string | null;
    category_id?: string | null;
    category_name?: string | null;
    deleted?: boolean;
  }>;
}

interface YnabApiCategoryGroup {
  id: string;
  name: string;
  hidden: boolean;
  deleted: boolean;
  categories: Array<{
    id: string;
    category_group_id: string;
    name: string;
    hidden: boolean;
    deleted: boolean;
    budgeted: number;
    activity: number;
    balance: number;
  }>;
}

interface YnabApiAccount {
  id: string;
  name: string;
  type: string;
  closed: boolean;
  deleted: boolean;
  balance: number;
  debt_interest_rates?: Record<string, number> | null;
}

interface PendingHandoffEntry {
  status: 'success' | 'error';
  sessionToken?: string;
  error?: string;
  createdAt: number;
}

// Local replay/revocation guards & short-lived OAuth handoffs (for COOP-severed popups)
const MAX_GUARD_ENTRIES = 10_000;
const usedStateNonces = new Map<string, number>();
const revokedSessionHashes = new Map<string, number>();
const pendingHandoffs = new Map<string, PendingHandoffEntry>();

const HANDOFF_TTL_MS = 3 * 60 * 1000; // 3 minutes
const SESSION_TOKEN_AAD = Buffer.from('clearbasis:ynab-session:v1', 'utf8');
let warnedMissingSessionSecret = false;

function setBounded<V>(map: Map<string, V>, key: string, value: V): void {
  if (map.size >= MAX_GUARD_ENTRIES && !map.has(key)) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

function pruneLocalGuards(): void {
  const now = Date.now();
  for (const [nonce, ts] of usedStateNonces.entries()) {
    if (now - ts > STATE_TTL_MS) usedStateNonces.delete(nonce);
  }
  for (const [hash, ts] of revokedSessionHashes.entries()) {
    if (now - ts > SESSION_MAX_AGE_MS) revokedSessionHashes.delete(hash);
  }
  for (const [nonce, entry] of pendingHandoffs.entries()) {
    if (now - entry.createdAt > HANDOFF_TTL_MS) pendingHandoffs.delete(nonce);
  }
}

function getYnabCredentials(): { clientId: string; clientSecret: string } {
  return {
    clientId: process.env.YNAB_CLIENT_ID?.trim() ?? '',
    clientSecret: process.env.YNAB_CLIENT_SECRET?.trim() ?? '',
  };
}

function getYnabRedirectUri(port: number): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    return `${appUrl.replace(/\/+$/, '')}/auth/ynab/callback`;
  }
  return `http://localhost:${port}/auth/ynab/callback`;
}

/**
 * Prefer a dedicated SESSION_SECRET for local token encryption/signing so rotating
 * third-party OAuth credentials does not invalidate active sessions or couple key domains.
 * Falls back to clientSecret when SESSION_SECRET is unset for backwards compatibility.
 */
function resolveSigningSecret(clientSecret: string): string {
  const dedicated = process.env.SESSION_SECRET?.trim();
  if (dedicated && dedicated.length >= 32) {
    return dedicated;
  }
  if (!warnedMissingSessionSecret && process.env.NODE_ENV === 'production') {
    warnedMissingSessionSecret = true;
    console.warn(
      'SESSION_SECRET is not set (or <32 chars); falling back to YNAB_CLIENT_SECRET for HKDF derivation.'
    );
  }
  return clientSecret;
}

// Derive domain-separated 256-bit keys via HKDF-SHA256 so signed OAuth state and
// AES-256-GCM sealed sessions are cryptographically isolated and survive restarts.
function deriveKey(purpose: string, clientSecret: string): Buffer {
  const ikm = resolveSigningSecret(clientSecret);
  return Buffer.from(
    crypto.hkdfSync('sha256', ikm, 'clearbasis-key-salt-v1', `clearbasis:${purpose}`, 32)
  );
}

function createSignedOAuthState(
  locale: 'en' | 'fr',
  clientSecret: string
): { state: string; nonce: string } {
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = {
    l: locale,
    t: Date.now(),
    n: nonce,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', deriveKey('ynab-oauth-state', clientSecret))
    .update(payloadB64)
    .digest('base64url');
  return { state: `${payloadB64}.${sig}`, nonce };
}

function createSignedPollToken(nonce: string, clientSecret: string): string {
  const payload = { n: nonce, t: Date.now() };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', deriveKey('ynab-oauth-poll', clientSecret))
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySignedPollToken(token: string, clientSecret: string): string | null {
  if (!token || token.length > 512) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', deriveKey('ynab-oauth-poll', clientSecret))
    .update(payloadB64)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      n?: unknown;
      t?: unknown;
    };
    const nonce = typeof parsed.n === 'string' ? parsed.n : '';
    const ts = typeof parsed.t === 'number' ? parsed.t : 0;
    if (!nonce || !ts || Date.now() - ts > STATE_TTL_MS) return null;
    return nonce;
  } catch {
    return null;
  }
}

function verifySignedOAuthState(
  state: string,
  clientSecret: string
): { valid: true; locale: 'en' | 'fr'; nonce: string } | { valid: false; reason: string } {
  if (!state) return { valid: false, reason: 'missing_state' };
  const dotIdx = state.indexOf('.');
  if (dotIdx <= 0 || dotIdx === state.length - 1) {
    return { valid: false, reason: 'malformed_state' };
  }

  const payloadB64 = state.slice(0, dotIdx);
  const sigB64 = state.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', deriveKey('ynab-oauth-state', clientSecret))
    .update(payloadB64)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return { valid: false, reason: 'bad_sig_encoding' };
  }

  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return { valid: false, reason: 'sig_mismatch' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      l?: unknown;
      t?: unknown;
      n?: unknown;
    };
    const ts = typeof parsed.t === 'number' ? parsed.t : 0;
    const nonce = typeof parsed.n === 'string' ? parsed.n : '';
    const locale: 'en' | 'fr' = parsed.l === 'fr' ? 'fr' : 'en';

    if (!nonce || !ts || Date.now() - ts > STATE_TTL_MS || ts > Date.now() + 60_000) {
      return { valid: false, reason: 'expired_state' };
    }
    if (usedStateNonces.has(nonce)) {
      return { valid: false, reason: 'replayed_state' };
    }
    setBounded(usedStateNonces, nonce, Date.now());
    return { valid: true, locale, nonce };
  } catch {
    return { valid: false, reason: 'bad_payload' };
  }
}

function sealSessionToken(payload: YnabSessionPayload, clientSecret: string): string {
  const key = deriveKey('ynab-session-gcm', clientSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(SESSION_TOKEN_AAD);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function unsealSessionToken(token: string, clientSecret: string): YnabSessionPayload | null {
  pruneLocalGuards();
  if (!token || !token.startsWith('v1.') || token.length > 4096) return null;
  if (revokedSessionHashes.has(hashToken(token))) return null;

  const parts = token.split('.');
  if (parts.length !== 4) return null;

  try {
    const key = deriveKey('ynab-session-gcm', clientSecret);
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');

    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(SESSION_TOKEN_AAD);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const parsed = JSON.parse(decrypted.toString('utf8')) as Partial<YnabSessionPayload>;

    if (
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.issuedAt !== 'number'
    ) {
      return null;
    }

    if (Date.now() - parsed.issuedAt > SESSION_MAX_AGE_MS) {
      return null;
    }

    return {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : null,
      expiresAt: parsed.expiresAt,
      issuedAt: parsed.issuedAt,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.startsWith('v1.') && token.length <= 4096 ? token : null;
}

function serializeForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\//g, '\\u002f')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function sendOAuthPopupResponse(
  res: Response,
  statusCode: number,
  payload: Record<string, unknown>,
  heading: string,
  subtitle: string,
  targetOrigin: string
): void {
  const nonce = crypto.randomBytes(16).toString('base64');
  const safeJson = serializeForInlineScript(payload);
  const safeOrigin = serializeForInlineScript(targetOrigin);
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`
  );

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ClearBasis — YNAB</title>
  <style nonce="${nonce}">
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 24px;
    }
    .box {
      max-width: 420px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 24px;
      text-align: center;
    }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="box">
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(subtitle)}</p>
  </div>
  <script nonce="${nonce}">
    (function () {
      var message = ${safeJson};
      var targetOrigin = ${safeOrigin};
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          var ch = new BroadcastChannel('clearbasis_ynab_oauth');
          ch.postMessage(message);
          ch.close();
        }
      } catch (e) {}
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(message, targetOrigin);
        }
      } catch (e) {}
      try {
        window.close();
      } catch (e) {}
    })();
  </script>
</body>
</html>`;

  res.status(statusCode).type('html').send(html);
}

function guessImprovementCategory(name: string): string {
  const lower = name.toLowerCase();
  if (/kitchen|bath|cuisine|salle de bain|vanity|counter|cabinet|comptoir/.test(lower)) {
    return 'kitchen_bath';
  }
  if (/roof|siding|window|door|toit|fen[êe]tre|porte|ext[ée]rieur|gutter|goutti[èe]re/.test(lower)) {
    return 'roof_exterior';
  }
  if (/hvac|furnace|heat|pump|plumb|electr|thermopompe|chauffage|plomberie|panneau|chauffe-eau/.test(lower)) {
    return 'systems_mechanical';
  }
  if (/floor|paint|carpet|plancher|peinture|tile|c[ée]ramique|interior|int[ée]rieur/.test(lower)) {
    return 'flooring_interior';
  }
  if (/basement|addition|structur|sous-sol|agrandissement|garage|foundation|fondation/.test(lower)) {
    return 'addition_structural';
  }
  if (/deck|patio|fence|landscap|yard|pool|cl[ôo]ture|terrasse|paysage|piscine|paving|asphalte/.test(lower)) {
    return 'landscaping_outdoor';
  }
  return 'other';
}

function extractLatestDebtRate(rates?: Record<string, number> | null): number | null {
  if (!rates || typeof rates !== 'object') return null;
  const entries = Object.entries(rates)
    .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => b.localeCompare(a));
  if (entries.length === 0) return null;
  const pct = entries[0][1] / 1000;
  return pct > 0 && pct <= 30 ? Math.round(pct * 1000) / 1000 : null;
}

class YnabHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function resolveActiveSession(
  sealedToken: string,
  port: number
): Promise<{ session: YnabSessionPayload; refreshedToken: string | null }> {
  const { clientId, clientSecret } = getYnabCredentials();
  if (!clientId || !clientSecret) {
    throw new YnabHttpError(503, 'YNAB OAuth credentials are not configured');
  }

  const session = unsealSessionToken(sealedToken, clientSecret);
  if (!session) {
    throw new YnabHttpError(401, 'Not connected to YNAB');
  }

  if (Date.now() < session.expiresAt - 60_000) {
    return { session, refreshedToken: null };
  }

  if (!session.refreshToken) {
    throw new YnabHttpError(401, 'YNAB session expired');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: getYnabRedirectUri(port),
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
  });

  const resp = await fetch(YNAB_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!resp.ok) {
    throw new YnabHttpError(401, 'YNAB session refresh failed');
  }

  const data = (await resp.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!data.access_token) {
    throw new YnabHttpError(401, 'YNAB token refresh returned empty token');
  }

  const updated: YnabSessionPayload = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? session.refreshToken,
    expiresAt: Date.now() + Math.max(300, Number(data.expires_in) || 7200) * 1000,
    issuedAt: session.issuedAt,
  };

  return {
    session: updated,
    refreshedToken: sealSessionToken(updated, clientSecret),
  };
}

async function ynabApiGet<T>(
  sealedToken: string,
  apiPath: string,
  port: number,
  res: Response
): Promise<T> {
  const { session, refreshedToken } = await resolveActiveSession(sealedToken, port);
  if (refreshedToken) {
    res.setHeader('X-Ynab-Session-Token', refreshedToken);
  }

  const url = `${YNAB_API_BASE}${apiPath}`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      Accept: 'application/json',
    },
  });

  if (resp.status === 401) {
    throw new YnabHttpError(401, 'YNAB authorization expired');
  }

  if (resp.status === 429) {
    throw new YnabHttpError(429, 'YNAB API rate limit reached');
  }

  if (!resp.ok) {
    throw new YnabHttpError(502, `YNAB API request failed (${resp.status})`);
  }

  const json = (await resp.json()) as { data?: T };
  if (!json || json.data === undefined) {
    throw new YnabHttpError(502, 'Unexpected YNAB API response');
  }
  return json.data;
}

function sendYnabError(res: Response, err: unknown, isFr: boolean): void {
  if (err instanceof YnabHttpError) {
    if (err.status === 401) {
      res.status(401).json({
        error: isFr
          ? 'Votre connexion YNAB a expiré. Veuillez vous reconnecter à YNAB.'
          : 'Your YNAB connection expired. Please reconnect your YNAB account.',
      });
      return;
    }
    if (err.status === 429) {
      res.status(429).json({
        error: isFr
          ? 'Limite horaire de l’API YNAB atteinte (200 requêtes/heure). Réessayez sous peu.'
          : 'YNAB API hourly rate limit reached (200 requests/hour). Please try again shortly.',
      });
      return;
    }
    res.status(err.status).json({
      error: isFr
        ? 'Impossible de communiquer avec YNAB pour le moment. Veuillez réessayer.'
        : 'Unable to communicate with YNAB right now. Please try again.',
    });
    return;
  }

  res.status(502).json({
    error: isFr
      ? 'Erreur inattendue lors de la synchronisation avec YNAB.'
      : 'Unexpected error while syncing with YNAB.',
  });
}

function computeWindowMonths(sinceDate: string, untilDate: string): number {
  const start = new Date(`${sinceDate}T00:00:00Z`).getTime();
  const end = new Date(`${untilDate}T23:59:59Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
  const days = (end - start) / (1000 * 60 * 60 * 24);
  const months = days / 30.4375;
  return Math.max(1, Math.round(months * 10) / 10);
}

export function registerYnabRoutes(app: Express, port: number): void {
  const ynabApiLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 60,
    messageEn: 'Too many YNAB sync requests. Please wait a few minutes and try again.',
    messageFr: 'Trop de requêtes YNAB. Veuillez patienter quelques minutes.',
  });

  const ynabPollLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 240,
    messageEn: 'Too many authorization status checks. Please retry in a moment.',
    messageFr: 'Trop de vérifications d’autorisation. Veuillez réessayer sous peu.',
  });

  const ynabCallbackLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 25,
    messageEn: 'Too many OAuth callback attempts. Please wait a few minutes.',
    messageFr: 'Trop de tentatives de connexion OAuth. Veuillez patienter quelques minutes.',
  });

  // 1. Connection & OAuth configuration status
  app.get('/api/ynab/status', ynabApiLimiter, (req, res) => {
    const { clientId, clientSecret } = getYnabCredentials();
    const configured = clientId.length > 0 && clientSecret.length > 0;
    const token = extractBearerToken(req);
    const session = configured && token ? unsealSessionToken(token, clientSecret) : null;

    res.json({
      configured,
      connected: Boolean(session),
      redirectUri: getYnabRedirectUri(port),
      expiresAt: session ? session.expiresAt : null,
    });
  });

  // 2. Construct YNAB OAuth 2.0 Authorization URL (read-only scope + stateless HMAC state)
  app.get('/api/ynab/auth/url', ynabApiLimiter, (req, res) => {
    const isFr = req.query.locale === 'fr';
    const { clientId, clientSecret } = getYnabCredentials();

    if (!clientId || !clientSecret) {
      res.status(503).json({
        error: isFr
          ? 'L’intégration OAuth YNAB n’est pas encore configurée. Ajoutez YNAB_CLIENT_ID et YNAB_CLIENT_SECRET dans Paramètres > Secrets.'
          : 'YNAB OAuth is not configured yet. Add YNAB_CLIENT_ID and YNAB_CLIENT_SECRET in Settings > Secrets.',
      });
      return;
    }

    const { state, nonce } = createSignedOAuthState(isFr ? 'fr' : 'en', clientSecret);
    const pollToken = createSignedPollToken(nonce, clientSecret);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getYnabRedirectUri(port),
      response_type: 'code',
      scope: 'read-only',
      state,
    });

    res.json({
      url: `${YNAB_OAUTH_AUTHORIZE_URL}?${params.toString()}`,
      pollToken,
    });
  });

  // 2b. Poll endpoint for COOP-severed OAuth popups (one-time handoff keyed by signed pollToken)
  app.get('/api/ynab/auth/poll', ynabPollLimiter, (req, res) => {
    pruneLocalGuards();
    const { clientSecret } = getYnabCredentials();
    const pollToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';

    if (!clientSecret || !pollToken) {
      res.status(400).json({ status: 'error', error: 'Invalid poll token' });
      return;
    }

    const nonce = verifySignedPollToken(pollToken, clientSecret);
    if (!nonce) {
      res.status(400).json({ status: 'error', error: 'Expired or invalid poll token' });
      return;
    }

    const entry = pendingHandoffs.get(nonce);
    if (!entry) {
      res.json({ status: 'pending' });
      return;
    }

    pendingHandoffs.delete(nonce); // Strictly one-time retrieval
    if (entry.status === 'success' && entry.sessionToken) {
      res.json({ status: 'success', sessionToken: entry.sessionToken });
      return;
    }

    res.json({ status: 'error', error: entry.error || 'YNAB authorization failed' });
  });

  // 3. OAuth Callback Handler (registers both trailing and non-trailing slash)
  const handleCallback = async (req: Request, res: Response) => {
    pruneLocalGuards();
    const targetOrigin = getCanonicalAppOrigin(port);
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';

    const { clientId, clientSecret } = getYnabCredentials();
    if (!clientId || !clientSecret) {
      const msg = 'YNAB OAuth credentials are missing on the server.';
      sendOAuthPopupResponse(
        res,
        503,
        { type: 'YNAB_OAUTH_ERROR', error: msg },
        'Configuration Required',
        msg,
        targetOrigin
      );
      return;
    }

    const stateCheck = verifySignedOAuthState(state, clientSecret);
    const isFr = stateCheck.valid ? stateCheck.locale === 'fr' : false;
    const validNonce = stateCheck.valid ? stateCheck.nonce : null;

    const recordHandoffError = (errorText: string) => {
      if (validNonce) {
        setBounded(pendingHandoffs, validNonce, {
          status: 'error',
          error: errorText,
          createdAt: Date.now(),
        });
      }
    };

    if (oauthError) {
      const msg = isFr
        ? 'L’autorisation YNAB a été annulée ou refusée.'
        : 'YNAB authorization was canceled or declined.';
      recordHandoffError(msg);
      sendOAuthPopupResponse(
        res,
        200,
        { type: 'YNAB_OAUTH_ERROR', error: msg },
        isFr ? 'Connexion YNAB annulée' : 'YNAB Connection Canceled',
        msg,
        targetOrigin
      );
      return;
    }

    if (!code || code.length > 2048) {
      console.warn('YNAB callback missing authorization code');
      const msg = isFr
        ? 'Aucun code d’autorisation YNAB n’a été reçu. Veuillez relancer la connexion depuis ClearBasis.'
        : 'No YNAB authorization code was received. Please start the connection again from ClearBasis.';
      recordHandoffError(msg);
      sendOAuthPopupResponse(
        res,
        400,
        { type: 'YNAB_OAUTH_ERROR', error: msg },
        isFr ? 'Erreur d’autorisation YNAB' : 'YNAB Authorization Error',
        msg,
        targetOrigin
      );
      return;
    }

    if (!stateCheck.valid) {
      console.warn('YNAB callback state check failed:', stateCheck.reason);
      const msg = isFr
        ? 'Requête OAuth YNAB invalide ou expirée. Veuillez relancer la connexion depuis ClearBasis.'
        : 'Invalid or expired YNAB OAuth state. Please start the connection again from ClearBasis.';
      sendOAuthPopupResponse(
        res,
        400,
        { type: 'YNAB_OAUTH_ERROR', error: msg },
        isFr ? 'Erreur d’autorisation YNAB' : 'YNAB Authorization Error',
        msg,
        targetOrigin
      );
      return;
    }

    try {
      const body = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getYnabRedirectUri(port),
        grant_type: 'authorization_code',
        code,
      });

      const tokenResp = await fetch(YNAB_OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!tokenResp.ok) {
        const msg = isFr
          ? 'Impossible d’échanger le code d’autorisation YNAB. Vérifiez que l’URL de redirection correspond exactement à votre application YNAB.'
          : 'Could not exchange the YNAB authorization code. Verify that the Redirect URI matches your YNAB OAuth app settings.';
        recordHandoffError(msg);
        sendOAuthPopupResponse(
          res,
          400,
          { type: 'YNAB_OAUTH_ERROR', error: msg },
          isFr ? 'Échec de l’échange OAuth' : 'OAuth Exchange Failed',
          msg,
          targetOrigin
        );
        return;
      }

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };

      if (!tokenData.access_token) {
        throw new Error('Missing access_token in YNAB response');
      }

      const now = Date.now();
      const sealedToken = sealSessionToken(
        {
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token ?? null,
          expiresAt: now + Math.max(300, Number(tokenData.expires_in) || 7200) * 1000,
          issuedAt: now,
        },
        clientSecret
      );

      setBounded(pendingHandoffs, stateCheck.nonce, {
        status: 'success',
        sessionToken: sealedToken,
        createdAt: now,
      });

      sendOAuthPopupResponse(
        res,
        200,
        { type: 'YNAB_OAUTH_SUCCESS', sessionToken: sealedToken },
        isFr ? 'YNAB connecté avec succès' : 'YNAB Connected',
        isFr
          ? 'Vous pouvez fermer cette fenêtre et revenir à ClearBasis.'
          : 'Authentication successful. You can close this window and return to ClearBasis.',
        targetOrigin
      );
    } catch {
      const msg = isFr
        ? 'Une erreur est survenue lors de la connexion à YNAB. Réessayez.'
        : 'An error occurred while connecting to YNAB. Please try again.';
      recordHandoffError(msg);
      sendOAuthPopupResponse(
        res,
        502,
        { type: 'YNAB_OAUTH_ERROR', error: msg },
        isFr ? 'Erreur de connexion' : 'Connection Error',
        msg,
        targetOrigin
      );
    }
  };

  app.get(['/auth/ynab/callback', '/auth/ynab/callback/'], ynabCallbackLimiter, handleCallback);

  // 4. Disconnect server-side YNAB session (only revoke cryptographically valid tokens to prevent map-flooding DoS)
  app.post('/api/ynab/disconnect', ynabApiLimiter, (req, res) => {
    const token = extractBearerToken(req);
    const { clientSecret } = getYnabCredentials();
    if (token && clientSecret && unsealSessionToken(token, clientSecret)) {
      setBounded(revokedSessionHashes, hashToken(token), Date.now());
    }
    res.json({ disconnected: true });
  });

  // 5. List user's YNAB budgets
  app.get('/api/ynab/budgets', ynabApiLimiter, async (req, res) => {
    const isFr = req.query.locale === 'fr';
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: isFr ? 'Connectez votre compte YNAB d’abord.' : 'Connect your YNAB account first.',
      });
      return;
    }

    try {
      const data = await ynabApiGet<{
        budgets: Array<{
          id: string;
          name: string;
          last_modified_on?: string;
          currency_format?: { iso_code?: string } | null;
        }>;
      }>(token, '/budgets', port, res);

      const budgets = (data.budgets ?? [])
        .map((b) => ({
          id: String(b.id),
          name: String(b.name || 'Budget'),
          lastModifiedOn: String(b.last_modified_on || ''),
          currencyCode: String(b.currency_format?.iso_code || 'CAD'),
        }))
        .sort((a, b) => b.lastModifiedOn.localeCompare(a.lastModifiedOn));

      res.json({ budgets });
    } catch (err) {
      sendYnabError(res, err, isFr);
    }
  });

  // 6. List categories & accounts for a selected budget
  app.get('/api/ynab/budgets/:budgetId/details', ynabApiLimiter, async (req, res) => {
    const isFr = req.query.locale === 'fr';
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: isFr ? 'Connectez votre compte YNAB d’abord.' : 'Connect your YNAB account first.',
      });
      return;
    }

    const budgetId = String(req.params.budgetId || '').trim();
    if (!SAFE_ID_REGEX.test(budgetId)) {
      res.status(400).json({
        error: isFr ? 'Identifiant de budget YNAB invalide.' : 'Invalid YNAB budget ID.',
      });
      return;
    }

    try {
      const [catData, accData] = await Promise.all([
        ynabApiGet<{ category_groups: YnabApiCategoryGroup[] }>(
          token,
          `/budgets/${encodeURIComponent(budgetId)}/categories`,
          port,
          res
        ),
        ynabApiGet<{ accounts: YnabApiAccount[] }>(
          token,
          `/budgets/${encodeURIComponent(budgetId)}/accounts`,
          port,
          res
        ),
      ]);

      const excludedGroups = new Set([
        'Internal Master Category',
        'Credit Card Payments',
        'Hidden Categories',
      ]);

      const categories = (catData.category_groups ?? [])
        .filter((g) => !g.deleted && !excludedGroups.has(g.name))
        .flatMap((g) =>
          (g.categories ?? [])
            .filter((c) => !c.deleted)
            .map((c) => ({
              id: c.id,
              groupId: g.id,
              groupName: g.name,
              name: c.name,
              hidden: Boolean(c.hidden || g.hidden),
              budgeted: Math.round((c.budgeted || 0) / 10) / 100,
              activity: Math.round((c.activity || 0) / 10) / 100,
              balance: Math.round((c.balance || 0) / 10) / 100,
            }))
        );

      const accounts = (accData.accounts ?? [])
        .filter((a) => !a.deleted)
        .map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          closed: Boolean(a.closed),
          balance: Math.round((a.balance || 0) / 10) / 100,
          debtInterestRate: extractLatestDebtRate(a.debt_interest_rates),
        }));

      res.json({ categories, accounts });
    } catch (err) {
      sendYnabError(res, err, isFr);
    }
  });

  // 7. Compute live pre-fill preview from mapped categories + optional mortgage account
  app.post('/api/ynab/budgets/:budgetId/preview', ynabApiLimiter, async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isFr = body.locale === 'fr';
    const token = extractBearerToken(req);

    if (!token) {
      res.status(401).json({
        error: isFr ? 'Connectez votre compte YNAB d’abord.' : 'Connect your YNAB account first.',
      });
      return;
    }

    const budgetId = String(req.params.budgetId || '').trim();
    if (!SAFE_ID_REGEX.test(budgetId)) {
      res.status(400).json({
        error: isFr ? 'Identifiant de budget YNAB invalide.' : 'Invalid YNAB budget ID.',
      });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultSince = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const sinceDate =
      typeof body.sinceDate === 'string' && ISO_DATE_REGEX.test(body.sinceDate)
        ? body.sinceDate
        : defaultSince;
    const untilDate =
      typeof body.untilDate === 'string' && ISO_DATE_REGEX.test(body.untilDate)
        ? body.untilDate
        : todayIso;

    if (sinceDate > untilDate) {
      res.status(400).json({
        error: isFr
          ? 'La date de début doit être antérieure à la date de fin.'
          : 'Start date must be on or before end date.',
      });
      return;
    }

    const budgetName =
      typeof body.budgetName === 'string' && body.budgetName.trim()
        ? body.budgetName.trim().slice(0, 120)
        : 'YNAB Budget';

    const improvementMode =
      body.improvementMode === 'by_transaction' ? 'by_transaction' : 'by_category';
    const minImprovementAmount = Math.min(
      100_000,
      Math.max(0, Number(body.minImprovementAmount) || 100)
    );
    const includeMortgageMonths = Boolean(body.includeMortgageMonths);

    const selectedMortgageAccountId =
      typeof body.selectedMortgageAccountId === 'string' &&
      SAFE_ID_REGEX.test(body.selectedMortgageAccountId.trim())
        ? body.selectedMortgageAccountId.trim()
        : null;

    const rawMappings =
      body.mappings && typeof body.mappings === 'object' && !Array.isArray(body.mappings)
        ? (body.mappings as Record<string, unknown>)
        : {};

    const cleanMappings = new Map<string, { target: string; improvementCategory: string }>();
    let count = 0;
    for (const [catId, entry] of Object.entries(rawMappings)) {
      if (count >= 250) break;
      if (!SAFE_ID_REGEX.test(catId)) continue;
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const target = typeof rec.target === 'string' ? rec.target : 'ignore';
      if (!ALLOWED_TARGETS.has(target) || target === 'ignore') continue;
      const impCat =
        typeof rec.improvementCategory === 'string' &&
        ALLOWED_IMPROVEMENT_CATEGORIES.has(rec.improvementCategory)
          ? rec.improvementCategory
          : 'other';
      cleanMappings.set(catId, { target, improvementCategory: impCat });
      count += 1;
    }

    if (cleanMappings.size === 0 && !selectedMortgageAccountId) {
      res.status(400).json({
        error: isFr
          ? 'Associez au moins une catégorie YNAB ou un compte hypothécaire avant de prévisualiser.'
          : 'Map at least one YNAB category or select a mortgage account before previewing.',
      });
      return;
    }

    try {
      const [txData, catData, accData] = await Promise.all([
        ynabApiGet<{ transactions: YnabApiTransaction[] }>(
          token,
          `/budgets/${encodeURIComponent(budgetId)}/transactions?since_date=${encodeURIComponent(sinceDate)}`,
          port,
          res
        ),
        ynabApiGet<{ category_groups: YnabApiCategoryGroup[] }>(
          token,
          `/budgets/${encodeURIComponent(budgetId)}/categories`,
          port,
          res
        ),
        selectedMortgageAccountId
          ? ynabApiGet<{ accounts: YnabApiAccount[] }>(
              token,
              `/budgets/${encodeURIComponent(budgetId)}/accounts`,
              port,
              res
            )
          : Promise.resolve({ accounts: [] as YnabApiAccount[] }),
      ]);

      const categoryNameById = new Map<string, string>();
      for (const grp of catData.category_groups ?? []) {
        for (const cat of grp.categories ?? []) {
          categoryNameById.set(cat.id, cat.name);
        }
      }

      const windowMonths = computeWindowMonths(sinceDate, untilDate);

      interface TargetBucket {
        netOutflowMilliunits: number;
        transactionCount: number;
        months: Set<string>;
        categoryIds: Set<string>;
      }

      const targetBuckets = new Map<string, TargetBucket>();
      const improvementByCat = new Map<
        string,
        {
          categoryId: string;
          categoryName: string;
          improvementCategory: string;
          netOutflowMilliunits: number;
          transactionCount: number;
          earliestDate: string;
          latestDate: string;
        }
      >();
      const improvementTxs: Array<{
        id: string;
        name: string;
        category: string;
        cost: number;
        sourceCategoryName: string;
        dateLabel: string;
      }> = [];

      const recordItem = (params: {
        id: string;
        date: string;
        amountMilliunits: number;
        categoryId: string | null | undefined;
        categoryName: string | null | undefined;
        payeeName: string | null | undefined;
        memo: string | null | undefined;
      }) => {
        if (!params.categoryId) return;
        const mapping = cleanMappings.get(params.categoryId);
        if (!mapping) return;

        const outflowMilli = -params.amountMilliunits;
        const monthKey = params.date.slice(0, 7);
        const catName =
          categoryNameById.get(params.categoryId) ||
          params.categoryName ||
          (isFr ? 'Catégorie YNAB' : 'YNAB Category');

        if (mapping.target === 'improvement') {
          const impCategory =
            mapping.improvementCategory !== 'other'
              ? mapping.improvementCategory
              : guessImprovementCategory(catName);

          const existing = improvementByCat.get(params.categoryId);
          if (existing) {
            existing.netOutflowMilliunits += outflowMilli;
            existing.transactionCount += 1;
            if (params.date < existing.earliestDate) existing.earliestDate = params.date;
            if (params.date > existing.latestDate) existing.latestDate = params.date;
          } else {
            improvementByCat.set(params.categoryId, {
              categoryId: params.categoryId,
              categoryName: catName,
              improvementCategory: impCategory,
              netOutflowMilliunits: outflowMilli,
              transactionCount: 1,
              earliestDate: params.date,
              latestDate: params.date,
            });
          }

          const dollars = outflowMilli / 1000;
          if (dollars >= minImprovementAmount) {
            const labelParts = [params.payeeName?.trim(), params.memo?.trim()].filter(Boolean);
            const txName = (labelParts.length > 0 ? labelParts.join(' — ') : catName).slice(0, 110);
            improvementTxs.push({
              id: `ynab_tx_${params.id.slice(0, 20)}`,
              name: txName,
              category: impCategory,
              cost: Math.round(dollars),
              sourceCategoryName: catName,
              dateLabel: params.date,
            });
          }
          return;
        }

        let bucket = targetBuckets.get(mapping.target);
        if (!bucket) {
          bucket = {
            netOutflowMilliunits: 0,
            transactionCount: 0,
            months: new Set<string>(),
            categoryIds: new Set<string>(),
          };
          targetBuckets.set(mapping.target, bucket);
        }

        bucket.netOutflowMilliunits += outflowMilli;
        bucket.transactionCount += 1;
        bucket.months.add(monthKey);
        bucket.categoryIds.add(params.categoryId);
      };

      let totalTransactionsScanned = 0;
      for (const tx of txData.transactions ?? []) {
        if (tx.deleted) continue;
        if (!tx.date || tx.date < sinceDate || tx.date > untilDate) continue;
        totalTransactionsScanned += 1;

        if (Array.isArray(tx.subtransactions) && tx.subtransactions.length > 0) {
          for (const sub of tx.subtransactions) {
            if (sub.deleted) continue;
            recordItem({
              id: sub.id,
              date: tx.date,
              amountMilliunits: sub.amount || 0,
              categoryId: sub.category_id,
              categoryName: sub.category_name,
              payeeName: sub.payee_name || tx.payee_name,
              memo: sub.memo || tx.memo,
            });
          }
        } else {
          recordItem({
            id: tx.id,
            date: tx.date,
            amountMilliunits: tx.amount || 0,
            categoryId: tx.category_id,
            categoryName: tx.category_name,
            payeeName: tx.payee_name,
            memo: tx.memo,
          });
        }
      }

      const mappedFields: Array<{
        fieldKey: string;
        value: number;
        rawTotal: number;
        transactionCount: number;
        activeMonths: number;
        annualized: boolean;
        categoryNames: string[];
        note: string;
      }> = [];

      const getCatNames = (ids: Set<string>) =>
        Array.from(ids).map((id) => categoryNameById.get(id) || id);

      const isApproxOneYear = windowMonths >= 11.5 && windowMonths <= 12.5;

      const pushAnnualizedField = (fieldKey: 'annualPropertyTax' | 'annualInsurance') => {
        const b = targetBuckets.get(fieldKey);
        if (!b) return;
        const rawTotal = Math.max(0, Math.round(b.netOutflowMilliunits / 1000));
        if (rawTotal <= 0) return;
        const value = isApproxOneYear ? rawTotal : Math.round((rawTotal / windowMonths) * 12);
        const annualized = !isApproxOneYear;
        mappedFields.push({
          fieldKey,
          value,
          rawTotal,
          transactionCount: b.transactionCount,
          activeMonths: b.months.size,
          annualized,
          categoryNames: getCatNames(b.categoryIds),
          note: annualized
            ? isFr
              ? `${rawTotal.toLocaleString('fr-CA')} $ sur ${windowMonths} mois, annualisé sur 12 mois`
              : `$${rawTotal.toLocaleString('en-CA')} over ${windowMonths} months, annualized to 12 months`
            : isFr
            ? `Total sur 12 mois (${b.transactionCount} transactions)`
            : `12-month total (${b.transactionCount} transactions)`,
        });
      };

      const pushMonthlyField = (
        fieldKey:
          | 'monthlyCondoFees'
          | 'monthlyMaintenance'
          | 'monthlyOtherCarrying'
          | 'extraMonthlyPrincipal'
      ) => {
        const b = targetBuckets.get(fieldKey);
        if (!b) return;
        const rawTotal = Math.max(0, Math.round(b.netOutflowMilliunits / 1000));
        if (rawTotal <= 0) return;
        const value = Math.round(rawTotal / windowMonths);
        mappedFields.push({
          fieldKey,
          value,
          rawTotal,
          transactionCount: b.transactionCount,
          activeMonths: b.months.size,
          annualized: false,
          categoryNames: getCatNames(b.categoryIds),
          note: isFr
            ? `Moyenne mensuelle de ${rawTotal.toLocaleString('fr-CA')} $ sur ${windowMonths} mois`
            : `Monthly average of $${rawTotal.toLocaleString('en-CA')} across ${windowMonths} months`,
        });
      };

      const pushCumulativeField = (
        fieldKey: 'buyerClosingDollar' | 'fixedSellingCosts' | 'lumpSumPrincipal'
      ) => {
        const b = targetBuckets.get(fieldKey);
        if (!b) return;
        const rawTotal = Math.max(0, Math.round(b.netOutflowMilliunits / 1000));
        if (rawTotal <= 0) return;
        mappedFields.push({
          fieldKey,
          value: rawTotal,
          rawTotal,
          transactionCount: b.transactionCount,
          activeMonths: b.months.size,
          annualized: false,
          categoryNames: getCatNames(b.categoryIds),
          note: isFr
            ? `Total cumulatif (${b.transactionCount} transactions)`
            : `Cumulative total (${b.transactionCount} transactions)`,
        });
      };

      pushAnnualizedField('annualPropertyTax');
      pushAnnualizedField('annualInsurance');
      pushMonthlyField('monthlyCondoFees');
      pushMonthlyField('monthlyMaintenance');
      pushMonthlyField('monthlyOtherCarrying');
      pushMonthlyField('extraMonthlyPrincipal');
      pushCumulativeField('lumpSumPrincipal');
      pushCumulativeField('buyerClosingDollar');
      pushCumulativeField('fixedSellingCosts');

      let mortgageSummary: {
        totalPaid: number;
        averageMonthly: number;
        distinctMonths: number;
        transactionCount: number;
        categoryNames: string[];
      } | null = null;

      const mortBucket = targetBuckets.get('mortgagePayment');
      if (mortBucket && mortBucket.transactionCount > 0) {
        const totalPaid = Math.max(0, Math.round(mortBucket.netOutflowMilliunits / 1000));
        const distinctMonths = mortBucket.months.size;
        const averageMonthly = distinctMonths > 0 ? Math.round(totalPaid / distinctMonths) : 0;
        const catNames = getCatNames(mortBucket.categoryIds);

        mortgageSummary = {
          totalPaid,
          averageMonthly,
          distinctMonths,
          transactionCount: mortBucket.transactionCount,
          categoryNames: catNames,
        };

        if (includeMortgageMonths && distinctMonths > 0) {
          mappedFields.push({
            fieldKey: 'monthsOwned',
            value: distinctMonths,
            rawTotal: totalPaid,
            transactionCount: mortBucket.transactionCount,
            activeMonths: distinctMonths,
            annualized: false,
            categoryNames: catNames,
            note: isFr
              ? `${distinctMonths} mois distincts avec paiements hypothécaires (${totalPaid.toLocaleString('fr-CA')} $ au total)`
              : `${distinctMonths} distinct months with mortgage payments ($${totalPaid.toLocaleString('en-CA')} total)`,
          });
        }
      }

      if (selectedMortgageAccountId) {
        const matchedAccount = (accData.accounts ?? []).find(
          (a) => a.id === selectedMortgageAccountId && !a.deleted
        );
        if (matchedAccount) {
          const payoff = Math.round(Math.abs((matchedAccount.balance || 0) / 1000));
          if (payoff > 0) {
            mappedFields.push({
              fieldKey: 'remainingBalance',
              value: payoff,
              rawTotal: payoff,
              transactionCount: 1,
              activeMonths: 1,
              annualized: false,
              categoryNames: [matchedAccount.name],
              note: isFr
                ? `Solde actuel du compte YNAB « ${matchedAccount.name} »`
                : `Current balance from YNAB account "${matchedAccount.name}"`,
            });
          }

          const debtRate = extractLatestDebtRate(matchedAccount.debt_interest_rates);
          if (debtRate !== null) {
            mappedFields.push({
              fieldKey: 'interestRate',
              value: debtRate,
              rawTotal: debtRate,
              transactionCount: 1,
              activeMonths: 1,
              annualized: false,
              categoryNames: [matchedAccount.name],
              note: isFr
                ? `Taux d’intérêt configuré dans le compte prêt YNAB « ${matchedAccount.name} »`
                : `Interest rate recorded on YNAB loan account "${matchedAccount.name}"`,
            });
          }
        }
      }

      const mappedImprovements =
        improvementMode === 'by_transaction'
          ? improvementTxs
              .sort((a, b) => b.cost - a.cost)
              .slice(0, 30)
              .map((tx) => ({
                id: tx.id,
                name: tx.name,
                category: tx.category,
                cost: tx.cost,
                transactionCount: 1,
                sourceCategoryName: tx.sourceCategoryName,
                dateLabel: tx.dateLabel,
              }))
          : Array.from(improvementByCat.values())
              .map((entry) => ({
                id: `ynab_cat_${entry.categoryId.slice(0, 20)}`,
                name: entry.categoryName,
                category: entry.improvementCategory,
                cost: Math.max(0, Math.round(entry.netOutflowMilliunits / 1000)),
                transactionCount: entry.transactionCount,
                sourceCategoryName: entry.categoryName,
                dateLabel:
                  entry.earliestDate === entry.latestDate
                    ? entry.latestDate
                    : `${entry.earliestDate} → ${entry.latestDate}`,
              }))
              .filter((imp) => imp.cost > 0)
              .sort((a, b) => b.cost - a.cost)
              .slice(0, 30);

      res.json({
        budgetId,
        budgetName,
        sinceDate,
        untilDate,
        windowMonths,
        totalTransactionsScanned,
        mappedFields,
        mappedImprovements,
        mortgageSummary,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      sendYnabError(res, err, isFr);
    }
  });
}

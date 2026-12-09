import type { NextFunction, Request, Response } from 'express';

/**
 * Sets baseline HTTP security headers across all responses and disables
 * caching on sensitive API / OAuth endpoints so financial data and
 * session tokens are never stored in browser or proxy caches.
 */
export function securityHeadersMiddleware(isProd: boolean) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }

    next();
  };
}

function tryParseOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the canonical origin of this server from APP_URL (preferred) or localhost.
 */
export function getCanonicalAppOrigin(port: number): string {
  const appOrigin = tryParseOrigin(process.env.APP_URL?.trim());
  if (appOrigin) return appOrigin;
  return `http://localhost:${port}`;
}

/**
 * Enforces strict same-origin checks on state-changing API requests (POST/PUT/PATCH/DELETE).
 * Defends against cross-site request forgery (CSRF) and unauthorized third-party sites
 * invoking expensive AI or OAuth endpoints.
 */
export function enforceSameOrigin(port: number, isProd: boolean) {
  const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    // Modern browsers attach Sec-Fetch-Site automatically and scripts cannot spoof it.
    const secFetchSite = req.headers['sec-fetch-site'];
    if (typeof secFetchSite === 'string' && secFetchSite === 'cross-site') {
      res.status(403).json({
        error: 'Cross-site requests are not permitted.',
      });
      return;
    }

    const originHeader = req.headers.origin;
    if (typeof originHeader === 'string' && originHeader.trim() !== '') {
      const requestOrigin = tryParseOrigin(originHeader.trim());
      if (!requestOrigin) {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }

      const allowedOrigins = new Set<string>();
      const configuredOrigin = tryParseOrigin(process.env.APP_URL?.trim());
      if (configuredOrigin) allowedOrigins.add(configuredOrigin);

      const host = req.get('host');
      if (host) {
        const proto = req.protocol || (isProd ? 'https' : 'http');
        const hostOrigin = tryParseOrigin(`${proto}://${host}`);
        if (hostOrigin) allowedOrigins.add(hostOrigin);
      }

      if (!isProd) {
        allowedOrigins.add(`http://localhost:${port}`);
        allowedOrigins.add(`http://127.0.0.1:${port}`);
      }

      if (!allowedOrigins.has(requestOrigin)) {
        res.status(403).json({
          error: 'Origin not allowed.',
        });
        return;
      }
    }

    next();
  };
}

export interface RateLimiterOptions {
  /** Window duration in milliseconds. */
  windowMs: number;
  /** Maximum number of requests allowed per client IP within `windowMs`. */
  maxRequests: number;
  /** Maximum distinct client keys retained in memory (prevents OOM under IP-spoof floods). */
  maxTrackedClients?: number;
  /** Localized error messages returned on HTTP 429. */
  messageEn: string;
  messageFr: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

/**
 * Bounded per-IP fixed-window rate limiter middleware.
 *
 * Architectural note: This in-memory store works cleanly for single-instance
 * deployments and local study. For horizontally scaled Cloud Run deployments,
 * swap the internal Map for a shared Redis / Memorystore adapter behind a
 * RateLimitStore port so limits apply globally across all container instances.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    maxRequests,
    maxTrackedClients = 10_000,
    messageEn,
    messageFr,
  } = options;

  const buckets = new Map<string, RateLimitBucket>();

  const pruneExpired = (now: number) => {
    for (const [key, bucket] of buckets.entries()) {
      if (now >= bucket.resetAt) {
        buckets.delete(key);
      }
    }
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (buckets.size > maxTrackedClients / 2) {
      pruneExpired(now);
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    let bucket = buckets.get(clientIp);

    if (!bucket || now >= bucket.resetAt) {
      if (buckets.size >= maxTrackedClients) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(clientIp, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, maxRequests - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (bucket.count > maxRequests) {
      const isFr = req.body?.locale === 'fr' || req.query?.locale === 'fr';
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({
        error: isFr ? messageFr : messageEn,
      });
      return;
    }

    next();
  };
}

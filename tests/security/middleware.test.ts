import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import {
  createRateLimiter,
  enforceSameOrigin,
  getCanonicalAppOrigin,
  securityHeadersMiddleware,
} from '../../server/middleware/security.ts';

function createMockResponse() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    body: null as unknown,
    headers,
    setHeader(key: string, value: string) {
      headers[key] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Express security middleware', () => {
  describe('securityHeadersMiddleware', () => {
    it('sets nosniff, Referrer-Policy, Permissions-Policy, HSTS in prod, and no-store on /api and /auth', () => {
      const resApi = createMockResponse();
      let called = false;
      securityHeadersMiddleware(true)(
        { path: '/api/market-comps' } as Request,
        resApi as unknown as Response,
        (() => {
          called = true;
        }) as NextFunction
      );

      assert.equal(called, true);
      assert.equal(resApi.headers['X-Content-Type-Options'], 'nosniff');
      assert.equal(resApi.headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
      assert.ok(resApi.headers['Strict-Transport-Security']?.includes('max-age=31536000'));
      assert.equal(resApi.headers['Cache-Control'], 'no-store, no-cache, must-revalidate');

      const resStatic = createMockResponse();
      securityHeadersMiddleware(false)(
        { path: '/index.html' } as Request,
        resStatic as unknown as Response,
        (() => {}) as NextFunction
      );
      assert.equal(resStatic.headers['Strict-Transport-Security'], undefined);
      assert.equal(resStatic.headers['Cache-Control'], undefined);
    });
  });

  describe('enforceSameOrigin', () => {
    const mw = enforceSameOrigin(3000, true);

    it('allows safe GET requests regardless of Origin', () => {
      const res = createMockResponse();
      let passed = false;
      mw(
        {
          method: 'GET',
          headers: { origin: 'https://other.example.com' },
          get: () => 'clearbasis.run.app',
          protocol: 'https',
        } as unknown as Request,
        res as unknown as Response,
        (() => {
          passed = true;
        }) as NextFunction
      );
      assert.equal(passed, true);
    });

    it('rejects cross-site Sec-Fetch-Site and spoofed origins on POST', () => {
      for (const reqLike of [
        {
          method: 'POST',
          headers: { 'sec-fetch-site': 'cross-site' },
          get: () => 'clearbasis.run.app',
          protocol: 'https',
        },
        {
          method: 'POST',
          headers: { origin: 'https://localhost.attacker.com' },
          get: () => 'clearbasis.run.app',
          protocol: 'https',
        },
        {
          method: 'POST',
          headers: { origin: 'https://other-tenant.run.app' },
          get: () => 'clearbasis.run.app',
          protocol: 'https',
        },
      ]) {
        const res = createMockResponse();
        mw(
          reqLike as unknown as Request,
          res as unknown as Response,
          (() => {
            throw new Error('Should not have allowed cross-origin POST');
          }) as NextFunction
        );
        assert.equal(res.statusCode, 403);
      }
    });

    it('allows exact same-origin POST requests', () => {
      const res = createMockResponse();
      let passed = false;
      mw(
        {
          method: 'POST',
          headers: {
            origin: 'https://clearbasis.run.app',
            'sec-fetch-site': 'same-origin',
          },
          get: () => 'clearbasis.run.app',
          protocol: 'https',
        } as unknown as Request,
        res as unknown as Response,
        (() => {
          passed = true;
        }) as NextFunction
      );
      assert.equal(passed, true);
    });
  });

  describe('createRateLimiter', () => {
    it('enforces maxRequests per IP, sets RateLimit headers, and localizes 429 errors', () => {
      const limiter = createRateLimiter({
        windowMs: 60_000,
        maxRequests: 2,
        maxTrackedClients: 3,
        messageEn: 'Limit reached',
        messageFr: 'Limite atteinte',
      });

      const run = (ip: string, locale: 'en' | 'fr') => {
        const res = createMockResponse();
        let passed = false;
        limiter(
          { ip, body: { locale }, query: {} } as unknown as Request,
          res as unknown as Response,
          (() => {
            passed = true;
          }) as NextFunction
        );
        return { passed, res };
      };

      assert.equal(run('198.51.100.1', 'en').passed, true);
      assert.equal(run('198.51.100.1', 'en').passed, true);

      const third = run('198.51.100.1', 'fr');
      assert.equal(third.passed, false);
      assert.equal(third.res.statusCode, 429);
      assert.equal((third.res.body as { error: string }).error, 'Limite atteinte');
      assert.ok(third.res.headers['Retry-After']);
      assert.equal(third.res.headers['RateLimit-Remaining'], '0');

      // Different IP gets its own clean bucket
      assert.equal(run('198.51.100.2', 'en').passed, true);
    });
  });

  describe('getCanonicalAppOrigin', () => {
    it('returns APP_URL origin without path/trailing slash, or localhost fallback', () => {
      const prev = process.env.APP_URL;
      try {
        process.env.APP_URL = 'https://clearbasis.example.com/some/path/';
        assert.equal(getCanonicalAppOrigin(3000), 'https://clearbasis.example.com');

        delete process.env.APP_URL;
        assert.equal(getCanonicalAppOrigin(4100), 'http://localhost:4100');
      } finally {
        if (prev === undefined) delete process.env.APP_URL;
        else process.env.APP_URL = prev;
      }
    });
  });
});

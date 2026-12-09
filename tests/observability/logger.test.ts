import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import {
  formatLogEntryLine,
  parseLogLevel,
  redactSensitiveMeta,
  StructuredLogger,
} from '../../shared/domain/logger.ts';
import {
  createRequestLoggerMiddleware,
  type RequestWithId,
} from '../../server/middleware/requestLogger.ts';

test('StructuredLogger: automatically redacts API keys, tokens, emails, addresses, and raw text', () => {
  const redacted = redactSensitiveMeta({
    provider: 'gemini',
    apiKey: 'AIzaSySecret12345',
    access_token: 'ynab_live_token',
    userEmail: 'owner@example.com',
    propertyAddress: '123 Main St, Ottawa',
    rawText: 'Confidential PDF text',
    nested: {
      clientSecret: 'super-secret',
      status: 200,
    },
  });

  assert.equal(redacted.provider, 'gemini');
  assert.equal(redacted.apiKey, '[REDACTED]');
  assert.equal(redacted.access_token, '[REDACTED]');
  assert.equal(redacted.userEmail, '[REDACTED]');
  assert.equal(redacted.propertyAddress, '[REDACTED]');
  assert.equal(redacted.rawText, '[REDACTED]');
  assert.deepEqual(redacted.nested, {
    clientSecret: '[REDACTED]',
    status: 200,
  });
});

test('StructuredLogger: enforces log levels, bounded ring buffer, and subscriber notifications', () => {
  const emitted: string[] = [];
  const logger = new StructuredLogger({
    minLevel: parseLogLevel('info'),
    maxBufferEntries: 10,
    sink: (_entry, formatted) => emitted.push(formatted),
  });

  let notifyCount = 0;
  const unsub = logger.subscribe(() => {
    notifyCount++;
  });

  const scope = logger.scope('TestScope');
  scope.debug('should_be_ignored', { n: 1 });
  assert.equal(logger.getEntries().length, 0);

  for (let i = 0; i < 15; i++) {
    scope.info(`event_${i}`, { i });
  }

  // Ring buffer caps at maxBufferEntries (10), keeping the most recent 10 entries
  assert.equal(logger.getEntries().length, 10);
  assert.equal(logger.getEntries()[0].event, 'event_5');
  assert.equal(logger.getEntries()[9].event, 'event_14');
  assert.equal(notifyCount, 15);
  assert.ok(formatLogEntryLine(logger.getEntries()[0]).includes('[INFO] [TestScope] event_5'));

  unsub();
  logger.clear();
  assert.equal(logger.getEntries().length, 0);
  assert.equal(emitted.length, 15);
});

test('requestLoggerMiddleware: assigns X-Request-Id, strips query strings, and logs completion status', () => {
  const captured: Array<{ level: string; event: string; meta?: Record<string, unknown> }> = [];
  const logger = new StructuredLogger({
    minLevel: 'debug',
    sink: (entry) => captured.push({ level: entry.level, event: entry.event, meta: entry.meta }),
  });

  const middleware = createRequestLoggerMiddleware(logger);
  const headers: Record<string, string> = {};
  let finishHandler: (() => void) | null = null;
  let nextCalled = false;

  const req = {
    method: 'GET',
    originalUrl: '/auth/ynab/callback?code=SECRET_OAUTH_CODE&state=SIGNED_STATE',
  } as RequestWithId;

  const res = {
    statusCode: 200,
    setHeader: (name: string, value: string) => {
      headers[name] = value;
    },
    on: (event: string, cb: () => void) => {
      if (event === 'finish') finishHandler = cb;
    },
  } as unknown as Response;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.ok(req.requestId && req.requestId.length === 8);
  assert.equal(headers['X-Request-Id'], req.requestId);
  assert.ok(finishHandler);

  finishHandler!();

  const complete = captured.find((c) => c.event === 'request.complete');
  assert.ok(complete);
  assert.equal(complete.level, 'info');
  assert.equal(complete.meta?.path, '/auth/ynab/callback');
  assert.ok(!JSON.stringify(complete).includes('SECRET_OAUTH_CODE'));
  assert.equal(complete.meta?.status, 200);
  assert.equal(typeof complete.meta?.durationMs, 'number');

  // Non-API static asset paths are skipped to avoid noisy logs
  const staticCapturedBefore = captured.length;
  middleware(
    { method: 'GET', originalUrl: '/assets/app.js' } as Request,
    res,
    () => {}
  );
  assert.equal(captured.length, staticCapturedBefore);
});

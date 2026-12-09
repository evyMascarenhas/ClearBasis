import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { StructuredLogger } from '../../shared/domain/logger.ts';
import { serverLogger } from '../observability/serverLogger.ts';

export type RequestWithId = Request & { requestId?: string };

/**
 * Assigns a short correlation ID (`X-Request-Id`) and logs HTTP method, sanitized path
 * (excluding query strings/OAuth codes), status code, and duration in ms for `/api/*` & `/auth/*`.
 */
export function createRequestLoggerMiddleware(logger: StructuredLogger = serverLogger) {
  const httpLog = logger.scope('HTTP');

  return function requestLoggerMiddleware(
    req: RequestWithId,
    res: Response,
    next: NextFunction
  ): void {
    const cleanPath = (req.originalUrl || req.url || '').split('?')[0];
    const shouldLog = cleanPath.startsWith('/api/') || cleanPath.startsWith('/auth/');
    if (!shouldLog) {
      next();
      return;
    }

    const requestId = crypto.randomBytes(4).toString('hex');
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startedAt = Date.now();
    httpLog.debug('request.start', {
      requestId,
      method: req.method,
      path: cleanPath,
    });

    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      const meta = {
        requestId,
        method: req.method,
        path: cleanPath,
        status: res.statusCode,
        durationMs,
      };
      if (res.statusCode >= 500) {
        httpLog.error('request.complete', meta);
      } else if (res.statusCode >= 400) {
        httpLog.warn('request.complete', meta);
      } else {
        httpLog.info('request.complete', meta);
      }
    });

    next();
  };
}

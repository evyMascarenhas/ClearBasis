import { parseLogLevel, StructuredLogger } from '../../shared/domain/logger.ts';

const isProd = process.env.NODE_ENV === 'production';

/**
 * Process-wide BFF structured logger.
 * - Uses structured JSON lines in production (cloud log aggregators) and compact readable lines in dev.
 * - Automatically redacts secrets/PII keys via shared/domain/logger.ts.
 * - Configurable via `LOG_LEVEL=debug|info|warn|error`.
 */
export const serverLogger = new StructuredLogger({
  minLevel: parseLogLevel(process.env.LOG_LEVEL, isProd ? 'info' : 'debug'),
  maxBufferEntries: 300,
  jsonOutput: isProd,
});

export function createServerLog(scope: string) {
  return serverLogger.scope(scope);
}

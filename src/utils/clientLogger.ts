import {
  formatLogEntryLine,
  parseLogLevel,
  StructuredLogger,
  type LogEntry,
  type LogLevel,
} from '../../shared/domain/logger';

const LOG_LEVEL_STORAGE_KEY = 'clearbasis_log_level_v1';

function resolveInitialClientLogLevel(): LogLevel {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('debug') === '1') return 'debug';
      const stored = window.localStorage.getItem(LOG_LEVEL_STORAGE_KEY);
      if (stored) return parseLogLevel(stored, 'info');
    }
  } catch {
    // Ignore storage access failures in restricted iframes
  }
  return 'info';
}

/**
 * Browser-side structured logger with bounded ring buffer (250 entries)
 * and live UI subscription so users can view & copy full app diagnostics from Settings.
 */
export const clientLogger = new StructuredLogger({
  minLevel: resolveInitialClientLogLevel(),
  maxBufferEntries: 250,
  jsonOutput: false,
});

export function createClientLog(scope: string) {
  return clientLogger.scope(scope);
}

export function setClientLogLevel(level: LogLevel): void {
  clientLogger.setMinLevel(level);
  try {
    window.localStorage.setItem(LOG_LEVEL_STORAGE_KEY, level);
  } catch {
    // Ignore storage errors
  }
}

export { formatLogEntryLine, type LogEntry, type LogLevel };

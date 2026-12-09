export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  event: string;
  meta?: Record<string, unknown>;
}

const LEVEL_PRIORITY: Readonly<Record<LogLevel, number>> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/**
 * Keys whose values are automatically scrubbed before hitting stdout or the client
 * diagnostic buffer so secrets and document/user PII can never leak into logs.
 */
const SENSITIVE_KEY_PATTERN =
  /(?:api[_-]?key|secret|token|password|passwd|auth(?:orization)?|cookie|email|address|raw[_-]?text|content|base64|payload|body|ssn|sin)/i;

const MAX_STRING_LEN = 220;
const MAX_DEPTH = 3;

export function parseLogLevel(raw: unknown, fallback: LogLevel = 'info'): LogLevel {
  if (typeof raw !== 'string') return fallback;
  const lower = raw.trim().toLowerCase();
  if (lower === 'debug' || lower === 'info' || lower === 'warn' || lower === 'error') {
    return lower;
  }
  return fallback;
}

function sanitizeValue(val: unknown, depth: number): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    return val.length > MAX_STRING_LEN ? `${val.slice(0, MAX_STRING_LEN)}…` : val;
  }
  if (val instanceof Error) {
    return {
      name: val.name,
      message: val.message.slice(0, MAX_STRING_LEN),
    };
  }
  if (depth >= MAX_DEPTH) return '[Object]';

  if (Array.isArray(val)) {
    return val.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }

  if (typeof val === 'object') {
    return redactSensitiveMeta(val as Record<string, unknown>, depth + 1);
  }

  return String(val).slice(0, MAX_STRING_LEN);
}

/**
 * Recursively strips sensitive keys (API keys, tokens, emails, addresses, raw text)
 * and bounds string/array sizes for safe structured logging.
 */
export function redactSensitiveMeta(
  meta: Record<string, unknown>,
  depth = 0
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
      continue;
    }
    if (val === undefined) continue;
    out[key] = sanitizeValue(val, depth);
  }
  return out;
}

export function formatLogEntryLine(entry: LogEntry): string {
  const ts = entry.timestamp.slice(11, 23); // HH:MM:SS.mmm
  const metaPart =
    entry.meta && Object.keys(entry.meta).length > 0 ? ` ${JSON.stringify(entry.meta)}` : '';
  return `[${ts}] [${entry.level.toUpperCase()}] [${entry.scope}] ${entry.event}${metaPart}`;
}

export interface StructuredLoggerOptions {
  minLevel?: LogLevel;
  maxBufferEntries?: number;
  jsonOutput?: boolean;
  sink?: (entry: LogEntry, formatted: string) => void;
}

export interface ScopedLogger {
  debug: (event: string, meta?: Record<string, unknown>) => void;
  info: (event: string, meta?: Record<string, unknown>) => void;
  warn: (event: string, meta?: Record<string, unknown>) => void;
  error: (event: string, meta?: Record<string, unknown>) => void;
}

/**
 * Bounded, zero-dependency, PII-safe structured logger usable on both Node BFF and browser SPA.
 */
export class StructuredLogger {
  private minLevel: LogLevel;
  private readonly maxBufferEntries: number;
  private readonly jsonOutput: boolean;
  private readonly sink: (entry: LogEntry, formatted: string) => void;
  private readonly buffer: LogEntry[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(options: StructuredLoggerOptions = {}) {
    this.minLevel = options.minLevel ?? 'info';
    this.maxBufferEntries = Math.max(10, options.maxBufferEntries ?? 200);
    this.jsonOutput = options.jsonOutput ?? false;
    this.sink =
      options.sink ??
      ((entry, formatted) => {
        if (entry.level === 'error') console.error(formatted);
        else if (entry.level === 'warn') console.warn(formatted);
        else if (entry.level === 'debug') console.debug(formatted);
        else console.info(formatted);
      });
  }

  public setMinLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  public getMinLevel(): LogLevel {
    return this.minLevel;
  }

  public log(
    level: LogLevel,
    scope: string,
    event: string,
    meta?: Record<string, unknown>
  ): LogEntry | null {
    if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[this.minLevel]) {
      return null;
    }

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      scope,
      event,
      ...(meta && Object.keys(meta).length > 0 ? { meta: redactSensitiveMeta(meta) } : {}),
    };

    if (this.buffer.length >= this.maxBufferEntries) {
      this.buffer.shift();
    }
    this.buffer.push(entry);

    const formatted = this.jsonOutput ? JSON.stringify(entry) : formatLogEntryLine(entry);
    this.sink(entry, formatted);

    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Never allow subscriber errors to break logging
      }
    }

    return entry;
  }

  public scope(scopeName: string): ScopedLogger {
    return {
      debug: (event, meta) => {
        this.log('debug', scopeName, event, meta);
      },
      info: (event, meta) => {
        this.log('info', scopeName, event, meta);
      },
      warn: (event, meta) => {
        this.log('warn', scopeName, event, meta);
      },
      error: (event, meta) => {
        this.log('error', scopeName, event, meta);
      },
    };
  }

  public getEntries(): readonly LogEntry[] {
    return this.buffer;
  }

  public formatAll(): string {
    return this.buffer.map(formatLogEntryLine).join('\n');
  }

  public clear(): void {
    this.buffer.length = 0;
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // ignore
      }
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

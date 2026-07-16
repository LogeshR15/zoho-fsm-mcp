/**
 * Structured logger that writes JSON lines to **stderr**.
 *
 * IMPORTANT: An MCP stdio server communicates over stdout, so all logging must
 * go to stderr to avoid corrupting the protocol stream. Secrets are never
 * logged — callers must pass already-redacted values.
 */

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;
type Level = (typeof LEVELS)[number];

const LEVEL_WEIGHT: Record<Level, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/** Keys whose values are redacted if they ever reach the logger. */
const SENSITIVE_KEYS = /(token|secret|authorization|password|refresh|client_secret)/i;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.test(k) ? '[REDACTED]' : redact(v);
    }
    return out;
  }
  return value;
}

class Logger {
  private threshold: number;

  constructor(level: string) {
    const normalized = (LEVELS as readonly string[]).includes(level) ? (level as Level) : 'info';
    this.threshold = LEVEL_WEIGHT[normalized];
  }

  setLevel(level: string): void {
    if ((LEVELS as readonly string[]).includes(level)) {
      this.threshold = LEVEL_WEIGHT[level as Level];
    }
  }

  private write(level: Level, message: string, meta?: Record<string, unknown>): void {
    if (LEVEL_WEIGHT[level] < this.threshold) return;
    const entry = {
      level,
      time: new Date().toISOString(),
      message,
      ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
    };
    process.stderr.write(`${JSON.stringify(entry)}\n`);
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('error', message, meta);
  }
}

export const logger = new Logger(process.env.LOG_LEVEL ?? 'info');
export type { Level as LogLevel };

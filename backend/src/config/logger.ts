import { env } from './env.ts';

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  tenantId?: string;
  userId?: string;
  role?: string;
  [key: string]: unknown;
}

const REDACT_KEYS = new Set([
  'password',
  'passwordHash',
  'password_hash',
  'token',
  'secret',
  'sessionSecret',
  'authorization',
  'cookie',
  'phone',
  'email',
]);

function sanitizeMeta(meta?: LogContext): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACT_KEYS.has(key)) {
      clean[key] = '[REDACTED]';
    } else if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

function writeLog(level: LogLevel, message: string, meta?: LogContext): void {
  if (env.nodeEnv === 'test' && level === 'info') {
    return;
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...sanitizeMeta(meta),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (message: string, meta?: LogContext) => writeLog('info', message, meta),
  warn: (message: string, meta?: LogContext) => writeLog('warn', message, meta),
  error: (message: string, meta?: LogContext) => writeLog('error', message, meta),
};

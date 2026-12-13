import { AsyncLocalStorage } from 'node:async_hooks';

import pino, { type Logger } from 'pino';

export interface RequestContext {
  requestId: string;
  method?: string;
  route?: string;
  userId?: string;
}

const REDACTED_PATHS = [
  'password',
  'passwordHash',
  'token',
  'tokenHash',
  'idempotencyKey',
  'authorization',
  'cookie',
  'body',
  'email',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.tokenHash',
  '*.authorization',
  '*.cookie',
  '*.body',
  '*.email',
  'headers.authorization',
  'headers.cookie',
];

const SAFE_ERROR_FIELDS = [
  'code',
  'severity',
  'routine',
  'table_name',
  'column_name',
  'constraint_name',
  'status',
] as const;

export function serializeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) {
    return { type: typeof error, message: String(error).slice(0, 200) };
  }
  const serialized: Record<string, unknown> = {
    type: error.name,
    message: error.message,
    stack: error.stack,
  };
  const source = error as unknown as Record<string, unknown>;
  for (const field of SAFE_ERROR_FIELDS) {
    if (source[field] !== undefined) serialized[field] = source[field];
  }
  if (error.cause !== undefined) serialized.cause = serializeError(error.cause);
  return serialized;
}

function resolveLevel(): string {
  if (process.env.LOG_LEVEL) return process.env.LOG_LEVEL;
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return 'silent';
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

const baseLogger: Logger = pino({
  level: resolveLevel(),
  base: { service: 'pulso' },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
  redact: { paths: REDACTED_PATHS, censor: '[redacted]' },
  serializers: { err: serializeError },
});

const requestContextStorage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, callback: () => T): T {
  return requestContextStorage.run(context, callback);
}

export function getRequestContext(): RequestContext | undefined {
  return requestContextStorage.getStore();
}

export function setRequestUser(userId: string): void {
  const context = requestContextStorage.getStore();
  if (context) context.userId = userId;
}

export function getLogger(bindings?: Record<string, unknown>): Logger {
  const context = requestContextStorage.getStore();
  const merged = { ...(context ?? {}), ...(bindings ?? {}) };
  return Object.keys(merged).length > 0 ? baseLogger.child(merged) : baseLogger;
}

export function emailDomain(email: string): string | null {
  const at = email.lastIndexOf('@');
  return at >= 0 ? email.slice(at + 1).toLowerCase() : null;
}

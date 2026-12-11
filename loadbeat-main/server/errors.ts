// Central error hook: every unhandled failure is logged in structured form and,
// when ERROR_WEBHOOK_URL is configured, forwarded to an external tracker
// (Sentry/Datadog-style intake). The forward is fire-and-forget and never
// throws, so reporting can never break request handling.
import { recordError } from './metrics.js';

export interface ErrorEnv {
  ERROR_WEBHOOK_URL?: string;
}

export function reportError(err: unknown, context: Record<string, unknown>, env: ErrorEnv = {}, log: (fields: Record<string, unknown>, msg: string) => void = defaultLog): void {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : undefined;
  const kind = err instanceof Error ? err.constructor.name : typeof err;
  recordError(kind);
  log({ ...context, err: message, stack, kind }, 'Unhandled error');
  const url = env.ERROR_WEBHOOK_URL;
  if (!url) return;
  try {
    const body = JSON.stringify({ message, stack, kind, context, at: new Date().toISOString() });
    void fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(3000) }).catch(() => {});
  } catch {
    // Reporting must never throw.
  }
}

function defaultLog(fields: Record<string, unknown>, msg: string): void {
  console.error(JSON.stringify({ level: 'error', ...fields, msg }));
}

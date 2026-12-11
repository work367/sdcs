import { json, boundedText, validSession, verifyPin, issueSession, cookie } from './pinGate.js';
import { inc, recordRateLimit } from './metrics.js';
import { reportError } from './errors.js';
import { asObject, str } from './validate.js';
export { validSession };

export default {
  async fetch(request: Request, env: any, _ctx?: any) {
    const url = new URL(request.url),
      path = url.pathname;
    try {
      if (path === '/api/health') return json({ ok: true, service: 'LeadPulse21 WhatsApp Edition' });
      if (path === '/api/ready') {
        // Readiness: the instance can serve authenticated traffic only when auth material is configured.
        const checks = { sessionSecret: Boolean(env.SESSION_SECRET), pinVerifier: Boolean(env.PIN_VERIFIER) };
        const ready = checks.sessionSecret && checks.pinVerifier;
        return json({ ready, checks }, ready ? 200 : 503);
      }
      if (path === '/api/auth/session' && request.method === 'GET') return json({ unlocked: await validSession(request, env) });
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return json({ error: 'Invalid origin.' }, 403);
      if (path === '/api/auth/lock' && request.method === 'POST') return json({ success: true }, 200, { 'Set-Cookie': cookie('', true) });
      if (path === '/api/auth/unlock' && request.method === 'POST') {
        if (!env.SESSION_SECRET || !env.PIN_VERIFIER || !env.LOGIN_LIMIT) return json({ error: 'Workspace access is not configured.' }, 503);
        if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON required.' }, 415);
        if (!(await env.LOGIN_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success) {
          recordRateLimit('login');
          return json({ error: 'Too many attempts. Try again in a minute.' }, 429, { 'Retry-After': '60' });
        }
        let data: Record<string, unknown>;
        try {
          data = asObject(JSON.parse(await boundedText(request.body, 1000)));
        } catch (error) {
          if (error instanceof Error && error.name === 'ValidationError') return json({ error: error.message }, 400);
          return json({ error: 'Invalid request.' }, 400);
        }
        let pin: string;
        try {
          pin = str(data.pin, 'pin', 7, 6);
        } catch (error) {
          inc('leadpulse_auth_attempts_total', 'PIN unlock attempts by result.', { result: 'invalid' });
          return json({ error: (error as Error).message }, 400);
        }
        if (!(await verifyPin(pin, env))) {
          inc('leadpulse_auth_attempts_total', 'PIN unlock attempts by result.', { result: 'rejected' });
          return json({ error: 'Incorrect PIN. Please try again.' }, 401);
        }
        inc('leadpulse_auth_attempts_total', 'PIN unlock attempts by result.', { result: 'ok' });
        return json({ success: true }, 200, { 'Set-Cookie': cookie(await issueSession(env)) });
      }
      return json({ error: 'Not found.' }, 404);
    } catch (error) {
      reportError(error, { path, method: request.method }, env);
      return json({ error: 'Unable to process the request.' }, 500);
    }
  },
};

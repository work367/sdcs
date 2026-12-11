import { json, boundedText } from './pinGate.js';
import legacyAuth, { validSession } from './pinEntry.js';
import { generateProspects, parseProspectRequest } from './tools/prospectGenerator.js';
import { parseSendRequest, sendWhatsAppMessage, whatsappConfiguration } from './tools/whatsappSender.js';
import { recordRateLimit, recordRequest, renderMetrics } from './metrics.js';
import { reportError } from './errors.js';
import { asObject, ValidationError } from './validate.js';

const metricsHeaders = { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8', 'Cache-Control': 'no-store' };

export function createApp(assets: Record<string, { body: string; type: string; encoding?: string }> = {}) {
  async function route(request: Request, env: any, ctx: any): Promise<Response> {
    const url = new URL(request.url),
      path = url.pathname;
    if (path.startsWith('/api/auth/') || path === '/api/health' || path === '/api/ready') return legacyAuth.fetch(request, env, ctx);
    if (path === '/api/metrics') {
      if (!(await validSession(request, env))) return json({ error: 'Workspace is locked. Enter your PIN.' }, 401);
      return new Response(renderMetrics(), { headers: metricsHeaders });
    }
    if (path.startsWith('/api/')) {
      if (!(await validSession(request, env))) return json({ error: 'Workspace is locked. Enter your PIN.' }, 401);
      const origin = request.headers.get('origin');
      if (request.method === 'POST' && origin && origin !== url.origin) return json({ error: 'Invalid origin.' }, 403);
      if (path === '/api/whatsapp/config' && request.method === 'GET') {
        // Booleans only: the access token itself never leaves the server.
        return json(whatsappConfiguration(env));
      }
      if (path === '/api/prospects/generate' && request.method === 'POST') {
        if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON POST required.' }, 415);
        const limit = await env.SCAN_LIMIT.limit({ key: 'prospects:' + request.headers.get('cf-connecting-ip') });
        if (!limit.success) {
          recordRateLimit('scan');
          return json({ error: 'Please slow down and retry in one minute.' }, 429);
        }
        try {
          return json(await generateProspects(parseProspectRequest(asObject(JSON.parse(await boundedText(request.body, 64000))))));
        } catch (error) {
          if (error instanceof ValidationError) return json({ error: error.message }, 400);
          throw error;
        }
      }
      if (path === '/api/whatsapp/send' && request.method === 'POST') {
        if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON POST required.' }, 415);
        const limit = await env.SCAN_LIMIT.limit({ key: 'send:' + request.headers.get('cf-connecting-ip') });
        if (!limit.success) {
          recordRateLimit('scan');
          return json({ error: 'Please slow down and retry in one minute.' }, 429);
        }
        try {
          return json(await sendWhatsAppMessage(parseSendRequest(asObject(JSON.parse(await boundedText(request.body, 64000)))), env));
        } catch (error) {
          if (error instanceof ValidationError) return json({ error: error.message }, 400);
          if (error instanceof Error && error.name === 'SendConfigurationError') return json({ error: error.message, code: 'WHATSAPP_NOT_CONFIGURED' }, 503);
          const meta = error as any;
          if (meta?.metaStatus) return json({ error: meta.message, details: meta.metaClickable, metaStatus: meta.metaStatus, metaCode: meta.metaCode }, 502);
          throw error;
        }
      }
      return json({ error: 'API route not found.' }, 404);
    }
    if (!['GET', 'HEAD'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
    const asset = assets[path === '/' ? '/index.html' : path];
    if (!asset) return json({ error: 'Not found.' }, 404);
    return new Response(request.method === 'HEAD' ? null : asset.encoding === 'base64' ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0)) : asset.body, {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
      },
    });
  }

  return {
    async fetch(request: Request, env: any, ctx: any) {
      const started = Date.now();
      const requestId =
        request.headers
          .get('x-request-id')
          ?.slice(0, 64)
          .replace(/[^\w.-]/g, '') || crypto.randomUUID();
      let path = '/';
      try {
        path = new URL(request.url).pathname;
        const response = await route(request, env, ctx);
        recordRequest(path, response.status, Date.now() - started);
        const headers = new Headers(response.headers);
        headers.set('X-Request-Id', requestId);
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      } catch (error: any) {
        reportError(error, { path, method: request.method, requestId }, env);
        recordRequest(path, 500, Date.now() - started);
        return json({ error: error.message || 'Unable to process the request.' }, 400, { 'X-Request-Id': requestId });
      }
    },
  };
}

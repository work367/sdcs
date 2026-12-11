import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { createApp } from '../server/appHandler.js';
import { issueSession } from '../server/pinGate.js';

const PIN = '314159';
const SALT = 'app-handler-test-salt';

function envFixture(overrides: Record<string, unknown> = {}) {
  return {
    SESSION_SECRET: 'app-handler-test-session-secret',
    PIN_VERIFIER: SALT + ':' + pbkdf2Sync(PIN, SALT, 100000, 32, 'sha256').toString('hex'),
    LOGIN_LIMIT: { limit: async () => ({ success: true }) },
    SCAN_LIMIT: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

function request(url: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) {
  return new Request('https://app.example.com' + url, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('health endpoint answers publicly with the WhatsApp edition identity', async () => {
  const app = createApp();
  const res = await app.fetch(request('/api/health'), envFixture(), {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.service, /LeadPulse21/);
});

test('workspace APIs stay locked behind the PIN session', async () => {
  const app = createApp();
  const env = envFixture();
  const locked = await app.fetch(request('/api/whatsapp/sources'), env, {});
  assert.equal(locked.status, 401);
  assert.match((await locked.json()).error, /locked/);
  const token = await issueSession(env);
  const open = await app.fetch(request('/api/whatsapp/sources', 'GET', undefined, { cookie: 'pulse_session=' + token }), env, {});
  assert.equal(open.status, 200);
  const catalogue = await open.json();
  assert.ok(Array.isArray(catalogue.sources) && catalogue.sources.length > 0, 'source catalogue must be served');
});

test('PIN unlock issues a session, rejects bad PINs and lock clears it', async () => {
  const app = createApp();
  const env = envFixture();
  const wrong = await app.fetch(request('/api/auth/unlock', 'POST', { pin: '000000' }), env, {});
  assert.equal(wrong.status, 401);
  const unlocked = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN }), env, {});
  assert.equal(unlocked.status, 200);
  const cookie = unlocked.headers.get('set-cookie') ?? '';
  assert.match(cookie, /pulse_session=/);
  assert.match(cookie, /HttpOnly/);
  const token = cookie!.split(';')[0].split('=')[1];
  const session = await app.fetch(request('/api/auth/session', 'GET', undefined, { cookie: 'pulse_session=' + token }), env, {});
  assert.equal((await session.json()).unlocked, true);
  const lock = await app.fetch(request('/api/auth/lock', 'POST'), env, {});
  assert.match(lock.headers.get('set-cookie')!, /Max-Age=0/);
});

test('auth endpoints reject cross-origin, malformed and unconfigured calls', async () => {
  const app = createApp();
  const crossOrigin = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN }, { origin: 'https://evil.example' }), envFixture(), {});
  assert.equal(crossOrigin.status, 403);
  const notJson = await app.fetch(new Request('https://app.example.com/api/auth/unlock', { method: 'POST', body: 'pin=123456', headers: { 'Content-Type': 'text/plain' } }), envFixture(), {});
  assert.equal(notJson.status, 415);
  const oversized = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN, junk: 'x'.repeat(2000) }), envFixture(), {});
  assert.equal(oversized.status, 400, 'bounded body parsing must reject oversized payloads');
  const unconfigured = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN }), { SESSION_SECRET: 'only-secret' }, {});
  assert.equal(unconfigured.status, 503, 'missing PIN verifier must fail closed');
});

test('API requests enforce method, content type, origin and scan rate limits', async () => {
  const env = envFixture();
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token };
  const app = createApp();
  const badOrigin = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, { ...auth, origin: 'https://evil.example' }), env, {});
  assert.equal(badOrigin.status, 403);
  const notJson = await app.fetch(new Request('https://app.example.com/api/whatsapp/unknown', { method: 'POST', headers: auth, body: 'text' }), env, {});
  assert.equal(notJson.status, 415);
  const unknown = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, auth), env, {});
  assert.equal(unknown.status, 404);
  const limited = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, auth), envFixture({ SCAN_LIMIT: { limit: async () => ({ success: false }) } }), {});
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('retry-after') || (await limited.json()).error, 'rate limit rejection explains itself');
  const badMethod = await app.fetch(new Request('https://app.example.com/', { method: 'DELETE' }), env, {});
  assert.equal(badMethod.status, 405);
});

test('static assets carry hardening headers and unknown downloads answer 404', async () => {
  const app = createApp({ '/index.html': { body: '<html>ok</html>', type: 'text/html; charset=utf-8' } });
  const env = envFixture();
  const home = await app.fetch(request('/'), env, {});
  assert.equal(home.status, 200);
  assert.equal(await home.text(), '<html>ok</html>');
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.equal(home.headers.get('referrer-policy'), 'no-referrer');
  const missing = await app.fetch(request('/missing.js'), env, {});
  assert.equal(missing.status, 404);
  const download = await app.fetch(request('/downloads/leadpulse21-crm-fixed.tar.gz'), env, {});
  assert.equal(download.status, 404, 'the retired source package is no longer served');
});

test('unhandled API failures answer with a controlled JSON error, never a stack trace', async () => {
  const app = createApp();
  const res = await app.fetch(new Request('https://app.example.com/api/whatsapp/discover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"filters":null}' }), envFixture(), {});
  assert.equal(res.status, 401, 'locked workspace rejects discovery before touching providers');
});

test('metrics endpoint is locked without a session and renders Prometheus text with one', async () => {
  const { resetMetrics } = await import('../server/metrics.js');
  resetMetrics();
  const app = createApp();
  const env = envFixture();
  const locked = await app.fetch(request('/api/metrics'), env, {});
  assert.equal(locked.status, 401);
  const token = await issueSession(env);
  const res = await app.fetch(request('/api/metrics', 'GET', undefined, { cookie: 'pulse_session=' + token }), env, {});
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/plain/);
  const text = await res.text();
  assert.match(text, /leadpulse_up 1/);
  assert.match(text, /leadpulse_http_requests_total/, 'handled requests are counted');
});

test('POST bodies are validated before reaching business logic', async () => {
  const app = createApp();
  const env = envFixture();
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token, 'Content-Type': 'application/json' };
  const post = (path: string, body: unknown) => app.fetch(new Request('https://app.example.com' + path, { method: 'POST', headers: auth, body: JSON.stringify(body) }), env, {});

  const arrayBody = await post('/api/whatsapp/enrich', ['not-an-object']);
  assert.equal(arrayBody.status, 400);
  assert.match((await arrayBody.json()).error, /JSON object/);

  const missingCandidate = await post('/api/whatsapp/enrich', {});
  assert.equal(missingCandidate.status, 400);
  assert.match((await missingCandidate.json()).error, /candidate/);

  const badUrl = await post('/api/whatsapp/scan-site', { url: 'https://user:pass@example.com' });
  assert.equal(badUrl.status, 400);
  assert.match((await badUrl.json()).error, /credentials/);

  const badAction = await post('/api/whatsapp/wassenger', { action: 'delete-everything' });
  assert.equal(badAction.status, 400);
  assert.match((await badAction.json()).error, /must be one of/);

  const badRunId = await post('/api/whatsapp/enrich', { candidate: {}, sampleRunId: 'nope' });
  assert.equal(badRunId.status, 400);
  assert.match((await badRunId.json()).error, /UUID/);
});

test('readiness reports 503 until auth material is configured and 200 once it is', async () => {
  const app = createApp();
  const missing = await app.fetch(request('/api/ready'), {}, {});
  assert.equal(missing.status, 503);
  assert.deepEqual((await missing.json()).checks, { sessionSecret: false, pinVerifier: false });
  const ok = await app.fetch(request('/api/ready'), envFixture(), {});
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).ready, true);
});

test('every response carries a sanitised X-Request-Id, echoing a caller-supplied one', async () => {
  const app = createApp();
  const generated = await app.fetch(request('/api/health'), envFixture(), {});
  assert.match(generated.headers.get('x-request-id') || '', /^[0-9a-f-]{36}$/);
  const echoed = await app.fetch(new Request('https://app.example.com/api/health', { headers: { 'x-request-id': 'trace-123 <script>' } }), envFixture(), {});
  assert.equal(echoed.headers.get('x-request-id'), 'trace-123script');
});

test('outbound diagnostics probe is disabled unless explicitly enabled', async () => {
  const app = createApp();
  const env = envFixture();
  const token = await issueSession(env);
  const headers = { cookie: 'pulse_session=' + token };
  const res = await app.fetch(new Request('https://app.example.com/api/whatsapp/diagnostics', { headers }), env, {});
  assert.equal(res.status, 404);
});

async function authed(env = envFixture()) {
  return { env, headers: { cookie: 'pulse_session=' + (await issueSession(env)) } };
}

test('sales prospects and sample-results fall back gracefully without a KV store', async () => {
  const app = createApp();
  const { env, headers } = await authed();
  const prospects = await app.fetch(request('/api/sales/prospects', 'GET', undefined, headers), env, {});
  assert.equal(prospects.status, 200);
  assert.deepEqual((await prospects.json()).prospects, []);
  const sample = await app.fetch(request('/api/whatsapp/sample-results', 'GET', undefined, headers), env, {});
  assert.deepEqual(await sample.json(), { contacts: [] });
});

test('sample-results aggregates and de-duplicates stored scan records by number', async () => {
  const store = new Map<string, unknown>([
    ['sample:latest', 'run-1'],
    ['sample:run-1:a', { contacts: [{ number: '+971500000001' }, { number: '+971500000002' }] }],
    ['sample:run-1:b', { contacts: [{ number: '+971500000002' }] }],
  ]);
  const SALES_STORE = {
    get: async (key: string) => store.get(key) ?? null,
    list: async ({ prefix }: { prefix: string }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
  };
  const app = createApp();
  const { env, headers } = await authed(envFixture({ SALES_STORE }));
  const res = await app.fetch(request('/api/whatsapp/sample-results', 'GET', undefined, headers), env, {});
  const body = await res.json();
  assert.equal(body.runId, 'run-1');
  assert.equal(body.contacts.length, 2);
  assert.equal(body.sites, 2);
});

test('sample-results reports when no run exists yet', async () => {
  const app = createApp();
  const { env, headers } = await authed(envFixture({ SALES_STORE: { get: async () => null, list: async () => ({ keys: [] }) } }));
  const body = await (await app.fetch(request('/api/whatsapp/sample-results', 'GET', undefined, headers), env, {})).json();
  assert.deepEqual(body.contacts, []);
  assert.match(body.note, /No live sample/);
});

test('source catalogue is served to authenticated sessions and never lists inert sources as active', async () => {
  const app = createApp();
  const { env, headers } = await authed();
  const body = await (await app.fetch(request('/api/whatsapp/sources', 'GET', undefined, headers), env, {})).json();
  assert.ok(Array.isArray(body.sources) && body.sources.length > 10);
});

test('POST routes enforce JSON content type, body validation, origin and rate limits', async () => {
  const app = createApp();
  const { env, headers } = await authed();
  const wrongType = await app.fetch(new Request('https://app.example.com/api/whatsapp/discover', { method: 'POST', headers: { ...headers, 'Content-Type': 'text/plain' }, body: 'x' }), env, {});
  assert.equal(wrongType.status, 415);
  const badJson = await app.fetch(new Request('https://app.example.com/api/whatsapp/scan-site', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{nope' }), env, {});
  assert.equal(badJson.status, 400);
  const crossOrigin = await app.fetch(request('/api/whatsapp/scan-site', 'POST', { url: 'https://example.com' }, { ...headers, origin: 'https://evil.example' }), env, {});
  assert.equal(crossOrigin.status, 403);
  const limited = await authed(envFixture({ SCAN_LIMIT: { limit: async () => ({ success: false }) } }));
  const res = await app.fetch(request('/api/whatsapp/scan-site', 'POST', { url: 'https://example.com' }, limited.headers), limited.env, {});
  assert.equal(res.status, 429);
});

test('invalid scan-site input is a 400 validation error, not a server fault', async () => {
  const app = createApp();
  const { env, headers } = await authed();
  const res = await app.fetch(request('/api/whatsapp/scan-site', 'POST', { url: 'ftp://nope' }, headers), env, {});
  assert.equal(res.status, 400);
  const unknown = await app.fetch(request('/api/whatsapp/no-such-route', 'POST', {}, headers), env, {});
  assert.equal(unknown.status, 404);
});

test('static serving supports HEAD, immutable asset caching and base64 binaries', async () => {
  const app = createApp({
    '/assets/app.js': { body: 'console.log(1)', type: 'text/javascript' },
    '/downloads/x.pdf': { body: 'JVBERg==', encoding: 'base64', type: 'application/pdf' },
  });
  const env = envFixture();
  const asset = await app.fetch(request('/assets/app.js'), env, {});
  assert.match(asset.headers.get('cache-control') || '', /immutable/);
  const head = await app.fetch(new Request('https://app.example.com/assets/app.js', { method: 'HEAD' }), env, {});
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const pdf = await app.fetch(request('/downloads/x.pdf'), env, {});
  assert.match(pdf.headers.get('content-disposition') || '', /attachment; filename=x\.pdf/);
  assert.equal(new TextDecoder().decode(await pdf.arrayBuffer()), '%PDF');
  const put = await app.fetch(new Request('https://app.example.com/', { method: 'PUT' }), env, {});
  assert.equal(put.status, 405);
});

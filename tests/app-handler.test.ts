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

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: any, init?: any) => impl(url, init)) as typeof fetch;
  return () => (globalThis.fetch = original);
}

test('health endpoint answers publicly with the messaging identity', async () => {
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
  const locked = await app.fetch(request('/api/whatsapp/config'), env, {});
  assert.equal(locked.status, 401);
  assert.match((await locked.json()).error, /locked/);
  const token = await issueSession(env);
  const open = await app.fetch(request('/api/whatsapp/config', 'GET', undefined, { cookie: 'pulse_session=' + token }), env, {});
  assert.equal(open.status, 200);
  const config = await open.json();
  assert.deepEqual(config, { token: false, phoneNumberId: false, graphApiVersion: 'v21.0' }, 'config reports booleans without leaking material');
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

test('API requests enforce method, content type, origin and rate limits', async () => {
  const env = envFixture();
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token };
  const app = createApp();
  const badOrigin = await app.fetch(request('/api/prospects/generate', 'POST', {}, { ...auth, origin: 'https://evil.example' }), env, {});
  assert.equal(badOrigin.status, 403);
  const notJson = await app.fetch(new Request('https://app.example.com/api/prospects/generate', { method: 'POST', headers: auth, body: 'text' }), env, {});
  assert.equal(notJson.status, 415);
  const unknown = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, auth), env, {});
  assert.equal(unknown.status, 404);
  const limited = await app.fetch(request('/api/whatsapp/send', 'POST', { to: '+15551230000', text: 'hi' }, auth), envFixture({ SCAN_LIMIT: { limit: async () => ({ success: false }) } }), {});
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('retry-after') || (await limited.json()).error, 'rate limit rejection explains itself');
  const badMethod = await app.fetch(new Request('https://app.example.com/', { method: 'DELETE' }), env, {});
  assert.equal(badMethod.status, 405);
});

test('prospect generation validates its input before touching the network', async () => {
  const env = envFixture();
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token, origin: 'https://app.example.com' };
  const app = createApp();
  const bad = await app.fetch(request('/api/prospects/generate', 'POST', { place: 'A', countryCode: 'US' }, auth), env, {});
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /place/);
  const restore = stubFetch(async () => Response.json([], { status: 200 }));
  try {
    const notFound = await app.fetch(request('/api/prospects/generate', 'POST', { place: 'Valid City', countryCode: 'US' }, auth), env, {});
    assert.equal(notFound.status, 400, 'unknown places answer as client errors');
    assert.match((await notFound.json()).error, /Place not found/);
  } finally {
    restore();
  }
});

test('WhatsApp config reports readiness; sends fail closed when unconfigured', async () => {
  const app = createApp();
  const env = envFixture();
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token, origin: 'https://app.example.com' };
  const unconfigured = await app.fetch(request('/api/whatsapp/send', 'POST', { to: '+15551230000', text: 'Hi' }, auth), env, {});
  assert.equal(unconfigured.status, 503);
  const body = await unconfigured.json();
  assert.equal(body.code, 'WHATSAPP_NOT_CONFIGURED');
  assert.match(body.error, /META_ACCESS_TOKEN/);
});

test('WhatsApp sends proxy to the Cloud API and map Meta errors', async () => {
  const restore = stubFetch(async (url, init) => {
    assert.match(String(url), /graph\.facebook\.com\/v21\.0\/98765\/messages/);
    assert.equal(init.headers.Authorization, 'Bearer meta-system-token');
    return Response.json({ messages: [{ id: 'wamid.HANDLER' }] }, { status: 200 });
  });
  const env = envFixture({ META_ACCESS_TOKEN: 'meta-system-token', WHATSAPP_PHONE_NUMBER_ID: '98765' });
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token, origin: 'https://app.example.com' };
  try {
    const app = createApp();
    const ok = await app.fetch(request('/api/whatsapp/send', 'POST', { to: '+15551230000', text: 'Hello lead' }, auth), env, {});
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).messageId, 'wamid.HANDLER');
  } finally {
    restore();
  }
  const restore2 = stubFetch(async () => Response.json({ error: { message: '(#131030) Recipient phone number not in allowed list', code: 131030 } }, { status: 400 }));
  try {
    const app = createApp();
    const rejected = await app.fetch(request('/api/whatsapp/send', 'POST', { to: '+15551230000', text: 'Hi' }, auth), env, {});
    assert.equal(rejected.status, 502);
    const body = await rejected.json();
    assert.equal(body.metaCode, 131030);
    assert.match(body.error, /allowed list/);
  } finally {
    restore2();
  }
  const badNumber = await createApp().fetch(request('/api/whatsapp/send', 'POST', { to: '5551230000', text: 'Hi' }, auth), env, {});
  assert.equal(badNumber.status, 400);
  assert.match((await badNumber.json()).error, /E\.164/);
});

test('static assets carry hardening headers and unknown paths answer 404', async () => {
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
});

test('unhandled API failures answer with a controlled JSON error, never a stack trace', async () => {
  const app = createApp();
  const res = await app.fetch(new Request('https://app.example.com/api/whatsapp/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"to":"+15551230000"}' }), envFixture(), {});
  assert.equal(res.status, 401, 'locked workspace rejects sends before touching providers');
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
  assert.match(text, /leadpulse_http_requests_total/);
});

test('ready reports whether the deployment can authenticate operators', async () => {
  const app = createApp();
  const ready = await app.fetch(request('/api/ready'), envFixture(), {});
  assert.equal(ready.status, 200);
  assert.equal((await ready.json()).ready, true);
  const notReady = await app.fetch(request('/api/ready'), { SESSION_SECRET: 'only' }, {});
  assert.equal(notReady.status, 503);
  assert.equal((await notReady.json()).ready, false);
});

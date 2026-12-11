import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

const PIN = '112233';
const SALT = 'server-http-test-salt';
process.env.SESSION_SECRET = 'server-http-session-secret';
process.env.PIN_VERIFIER = SALT + ':' + pbkdf2Sync(PIN, SALT, 100000, 32, 'sha256').toString('hex');
process.env.LOG_LEVEL = 'silent';

const { createExpressApp } = await import('../server/app.js');

let server: Server;
let base: string;

before(async () => {
  const { app } = await createExpressApp({ mode: 'test' });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => new Promise<void>((resolve) => server.close(() => resolve())));

test('health endpoint is public, rich and carries security headers', async () => {
  const res = await fetch(base + '/api/health');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.match(body.service, /LeadPulse21/);
  assert.equal(typeof body.uptimeSeconds, 'number');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.match(res.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('full PIN unlock flow works over real HTTP and gates the API', async () => {
  const locked = await fetch(base + '/api/whatsapp/sources');
  assert.equal(locked.status, 401);

  const metricsLocked = await fetch(base + '/api/metrics');
  assert.equal(metricsLocked.status, 401);

  const wrong = await fetch(base + '/api/auth/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '000000' }) });
  assert.equal(wrong.status, 401);

  const ok = await fetch(base + '/api/auth/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) });
  assert.equal(ok.status, 200);
  const cookie = (ok.headers.get('set-cookie') || '').split(';')[0];
  assert.match(cookie, /^pulse_session=/);

  const sources = await fetch(base + '/api/whatsapp/sources', { headers: { cookie } });
  assert.equal(sources.status, 200);
  assert.ok(Array.isArray((await sources.json()).sources));

  const metrics = await fetch(base + '/api/metrics', { headers: { cookie } });
  assert.equal(metrics.status, 200);
  assert.match(metrics.headers.get('content-type') || '', /text\/plain/);
  const text = await metrics.text();
  assert.match(text, /leadpulse_http_requests_total/);
  assert.match(text, /leadpulse_auth_attempts_total\{result="ok"\} 1/);
  assert.match(text, /leadpulse_auth_attempts_total\{result="rejected"\} 1/);

  const unknown = await fetch(base + '/api/definitely-not-a-route', { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(unknown.status, 404);
  assert.match((await unknown.json()).error, /not found/i);
  const unknownGet = await fetch(base + '/api/definitely-not-a-route', { headers: { cookie } });
  assert.equal(unknownGet.status, 415, 'unknown GET API paths are rejected as non-POST');
});

test('cross-origin POST is rejected and non-JSON POST gets 415', async () => {
  const ok = await fetch(base + '/api/auth/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) });
  const cookie = (ok.headers.get('set-cookie') || '').split(';')[0];
  const cross = await fetch(base + '/api/whatsapp/unknown', { method: 'POST', headers: { cookie, 'Content-Type': 'application/json', origin: 'https://evil.example' }, body: '{}' });
  assert.equal(cross.status, 403);
  const notJson = await fetch(base + '/api/whatsapp/unknown', { method: 'POST', headers: { cookie, 'Content-Type': 'text/plain' }, body: 'x' });
  assert.equal(notJson.status, 415);
});

test('unmatched non-API paths answer JSON 404 instead of HTML', async () => {
  const res = await fetch(base + '/no-such-page');
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /Not found/);
});

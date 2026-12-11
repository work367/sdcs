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
  const locked = await fetch(base + '/api/whatsapp/config');
  assert.equal(locked.status, 401);

  const metricsLocked = await fetch(base + '/api/metrics');
  assert.equal(metricsLocked.status, 401);

  const wrong = await fetch(base + '/api/auth/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '000000' }) });
  assert.equal(wrong.status, 401);

  const ok = await fetch(base + '/api/auth/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: PIN }) });
  assert.equal(ok.status, 200);
  const cookie = (ok.headers.get('set-cookie') || '').split(';')[0];
  assert.match(cookie, /^pulse_session=/);

  const config = await fetch(base + '/api/whatsapp/config', { headers: { cookie } });
  assert.equal(config.status, 200);
  const configBody = await config.json();
  assert.equal(typeof configBody.token, 'boolean');
  assert.equal(typeof configBody.phoneNumberId, 'boolean');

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
});

test('locked generation and send routes explain themselves to a fresh client', async () => {
  const generate = await fetch(base + '/api/prospects/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(generate.status, 401);
  const send = await fetch(base + '/api/whatsapp/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(send.status, 401);
  assert.match((await generate.json()).error, /locked/i);
});

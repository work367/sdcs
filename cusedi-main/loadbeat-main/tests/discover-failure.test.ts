import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { createApp } from '../server/appHandler.js';
import { issueSession } from '../server/pinGate.js';

const PIN = '654321';
const SALT = 'discover-failure-salt';

function envFixture() {
  return {
    SESSION_SECRET: 'discover-failure-secret',
    PIN_VERIFIER: SALT + ':' + pbkdf2Sync(PIN, SALT, 100000, 32, 'sha256').toString('hex'),
    LOGIN_LIMIT: { limit: async () => ({ success: true }) },
    SCAN_LIMIT: { limit: async () => ({ success: true }) },
  };
}

test('discovery reports a controlled 503 when every source fails, without leaking internals', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('socket hangup');
  }) as typeof fetch;
  try {
    const app = createApp();
    const env = envFixture();
    const token = await issueSession(env);
    const res = await app.fetch(
      new Request('https://app.example.com/api/whatsapp/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: 'pulse_session=' + token },
        body: JSON.stringify({ filters: { country: 'United Arab Emirates', city: 'Dubai', businessNature: 'restaurant' } }),
      }),
      env,
      { waitUntil: () => {} }
    );
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.code, 'DISCOVERY_UNAVAILABLE');
    assert.ok(body.logs.every((l: any) => l.level === 'error'));
    assert.equal(body.error, 'The selected listing services could not be reached. Scan known business websites below, or retry discovery in 3 minutes.');
    assert.ok(!('stack' in body), 'no stack traces in API responses');
  } finally {
    globalThis.fetch = original;
  }
});

test('discovery rejects incomplete filters with a 400 before touching sources', async () => {
  const app = createApp();
  const env = envFixture();
  const token = await issueSession(env);
  const res = await app.fetch(
    new Request('https://app.example.com/api/whatsapp/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: 'pulse_session=' + token },
      body: JSON.stringify({ filters: { country: 'UAE' } }),
    }),
    env,
    { waitUntil: () => {} }
  );
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /required/);
});

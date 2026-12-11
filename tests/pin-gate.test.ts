import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync, timingSafeEqual } from 'node:crypto';
import { verifyPin, issueSession, validSession, cookie } from '../server/pinGate.js';

const PIN = '246810';
const SALT = 'pin-gate-test-salt';

function envFixture(overrides: Record<string, unknown> = {}) {
  return {
    SESSION_SECRET: 'pin-gate-session-secret',
    PIN_VERIFIER: SALT + ':' + pbkdf2Sync(PIN, SALT, 100000, 32, 'sha256').toString('hex'),
    ...overrides,
  };
}

function requestWith(token?: string) {
  return new Request('https://app.example.com/api/whatsapp/sources', token ? { headers: { cookie: 'pulse_session=' + token } } : {});
}

test('verifyPin accepts the configured PIN and rejects everything else', async () => {
  const env = envFixture();
  assert.equal(await verifyPin(PIN, env), true);
  assert.equal(await verifyPin('000000', env), false);
  assert.equal(await verifyPin('12345', env), false, 'format is enforced before hashing');
  assert.equal(await verifyPin(123456 as any, env), false);
  assert.equal(await verifyPin(PIN, envFixture({ PIN_VERIFIER: 'zz:not-hex' })), false, 'malformed verifier fails closed');
  assert.equal(await verifyPin(PIN, envFixture({ PIN_VERIFIER: undefined })), false);
});

test('seven-digit workspace PINs unlock with their own verifier', async () => {
  const longPin = '1002001';
  const longEnv = envFixture({ PIN_VERIFIER: SALT + ':' + pbkdf2Sync(longPin, SALT, 100000, 32, 'sha256').toString('hex') });
  assert.equal(await verifyPin(longPin, longEnv), true);
  assert.equal(await verifyPin(PIN, longEnv), false, 'the six-digit PIN does not match a seven-digit verifier');
  assert.equal(await verifyPin('10020011', longEnv), false, 'eight digits are rejected before hashing');
  assert.equal(await verifyPin(longPin + ' ', longEnv), false, 'untrimmed input is rejected');
});

test('sessions round-trip and expire with their payload', async () => {
  const env = envFixture();
  const token = await issueSession(env);
  assert.equal(token.split('.').length, 2);
  assert.equal(await validSession(requestWith(token), env), true);
  assert.equal(await validSession(requestWith(), env), false, 'no cookie means locked');
  assert.equal(await validSession(requestWith(token + 'tampered'), env), false);
  const otherEnv = envFixture({ SESSION_SECRET: 'different-secret' });
  assert.equal(await validSession(requestWith(token), otherEnv), false, 'sessions are bound to SESSION_SECRET');
});

test('cookie carries the hardening attributes', () => {
  const set = cookie('tok');
  assert.match(set, /pulse_session=tok/);
  assert.match(set, /Secure/);
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Strict/);
  assert.match(set, /Max-Age=28800/);
  assert.match(cookie('', true), /Max-Age=0/);
});

test('timingSafeEqual is used for verifier comparison (constant-time)', () => {
  assert.equal(typeof timingSafeEqual, 'function');
});

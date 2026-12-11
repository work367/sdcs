import test from 'node:test';
import assert from 'node:assert/strict';
import { USER_AGENT, PUBLIC_SITE_URL } from '../server/config.js';
import { APP_VERSION } from '../server/version.js';

test('upstream User-Agent identifies the app, its version and a contact URL', () => {
  assert.ok(USER_AGENT.startsWith('LoadBeat/' + APP_VERSION));
  assert.ok(USER_AGENT.includes(PUBLIC_SITE_URL));
  assert.match(PUBLIC_SITE_URL, /^https?:\/\//);
});

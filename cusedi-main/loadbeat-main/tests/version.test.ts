import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../server/version.js';

test('server version matches package.json so /api/health and releases agree', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(APP_VERSION, pkg.version, 'bump server/version.ts and package.json together');
});

test('version follows semantic versioning', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
});

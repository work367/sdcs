import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SOURCES } from '../server/compliance.js';

const REQUIRED_TEXT_FIELDS = ['name', 'category', 'accessMethod', 'license', 'robotsPolicy', 'termsUrl'] as const;

test('source catalogue keeps identifiers unique and priorities ordered', () => {
  const ids = INITIAL_SOURCES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate source ids');
  const priorities = INITIAL_SOURCES.map((s) => s.priority);
  for (const p of priorities) assert.ok(p >= 1 && p <= 100, 'priority out of range: ' + p);
});

test('every source documents access method, license, robots policy and an HTTPS terms link', () => {
  for (const source of INITIAL_SOURCES) {
    for (const field of REQUIRED_TEXT_FIELDS) assert.ok(String(source[field]).length > 3, source.id + ' missing ' + field);
    assert.match(source.termsUrl, /^https:\/\//, source.id + ' terms must be HTTPS');
    assert.ok(Array.isArray(source.purpose) && source.purpose.length > 0, source.id + ' needs a purpose');
    assert.ok(source.countryCoverage === 'GLOBAL' || (Array.isArray(source.countryCoverage) && source.countryCoverage.length > 0), source.id + ' coverage');
    assert.ok(source.successRate >= 0 && source.successRate <= 100, source.id + ' successRate out of range');
  }
});

test('default discovery sources never require a customer API key', () => {
  for (const source of INITIAL_SOURCES.filter((s) => s.status === 'ACTIVE')) {
    assert.equal(source.requiresApiKey, false, source.id + ' is ACTIVE but requires a key');
    assert.equal(source.hasApiKey, true, source.id + ' is ACTIVE without a bundled adapter');
  }
});

test('optional commercial enrichments ship unconfigured and never claim traffic', () => {
  for (const source of INITIAL_SOURCES.filter((s) => s.requiresApiKey)) {
    assert.equal(source.hasApiKey, false, source.id + ' must not bundle a commercial key');
    assert.equal(source.foundCount, 0, source.id + ' claims discovered records without being configured');
    assert.equal(source.requestCount, 0, source.id + ' claims request traffic without being configured');
    assert.equal(source.status, 'NOT_CONFIGURED', source.id + ' status must stay NOT_CONFIGURED');
  }
});

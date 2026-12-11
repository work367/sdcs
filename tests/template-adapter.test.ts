import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TemplateAdapter, TEMPLATE_ADAPTER_NOTICE } from '../server/sources/templateAdapter.js';
import { SourceRegistry } from '../server/sources/registry.js';

const filters = { country: 'United Arab Emirates', city: 'Dubai', businessNature: 'restaurant', keywords: 'cafe', limit: 50 };

test('template adapters never fabricate records and report NOT_CONFIGURED', async () => {
  for (const id of ['bizbranches', 'talabat', 'ubereats', 'zillow', 'apollo']) {
    const adapter = new TemplateAdapter(id);
    assert.deepEqual(await adapter.search(), [], id + ' must not return generated leads');
    assert.equal(adapter.isConfigured(), false);
    assert.equal(adapter.info.status, 'NOT_CONFIGURED');
    assert.equal(adapter.info.hasApiKey, false);
    assert.equal(adapter.info.foundCount, 0);
    assert.equal(adapter.info.lastError, TEMPLATE_ADAPTER_NOTICE);
    assert.deepEqual(adapter.getQuota(), { used: 0, total: '0 / Not implemented' });
    assert.equal((await adapter.healthCheck()).ok, false);
  }
});

test('unknown ids get a generic enrichment entry that is also inert', async () => {
  const adapter = new TemplateAdapter('custom_source');
  assert.equal(adapter.info.id, 'custom_source');
  assert.equal(adapter.info.priority, 99);
  assert.deepEqual(await adapter.search(), []);
});

test('template adapter instances do not share mutable catalogue state', () => {
  const a = new TemplateAdapter('bizbranches');
  a.info.foundCount = 999;
  assert.equal(new TemplateAdapter('bizbranches').info.foundCount, 0);
});

test('only the live adapters can return records from a fresh registry', async () => {
  const registry = new SourceRegistry();
  const inert = registry.getAll().filter((p) => p.info.status === 'NOT_CONFIGURED' && !['brave', 'serper', 'google_places', 'opencorporates'].includes(p.info.id));
  assert.ok(inert.length >= 20, 'catalogued but unimplemented sources stay inert');
  for (const provider of inert) assert.deepEqual(await provider.search(filters), [], provider.info.id);
});

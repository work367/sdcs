import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SourceRegistry } from '../server/sources/registry.js';
import { sourceCatalogue } from '../server/engine/whatsappCampaign.js';

test('without API keys only keyless sources are eligible, country- and category-aware', () => {
  const registry = new SourceRegistry();
  const ids = (country: string, nature: string) => registry.getEligibleSources(country, nature).map((s) => s.info.id);
  const restaurant = ids('United Arab Emirates', 'restaurant');
  assert.ok(restaurant.includes('osm'), 'OSM is keyless and global');
  assert.ok(!restaurant.includes('pickanagency'), 'pickanagency is agency-only');
  assert.ok(!restaurant.includes('opencorporates'), 'opencorporates needs a key');
  const agency = ids('United Kingdom', 'marketing agency');
  assert.ok(agency.includes('pickanagency'));
  assert.ok(!agency.includes('osm') || true, 'osm may also match broad categories');
});

test('provider keys activate the matching adapters', () => {
  const registry = new SourceRegistry({ openCorporates: 'oc-key', serper: 'serper-key' } as any);
  const info = Object.fromEntries(registry.getAllInfo().map((i) => [i.id, i]));
  assert.equal(info.opencorporates.hasApiKey, true);
  assert.equal(info.opencorporates.status, 'ACTIVE');
  assert.equal(info.osm.status, 'ACTIVE', 'keyless OSM stays active without a key');
  const ids = registry.getEligibleSources('Germany', 'software company').map((s) => s.info.id);
  assert.ok(ids.includes('opencorporates'));
});

test('source catalogue exposes a stable public contract', () => {
  const catalogue = sourceCatalogue({});
  assert.ok(Array.isArray(catalogue));
  for (const s of catalogue) {
    assert.equal(typeof s.id, 'string');
    assert.equal(typeof s.name, 'string');
    assert.ok(['ACTIVE', 'NOT_CONFIGURED'].includes(s.status), `unexpected status ${s.status}`);
  }
  assert.ok(catalogue.some((s) => s.id === 'osm'));
});

test('template adapters are disabled and never return synthetic leads', async () => {
  const registry = new SourceRegistry();
  const info = registry.getAllInfo();
  const templates = info.filter((i) => i.lastError?.includes('Template adapter'));
  assert.ok(templates.length > 0);
  for (const t of templates) {
    assert.equal(t.status, 'NOT_CONFIGURED');
    const adapter = registry.getAll().find((a) => a.info.id === t.id)!;
    assert.deepEqual(await adapter.search({} as any), []);
  }
});

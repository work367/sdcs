import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SourceRegistry } from '../server/sources/registry.js';

// getEligibleSources is the routing layer that decides which discovery
// sources run for a given country + business type. It was previously
// untested despite being core dispatch logic.
test('getEligibleSources only returns sources that are ACTIVE and configured', () => {
  const registry = new SourceRegistry();
  const eligible = registry.getEligibleSources('Pakistan', 'restaurant');
  for (const adapter of eligible) {
    assert.equal(adapter.info.status, 'ACTIVE');
    assert.equal(adapter.isConfigured(), true);
  }
});

test('getEligibleSources excludes template/legacy adapters that have no live implementation', () => {
  const registry = new SourceRegistry();
  const eligible = registry.getEligibleSources('Pakistan', 'restaurant');
  const ids = eligible.map((a) => a.info.id);
  // These are the hard-coded exclusions baked into the constructor: anything
  // not in this allowlist is marked NOT_CONFIGURED and must never route.
  const allowed = ['osm', 'opencorporates', 'brave', 'serper', 'google_places', 'pickanagency'];
  for (const id of ids) assert.ok(allowed.includes(id), `unexpected source routed: ${id}`);
});

test('getEligibleSources only includes pickanagency for agency/marketing business types', () => {
  const registry = new SourceRegistry();
  const withoutAgency = registry.getEligibleSources('Pakistan', 'restaurant');
  assert.equal(
    withoutAgency.some((a) => a.info.id === 'pickanagency'),
    false
  );
});

test('getEligibleSources is case-insensitive and trims the country string', () => {
  const registry = new SourceRegistry();
  const a = registry.getEligibleSources('pakistan', 'restaurant');
  const b = registry.getEligibleSources('  PAKISTAN  ', 'restaurant');
  assert.deepEqual(
    a.map((x) => x.info.id),
    b.map((x) => x.info.id)
  );
});

// bulkConfigure accepts loosely-shaped import rows (CSV/JSON uploads with
// inconsistent casing and key names) and must never throw on malformed input.
test('bulkConfigure accepts differently-cased keys for the same field', () => {
  const registry = new SourceRegistry();
  const result = registry.bulkConfigure([{ id: 'osm', Priority: 5, Status: 'active' }]);
  assert.equal(result.updatedCount, 1);
  assert.equal(result.errors.length, 0);
  assert.equal(registry.get('osm')!.info.priority, 5);
  assert.equal(registry.get('osm')!.info.status, 'ACTIVE');
});

test('bulkConfigure reports a row error instead of throwing on malformed entries', () => {
  const registry = new SourceRegistry();
  const result = registry.bulkConfigure([null as any, { foo: 'bar' }, 42 as any]);
  assert.equal(result.updatedCount, 0);
  assert.equal(result.errors.length, 3);
});

test('bulkConfigure registers a new dynamic provider when the id is unknown', () => {
  const registry = new SourceRegistry();
  assert.equal(registry.get('brand_new_source'), undefined);
  const result = registry.bulkConfigure([{ id: 'brand_new_source', name: 'Brand New Source', priority: 10 }]);
  assert.equal(result.updatedCount, 1);
  const created = registry.get('brand_new_source');
  assert.ok(created);
  assert.equal(created!.info.name, 'Brand New Source');
  assert.equal(created!.info.priority, 10);
});

test('bulkConfigure clamps invalid priority values instead of applying them', () => {
  const registry = new SourceRegistry();
  const before = registry.get('osm')!.info.priority;
  registry.bulkConfigure([{ id: 'osm', priority: 'not-a-number' }]);
  assert.equal(registry.get('osm')!.info.priority, before);
  registry.bulkConfigure([{ id: 'osm', priority: -5 }]);
  assert.equal(registry.get('osm')!.info.priority, before);
});

test('toggleSource refuses to enable sources outside the live allowlist', () => {
  const registry = new SourceRegistry();
  const disallowed = registry.toggleSource('bizbranches', true);
  assert.ok(disallowed);
  assert.notEqual(disallowed!.status, 'ACTIVE');
});

test('toggleSource can enable and disable an allowlisted source', () => {
  const registry = new SourceRegistry();
  const disabled = registry.toggleSource('osm', false);
  assert.equal(disabled!.status, 'DISABLED');
  const enabled = registry.toggleSource('osm', true);
  assert.equal(enabled!.status, 'ACTIVE');
});

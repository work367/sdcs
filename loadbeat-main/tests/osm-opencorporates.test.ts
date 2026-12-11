import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpenStreetMapProvider } from '../server/sources/osm.js';
import { OpenCorporatesProvider } from '../server/sources/opencorporates.js';

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    calls.push(String(url));
    return impl(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

const filters = { country: 'United Arab Emirates', city: 'Dubai', area: '', businessNature: 'cafe', keywords: '', limit: 10, batchIndex: 0 };

function osmStub(impl?: (url: string) => Promise<Response>) {
  return stubFetch(async (url) => {
    const u = String(url);
    if (u.includes('nominatim')) return new Response(JSON.stringify([{ boundingbox: ['25.0', '25.3', '55.1', '55.5'] }]), { status: 200 });
    if (u.includes('overpass')) {
      if (impl) return impl(u);
      return new Response(
        JSON.stringify({
          elements: [
            { type: 'node', id: 1, lat: 25.1, lon: 55.2, tags: { name: 'Cafe One', amenity: 'cafe', 'contact:whatsapp': '+971500000000', 'contact:website': 'https://cafe-one.ae' } },
            { type: 'node', id: 2, lat: 25.2, lon: 55.3, tags: { name: 'NoName', amenity: 'cafe' } },
            { type: 'node', id: 3, lat: 25.15, lon: 55.25, tags: { amenity: 'cafe' } },
          ],
        }),
        { status: 200 }
      );
    }
    throw new Error('unexpected ' + u);
  });
}

test('OSM geocodes, queries Overpass and maps tagged businesses', async () => {
  const stub = osmStub();
  try {
    const osm = new OpenStreetMapProvider();
    const results = await osm.search(filters);
    assert.equal(results.length, 2, 'unnamed elements are skipped');
    const cafe = results.find((r) => r.businessName === 'Cafe One')!;
    assert.equal(cafe.whatsAppHint, '+971500000000');
    assert.equal(cafe.website, 'https://cafe-one.ae');
    assert.match(cafe.sourceUrl ?? '', /openstreetmap\.org\/node\/1/);
    assert.ok(results[0].whatsAppHint, 'WhatsApp-tagged results sort first');
    assert.ok(osm.info.requestCount >= 1);
  } finally {
    stub.restore();
  }
});

test('OSM rejects unknown locations and cools down after upstream 429s', async () => {
  const geoFail = stubFetch(async (url) => {
    if (String(url).includes('nominatim')) return new Response('[]', { status: 200 });
    throw new Error('unexpected');
  });
  try {
    const osm = new OpenStreetMapProvider();
    await assert.rejects(() => osm.search(filters), /Location not found/);
  } finally {
    geoFail.restore();
  }

  const rated = osmStub(async () => new Response('slow down', { status: 429 }));
  try {
    const osm = new OpenStreetMapProvider();
    await assert.rejects(() => osm.search(filters), /Overpass HTTP 429|did not respond/);
    await assert.rejects(() => osm.search(filters), /cooling down/, 'endpoint is cooling down after the 429');
  } finally {
    rated.restore();
  }
});

test('OpenCorporates is inert without a key and maps company records with one', async () => {
  const p = new OpenCorporatesProvider();
  assert.equal(p.isConfigured(), false);
  assert.deepEqual(await p.search(filters as any), []);

  const stub = stubFetch(async (url) => {
    assert.match(String(url), /api\.opencorporates\.com\/v0\.4\/companies\/search\?/);
    assert.match(String(url), /api_token=oc-key/);
    return new Response(
      JSON.stringify({ results: { companies: [{ company: { name: 'Acme LLC', company_number: '123', registered_address_in_full: 'Dubai', company_uri: 'https://opencorporates.com/companies/123' } }] } }),
      { status: 200 }
    );
  });
  try {
    const withKey = new OpenCorporatesProvider();
    withKey.apiKey = 'oc-key';
    assert.equal(withKey.isConfigured(), true);
    const results = await withKey.search(filters as any);
    assert.equal(results.length, 1);
    assert.equal(results[0].businessName, 'Acme LLC');
  } finally {
    stub.restore();
  }
});

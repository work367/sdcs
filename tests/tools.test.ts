// Offline tests for the worldwide prospect generator (Overpass port). All
// network calls are stubbed so the suite stays fully offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bboxFromCenter,
  buildOverpassQuery,
  categoryValues,
  detectCategory,
  formatAddress,
  formatEmail,
  formatPhone,
  generateProspects,
  parseOverpassElements,
  parseProspectRequest,
} from '../server/tools/prospectGenerator.js';
import { ValidationError } from '../server/validate.js';

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  const calls: { url: string; init?: any }[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    calls.push({ url: String(url), init });
    return impl(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

test('prospect requests are validated and defaulted', () => {
  const request = parseProspectRequest({ place: 'Austin, Texas', countryCode: 'us', sample: '', startRadiusKm: '', maxRadiusKm: '' });
  assert.equal(request.countryCode, 'US');
  assert.equal(request.sample, 100, 'sample defaults to 100');
  assert.equal(request.startRadiusKm, 5, 'start radius defaults to 5 km');
  assert.equal(request.maxRadiusKm, 100, 'max radius defaults to 100 km');
  assert.deepEqual(request.categories, []);
  assert.equal(request.includeWithWebsite, false, 'website-less businesses are targeted by default');
  assert.throws(() => parseProspectRequest({ place: 'A', countryCode: 'US' }), ValidationError, 'place must be long enough');
  assert.throws(() => parseProspectRequest({ place: 'Austin', countryCode: 'USA' }), ValidationError, 'country code must be alpha-2');
  assert.throws(() => parseProspectRequest({ place: 'Austin', countryCode: 'US', sample: 501 }), ValidationError, 'sample is capped at 500');
  assert.throws(() => parseProspectRequest({ place: 'Austin', countryCode: 'US', startRadiusKm: 20, maxRadiusKm: 10 }), ValidationError, 'max radius must exceed start radius');
});

test('category keywords map onto Overpass values and the bbox maths is symmetric', () => {
  assert.deepEqual([...(categoryValues(['bakery', 'mechanic']) ?? [])].sort(), ['bakery', 'car_repair']);
  assert.deepEqual([...parseProspectRequest({ place: 'Austin', countryCode: 'US', categories: 'Bakery, MECHANIC' }).categories], ['bakery', 'mechanic'], 'request parsing lower-cases categories');
  assert.equal(categoryValues([]), null, 'no categories means no filter');
  const [south, west, north, east] = bboxFromCenter(30.2672, -97.7431, 5000);
  assert.ok(south < 30.2672 && north > 30.2672 && west < -97.7431 && east > -97.7431);
});

test('the Overpass query excludes websites and spans every category key', () => {
  const query = buildOverpassQuery([1, 2, 3, 4], true, categoryValues(['bakery']));
  assert.match(query, /^\[out:json\]\[timeout:60\];\(/);
  assert.match(query, /node\['shop'='bakery'\]\[!'website'\]/);
  assert.match(query, /way\['amenity'='bakery'\]\[!'website'\]\[!'contact:website'\]/);
  assert.match(query, /\(1,2,3,4\);/);
  assert.match(query, /out center;$/);
  const open = buildOverpassQuery([1, 2, 3, 4], false, null);
  assert.match(open, /node\['shop'\]\(1,2,3,4\);/);
  assert.doesNotMatch(open, /!'website'/);
});

test('phones normalise to E.164, emails to lower case, categories and addresses render', () => {
  const phone = formatPhone('+1 (512) 555-0100; +1 512 555 0101', 'US');
  assert.deepEqual([...phone.set].sort(), ['+15125550100', '+15125550101']);
  assert.equal(phone.joined, '+15125550100\n+15125550101');
  assert.equal(formatPhone('not-a-phone', 'US').joined, null);
  assert.equal(formatEmail('  Sales@Example.COM '), 'sales@example.com');
  assert.equal(formatEmail('no-at-sign'), null);
  assert.equal(detectCategory({ shop: 'bakery' }), 'Bakery');
  assert.equal(detectCategory({ healthcare: 'midwife' }), 'Midwife');
  assert.equal(detectCategory({ shop: 'totally_unknown_value' }), 'Totally Unknown Value');
  assert.equal(formatAddress({ 'addr:housenumber': '12', 'addr:street': 'Main St', 'addr:city': 'Austin' }), '12, Main St, Austin');
  assert.equal(formatAddress({}), null);
});

test('elements parse into leads with dedup and filter enforcement', () => {
  const request = parseProspectRequest({ place: 'Austin', countryCode: 'US', sample: 10 });
  const elements = [
    { type: 'node', id: 1, tags: { name: 'Bakery One', shop: 'bakery', phone: '+1 512 555 0100', 'addr:street': 'Main St' } },
    { type: 'node', id: 2, tags: { name: 'Dup Bakery', shop: 'bakery', phone: '+1 (512) 555-0100' } },
    { type: 'way', id: 3, tags: { shop: 'bakery', website: 'https://has-website.example' } },
    { type: 'node', id: 4, tags: { shop: 'bakery', 'contact:email': 'info@b4.example' } },
    { type: 'node', id: 5, tags: { name: 'Bakery Four', shop: 'bakery', phone: '+1 512 555 0102', 'addr:street': 'South St' } },
  ];
  const leads = parseOverpassElements(elements, request, new Set(), new Set());
  assert.equal(leads.length, 2, 'duplicate phone and website-owner without phone are dropped');
  assert.equal(leads[0].name, 'Bakery One');
  assert.match(leads[0].sourceUrl, /openstreetmap\.org\/node\/1/);
  assert.equal(leads[0].websiteMissing, true);
  const seen = new Set(['osm:node/1']);
  const again = parseOverpassElements([elements[0]], request, seen, new Set());
  assert.equal(again.length, 0, 'already seen ids never come back');
});

test('generation geocodes, expands the radius over mirrors and reports stats', async () => {
  const overpass = JSON.stringify({
    elements: [{ type: 'node', id: 11, tags: { name: 'Cafe Center', amenity: 'cafe', phone: '+34 910 000 001', 'addr:street': 'Gran Via' } }],
  });
  const stub = stubFetch(async (url, init) => {
    const target = String(url);
    if (target.includes('nominatim.openstreetmap.org')) {
      assert.ok(init.headers['User-Agent'], 'Nominatim requires an identifying User-Agent');
      return Response.json([{ lat: '40.4168', lon: '-3.7038', display_name: 'Madrid, Spain' }], { status: 200 });
    }
    assert.equal(init.method, 'POST');
    assert.match(target, /overpass/);
    return new Response(overpass, { status: 200 });
  });
  try {
    const result = await generateProspects(parseProspectRequest({ place: 'Madrid, Spain', countryCode: 'ES', sample: 1, startRadiusKm: 5, maxRadiusKm: 5, categories: ['cafe'] }), fetch);
    assert.equal(result.leads.length, 1);
    assert.equal(result.leads[0].name, 'Cafe Center');
    assert.equal(result.stats.returned, 1);
    assert.equal(result.stats.withPhone, 1);
    assert.equal(result.stats.radiusKm, 5);
    assert.ok(result.logs.some((entry) => entry.level === 'info' && /Geocoded/.test(entry.message)));
    assert.ok(
      result.logs.every((entry) => entry.level !== 'error'),
      'a healthy run has no error log'
    );
  } finally {
    stub.restore();
  }
});

test('unknown places and exhausted mirrors surface honest errors, never fabricated leads', async () => {
  const emptyGeo = stubFetch(async () => Response.json([], { status: 200 }));
  try {
    await assert.rejects(generateProspects(parseProspectRequest({ place: 'Nowhereville, XZ', countryCode: 'US' }), fetch), /Place not found/);
  } finally {
    emptyGeo.restore();
  }
  const broken = stubFetch(async (url) => {
    if (String(url).includes('nominatim')) return Response.json([{ lat: '1', lon: '1' }], { status: 200 });
    return new Response('gateway busy', { status: 200, headers: { 'Content-Type': 'text/html' } });
  });
  try {
    const result = await generateProspects(parseProspectRequest({ place: 'Somewhere', countryCode: 'US', sample: 5, startRadiusKm: 5, maxRadiusKm: 5 }), fetch);
    assert.equal(result.leads.length, 0, 'no fabricated records');
    assert.ok(result.logs.filter((entry) => entry.level === 'error').length >= 1, 'each failing mirror is reported');
  } finally {
    broken.restore();
  }
});

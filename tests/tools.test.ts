// Offline tests for the integrated research tools: country info, weather and
// the worldwide prospect generator (Overpass port). All network calls are
// stubbed so the suite stays fully offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listCountries, normalizeRegion, resetCountriesCache, toCountrySummary } from '../server/tools/countries.js';
import { coordinates, currentWeather } from '../server/tools/weather.js';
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

const countryPayload = [
  {
    name: { common: 'France', official: 'French Republic' },
    cca2: 'FR',
    cca3: 'FRA',
    capital: ['Paris'],
    region: 'Europe',
    subregion: 'Western Europe',
    area: 551695,
    latlng: [46.6, 2.4],
    languages: { fra: 'French' },
    currencies: { EUR: { name: 'Euro', symbol: '€' } },
    idd: { root: '+3', suffixes: ['3'] },
  },
  {
    name: { common: 'Japan', official: 'Japan' },
    cca2: 'JP',
    cca3: 'JPN',
    capital: ['Tokyo'],
    region: 'Asia',
    subregion: 'Eastern Asia',
    area: 377930,
    latlng: [36, 138],
    languages: { jpn: 'Japanese' },
    currencies: { JPY: { name: 'Japanese yen', symbol: '¥' } },
    idd: { root: '+8', suffixes: ['1'] },
  },
];

const populationPayload = [
  null,
  [
    { countryiso3code: 'FRA', value: 67000000, date: '2023' },
    { countryiso3code: 'JPN', value: 125000000, date: '2023' },
  ],
];

test('country catalogue merges the open dataset with World Bank population and caches', async () => {
  const stub = stubFetch(async (url) => {
    const target = String(url);
    assert.match(target, /cdn\.jsdelivr\.net\/gh\/mledoze\/countries@master\/dist\/countries\.json|api\.worldbank\.org/);
    return new Response(JSON.stringify(target.includes('worldbank') ? populationPayload : countryPayload), { status: 200 });
  });
  try {
    const countries = await listCountries('', fetch);
    assert.equal(countries.length, 2);
    assert.equal(countries[0].name, 'France', 'sorted alphabetically');
    const france = countries[0];
    assert.deepEqual([france.code, france.capital, france.population, france.languages, france.callingCode], ['FR', ['Paris'], 67000000, ['French'], '+33']);
    assert.equal(france.currencies[0].symbol, '€');
    assert.equal(france.areaKm2, 551695);
    assert.equal(france.flagSvg, 'https://flagcdn.com/fr.svg');
    assert.equal(france.mapUrl, 'https://www.google.com/maps/place/France');
    const asia = await listCountries('asia', fetch);
    assert.equal(asia.length, 1);
    assert.equal(asia[0].name, 'Japan');
    assert.equal(stub.calls.length, 2, 'both datasets fetched once and served from cache afterwards');
  } finally {
    stub.restore();
  }
});

test('country catalogue still serves base data when the population API fails', async () => {
  resetCountriesCache();
  const stub = stubFetch(async (url) => (String(url).includes('worldbank') ? new Response('upstream down', { status: 503 }) : new Response(JSON.stringify(countryPayload), { status: 200 })));
  try {
    const countries = await listCountries('europe', fetch);
    assert.equal(countries.length, 1);
    assert.equal(countries[0].population, null, 'population gracefully absent when the World Bank API is down');
  } finally {
    stub.restore();
  }
});

test('normalizeRegion whitelists the supported world regions', () => {
  assert.equal(normalizeRegion('EUROPE'), 'europe');
  assert.equal(normalizeRegion(''), '');
  assert.equal(normalizeRegion(null), '');
  assert.throws(() => normalizeRegion('middle-earth'), ValidationError);
});

test('toCountrySummary tolerates missing optional fields', () => {
  const summary = toCountrySummary({ name: { common: 'Nowhere' }, cca2: 'NW', latlng: [] });
  assert.equal(summary.capital.length, 0);
  assert.equal(summary.areaKm2, null);
  assert.equal(summary.lat, 0);
  assert.equal(summary.population, null, 'population is null unless merged from the World Bank data');
  assert.equal(summary.flagSvg, 'https://flagcdn.com/nw.svg', 'flags are derived from the ISO code');
  assert.equal(summary.callingCode, '');
});

test('weather coordinates validate ranges and round for caching', () => {
  assert.deepEqual(coordinates('48.8566', '2.3522'), { lat: 48.86, lon: 2.35 });
  assert.throws(() => coordinates('95', '0'), ValidationError);
  assert.throws(() => coordinates('0', '200'), ValidationError);
  assert.throws(() => coordinates('abc', '0'), ValidationError);
});

test('weather proxy calls OpenWeatherMap with the server-side key and maps the payload', async () => {
  const stub = stubFetch(async (url) => {
    assert.match(String(url), /^https:\/\/api\.openweathermap\.org\/data\/2\.5\/weather\?units=metric&lat=48\.86&lon=2\.35&appid=/);
    return new Response(
      JSON.stringify({
        name: 'Paris',
        sys: { country: 'FR' },
        weather: [{ main: 'Clouds', description: 'few clouds', icon: '02d' }],
        main: { temp: 12.4, feels_like: 10.9, temp_min: 9.1, temp_max: 14.2, humidity: 71, pressure: 1015 },
        wind: { speed: 4.2 },
        visibility: 10000,
        dt: 1760000000,
      }),
      { status: 200 }
    );
  });
  try {
    const reading = await currentWeather('48.8566', '2.3522', 'weather-key', fetch as any);
    assert.equal(reading.place, 'Paris');
    assert.equal(reading.condition, 'Clouds');
    assert.equal(reading.tempC, 12.4);
    assert.equal(reading.humidityPct, 71);
    assert.equal(reading.visibilityKm, 10);
    await assert.rejects(() => currentWeather('48.86', '2.35', ''), ValidationError, 'missing key fails closed');
  } finally {
    stub.restore();
  }
});

test('weather readings surface provider errors instead of blank data', async () => {
  const stub = stubFetch(async () => new Response('unauthorized', { status: 401 }));
  try {
    await assert.rejects(() => currentWeather('0', '0', 'bad-key', fetch as any), /rejected the configured API key/);
  } finally {
    stub.restore();
  }
});

const baseRequest = {
  place: 'Austin, Texas',
  countryCode: 'US',
  sample: 5,
  startRadiusKm: 5,
  maxRadiusKm: 100,
  categories: [],
  includeWithWebsite: false,
  allowNoPhone: false,
  allowNoName: false,
  allowNoAddress: false,
  requireEmail: false,
};

test('prospect requests validate place, country code and numeric bounds', () => {
  assert.equal(parseProspectRequest(baseRequest).sample, 5);
  assert.equal(parseProspectRequest({ ...baseRequest, countryCode: 'fr' }).countryCode, 'FR');
  assert.equal(parseProspectRequest({ ...baseRequest, categories: 'restaurant, gym' }).categories.length, 2);
  assert.throws(() => parseProspectRequest({ ...baseRequest, place: '' }), ValidationError);
  assert.throws(() => parseProspectRequest({ ...baseRequest, place: 'x'.repeat(121) }), ValidationError);
  assert.throws(() => parseProspectRequest({ ...baseRequest, countryCode: 'USA' }), ValidationError);
  assert.throws(() => parseProspectRequest({ ...baseRequest, sample: 10000 }), ValidationError);
  assert.throws(() => parseProspectRequest({ ...baseRequest, maxRadiusKm: 500 }), ValidationError);
  assert.throws(() => parseProspectRequest({ ...baseRequest, startRadiusKm: 20, maxRadiusKm: 10 }), ValidationError);
});

test('category keywords map to OSM values and unknown words pass through', () => {
  assert.deepEqual([...(categoryValues(['restaurant', 'gym']) ?? [])].sort(), ['fitness_centre', 'restaurant', 'sports_centre']);
  assert.deepEqual([...(categoryValues(['plantshop']) ?? [])], ['plantshop']);
  assert.equal(categoryValues([]), null);
});

test('overpass query mirrors the original tool structure', () => {
  const bbox = bboxFromCenter(30.2672, -97.7431, 5000);
  assert.equal(bbox.length, 4);
  const filtered = buildOverpassQuery(bbox, true, categoryValues(['bakery']));
  assert.match(filtered, /^\[out:json\]\[timeout:60\];\(/);
  assert.match(filtered, /node\['shop'='bakery'\]\[!'website'\]/);
  assert.match(filtered, /out center;$/);
  const open = buildOverpassQuery(bbox, false, null);
  assert.match(open, /node\['shop'\]\(30\./);
  assert.doesNotMatch(open, /\[!'website'\]/);
});

test('phone normalisation reaches E.164 with multi-number splitting', () => {
  assert.equal(formatPhone('(512) 555-0100', 'US').joined, '+15125550100');
  const multi = formatPhone('+1 512-555-0100; +1 512-555-0101', 'US');
  assert.equal(multi.joined, '+15125550100\n+15125550101');
  assert.equal(multi.set.size, 2);
  assert.equal(formatPhone('not-a-phone', 'US').joined, null);
  assert.equal(formatPhone(null, 'US').joined, null);
  assert.equal(formatPhone('0044 20 7946 0958', 'GB').joined, '+442079460958');
});

test('emails are lowercased and validated, addresses and categories ported', () => {
  assert.equal(formatEmail(' Info@Bakery.Example '), 'info@bakery.example');
  assert.equal(formatEmail('no-email-here'), null);
  assert.equal(formatAddress({ 'addr:housenumber': '12', 'addr:street': 'Main St', 'addr:city': 'Austin', 'addr:postcode': '78701' }), '12, Main St, Austin, 78701');
  assert.equal(formatAddress({}), null);
  assert.equal(detectCategory({ shop: 'bakery' }), 'Bakery');
  assert.equal(detectCategory({ office: 'unknown_office' }), 'Unknown Office');
  assert.equal(detectCategory({ amenity: 'restaurant' }), 'Restaurant');
  assert.equal(detectCategory({ tourism: 'hotel' }), 'Hotel');
});

const overpassElements = [
  { type: 'node', id: 1, tags: { name: 'Sally Bakery', shop: 'bakery', phone: '(512) 555-0100', email: 'Info@Sally.example', 'addr:street': 'Main St', 'addr:housenumber': '12' } },
  { type: 'way', id: 2, tags: { name: 'Duplicated Bakery', shop: 'bakery', 'contact:phone': '+1 512 555 0100', 'addr:street': 'Main St' } },
  { type: 'node', id: 3, tags: { shop: 'bakery' } },
  { type: 'node', id: 4, tags: { name: 'Website Cafe', shop: 'cafe', website: 'https://cafe.example' } },
];

test('element parsing applies filters, category labels and phone dedup', () => {
  const seenIds = new Set<string>(),
    seenPhones = new Set<string>();
  const leads = parseOverpassElements(overpassElements, baseRequest, seenIds, seenPhones);
  assert.equal(leads.length, 1, 'element 2 deduped by phone, 3 has no usable tags, 4 has no phone');
  assert.deepEqual([leads[0].name, leads[0].category, leads[0].phone, leads[0].email], ['Sally Bakery', 'Bakery', '+15125550100', 'info@sally.example']);
  assert.match(leads[0].sourceUrl, /openstreetmap\.org\/node\/1/);
  assert.equal(leads[0].websiteMissing, true);
  const relaxed = parseOverpassElements(overpassElements, { ...baseRequest, allowNoName: true, allowNoPhone: true, allowNoAddress: true, includeWithWebsite: true }, new Set(), new Set());
  assert.equal(relaxed.length, 3, 'relaxed filters keep the tag-only node and the website cafe');
  assert.equal(relaxed.find((lead) => lead.name === 'Website Cafe')?.websiteMissing, false);
});

test('generateProspects geocodes, queries Overpass and stops at the quota', async () => {
  const stub = stubFetch(async (url, init) => {
    const target = String(url);
    if (target.startsWith('https://nominatim.openstreetmap.org/search')) {
      assert.equal((init?.headers as any)['User-Agent'].includes('LoadBeat'), true);
      return new Response(JSON.stringify([{ lat: '30.2672', lon: '-97.7431' }]), { status: 200 });
    }
    assert.equal((init?.body as string).startsWith('data=%5Bout%3Ajson%5D'), true);
    return new Response(JSON.stringify({ elements: overpassElements }), { status: 200 });
  });
  try {
    const result = await generateProspects({ ...baseRequest, sample: 1 }, fetch);
    assert.equal(result.leads.length, 1);
    assert.equal(result.stats.returned, 1);
    assert.equal(result.stats.batches, 1, 'the loop stops as soon as the quota is met');
    assert.equal(result.stats.withPhone, 1);
    assert.match(result.logs[0].message, /Geocoded/);
  } finally {
    stub.restore();
  }
});

test('generateProspects reports place-not-found as a validation error', async () => {
  const stub = stubFetch(async () => new Response('[]', { status: 200 }));
  try {
    await assert.rejects(() => generateProspects(baseRequest, fetch), /Place not found/);
  } finally {
    stub.restore();
  }
});

test('generateProspects keeps partial leads and logs when Overpass fails', async () => {
  const stub = stubFetch(async (url) => {
    if (String(url).startsWith('https://nominatim.openstreetmap.org')) return new Response(JSON.stringify([{ lat: '30.2672', lon: '-97.7431' }]), { status: 200 });
    return new Response('"internal error"', { status: 500 });
  });
  try {
    const result = await generateProspects(baseRequest, fetch);
    assert.equal(result.leads.length, 0);
    assert.ok(result.logs.some((entry) => entry.level === 'error'));
  } finally {
    stub.restore();
  }
});

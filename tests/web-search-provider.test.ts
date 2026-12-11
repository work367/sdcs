import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSearchProvider } from '../server/sources/webSearch.js';

type FetchSpy = { calls: { url: string; init?: RequestInit }[]; restore: () => void };

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>): FetchSpy {
  const original = globalThis.fetch;
  const calls: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof fetch;
  return {
    calls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

const SCOPE = { businessNature: 'marketing agency', keywords: '', area: '', city: 'Dubai', country: 'United Arab Emirates', limit: 10 } as any;

test('unconfigured providers answer empty without touching the network', async () => {
  const mock = stubFetch(() => {
    throw new Error('network must not be used');
  });
  try {
    for (const id of ['brave', 'serper', 'google_places'] as const) {
      const provider = new WebSearchProvider(id);
      assert.equal(provider.isConfigured(), false);
      assert.deepEqual(await provider.search(SCOPE), []);
      assert.equal(provider.info.hasApiKey, false);
      assert.equal((await provider.healthCheck()).ok, false);
    }
    assert.equal(mock.calls.length, 0);
  } finally {
    mock.restore();
  }
});

test('google_places only scans the first batch (pagination reserved for web search)', async () => {
  const provider = new WebSearchProvider('google_places', 'key');
  assert.deepEqual(await provider.search({ ...SCOPE, batchIndex: 1 }), []);
});

test('brave stops paginating after ten batches', async () => {
  const provider = new WebSearchProvider('brave', 'key');
  assert.deepEqual(await provider.search({ ...SCOPE, batchIndex: 10 }), []);
});

test('brave search sends the subscription header and parses organic results', async () => {
  const mock = stubFetch(() =>
    Response.json({
      web: { results: [{ title: 'Fixture Marketing', url: 'https://fixture.example', description: 'WhatsApp +971501234567' }] },
    })
  );
  try {
    const provider = new WebSearchProvider('brave', 'brave-key');
    const results = await provider.search({ ...SCOPE, batchIndex: 2 });
    assert.equal(provider.info.requestCount, 1);
    assert.equal(provider.info.foundCount, 1);
    assert.ok(provider.info.lastSuccess);
    const call = mock.calls[0];
    assert.match(call.url, /api\.search\.brave\.com\/res\/v1\/web\/search\?q=/);
    assert.match(call.url, /offset=2/);
    assert.match(call.url, /WhatsApp/);
    assert.equal((call.init?.headers as any)['X-Subscription-Token'], 'brave-key');
    assert.equal(results.length, 1);
    assert.equal(results[0].businessName, 'Fixture Marketing');
    assert.equal(results[0].source, 'Brave Search API');
    assert.match(results[0].whatsAppHint || '', /971501234567/);
  } finally {
    mock.restore();
  }
});

test('serper search POSTs the query with page and parses organic links', async () => {
  const mock = stubFetch(() => Response.json({ organic: [{ title: 'Serper Fixture', link: 'https://serper.example', snippet: 'contact wa.me/447700900123' }] }));
  try {
    const provider = new WebSearchProvider('serper', 'serper-key');
    const results = await provider.search({ ...SCOPE, batchIndex: 0, limit: 5 });
    const call = mock.calls[0];
    assert.equal(call.url, 'https://google.serper.dev/search');
    assert.equal(call.init?.method, 'POST');
    const body = JSON.parse(String(call.init?.body));
    assert.equal(body.page, 1);
    assert.equal(body.num, 5);
    assert.match(body.q, /marketing agency/);
    assert.match(body.q, /Dubai/);
    assert.equal((call.init?.headers as any)['X-API-KEY'], 'serper-key');
    assert.equal(results[0].businessName, 'Serper Fixture');
    assert.equal(results[0].website, 'https://serper.example', 'plain websites are kept');
    assert.match(results[0].whatsAppHint || '', /447700900123/);
  } finally {
    mock.restore();
  }
});

test('google_places requests the field mask and maps place fields', async () => {
  const mock = stubFetch(() =>
    Response.json({
      places: [
        { id: 'place-1', displayName: { text: 'Fixture Places' }, formattedAddress: 'Sheikh Zayed Rd', websiteUri: 'https://places.example', internationalPhoneNumber: '+97141234567' },
        { id: 'place-2', displayName: { text: 'No Website Cafe' }, formattedAddress: 'Jumeirah Rd' },
      ],
    })
  );
  try {
    const provider = new WebSearchProvider('google_places', 'places-key');
    const results = await provider.search({ ...SCOPE, batchIndex: 0, limit: 20 });
    const call = mock.calls[0];
    assert.equal(call.url, 'https://places.googleapis.com/v1/places:searchText');
    const headers = call.init?.headers as any;
    assert.equal(headers['X-Goog-Api-Key'], 'places-key');
    assert.match(headers['X-Goog-FieldMask'], /places\.websiteUri/);
    assert.equal(results[0].businessName, 'Fixture Places');
    assert.equal(results[0].address, 'Sheikh Zayed Rd');
    assert.equal(results[0].phone, '+97141234567');
    assert.equal(results[0].sourceUrl, 'https://places.example', 'a place with a website keeps it as evidence');
    assert.match(results[1].sourceUrl ?? '', /google\.com\/maps\/search\/\?api=1&query_place_id=place-2/, 'places without a website link to their listing');
  } finally {
    mock.restore();
  }
});

test('WhatsApp deep links are never treated as a business website', async () => {
  const mock = stubFetch(() => Response.json({ organic: [{ title: 'Direct link', link: 'https://wa.me/971501234567', snippet: '' }] }));
  try {
    const provider = new WebSearchProvider('serper', 'serper-key');
    const results = await provider.search({ ...SCOPE, batchIndex: 0 });
    assert.equal(results[0].website, '', 'wa.me links must not be stored as websites');
    assert.equal(results[0].sourceUrl, 'https://wa.me/971501234567', 'the evidence link is preserved');
  } finally {
    mock.restore();
  }
});

test('provider failures raise a keyed, actionable error', async () => {
  const mock = stubFetch(() => new Response('{"error":"quota"}', { status: 429 }));
  try {
    const provider = new WebSearchProvider('brave', 'key');
    await assert.rejects(provider.search(SCOPE), /Brave Search API: HTTP 429/);
  } finally {
    mock.restore();
  }
});

test('results are capped at the requested limit', async () => {
  const results = Array.from({ length: 8 }, (_, i) => ({ title: 'R' + i, url: 'https://r' + i + '.example', description: '' }));
  const mock = stubFetch(() => Response.json({ web: { results } }));
  try {
    const provider = new WebSearchProvider('brave', 'key');
    const out = await provider.search({ ...SCOPE, limit: 3 });
    assert.equal(out.length, 3);
    assert.equal(provider.info.foundCount, 3);
  } finally {
    mock.restore();
  }
});

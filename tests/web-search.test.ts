import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSearchProvider } from '../server/sources/webSearch.js';

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  const calls: { url: string; init?: any }[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    calls.push({ url: String(url), init });
    return impl(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

const filters = { country: 'UAE', city: 'Dubai', area: '', businessNature: 'restaurant', keywords: 'pizza', limit: 20, batchIndex: 0 };

test('web search providers are inert without a key', async () => {
  const p = new WebSearchProvider('brave');
  assert.equal(p.isConfigured(), false);
  assert.deepEqual(await p.search(filters), []);
  assert.deepEqual(await p.healthCheck(), { ok: false, message: 'API key required' });
});

test('brave maps web results and extracts WhatsApp evidence from snippets', async () => {
  const stub = stubFetch(async (url, init) => {
    assert.match(String(url), /^https:\/\/api\.search\.brave\.com\/res\/v1\/web\/search\?/);
    assert.equal((init?.headers as any)['X-Subscription-Token'], 'brave-key');
    return new Response(JSON.stringify({ web: { results: [{ url: 'https://acme.ae', title: 'Acme Pizza', description: 'WhatsApp wa.me/971500000000 for orders' }] } }), { status: 200 });
  });
  try {
    const p = new WebSearchProvider('brave', 'brave-key');
    const results = await p.search(filters);
    assert.equal(results.length, 1);
    assert.equal(results[0].businessName, 'Acme Pizza');
    assert.equal(results[0].website, 'https://acme.ae');
    assert.equal(results[0].whatsAppHint, '+971500000000');
    assert.equal(p.info.requestCount, 1);
    assert.ok(p.info.lastSuccess);
    assert.deepEqual(await p.search({ ...filters, batchIndex: 10 }), [], 'brave caps at 10 batches without a request');
    assert.equal(stub.calls.length, 1);
  } finally {
    stub.restore();
  }
});

test('serper posts a query and surfaces HTTP errors', async () => {
  const stub = stubFetch(async (url, init) => {
    assert.equal(String(url), 'https://google.serper.dev/search');
    assert.equal((init?.headers as any)['X-API-KEY'], 'serper-key');
    const body = JSON.parse(init?.body);
    assert.match(body.q, /restaurant/);
    assert.equal(body.page, 1);
    return new Response(JSON.stringify({ organic: [{ link: 'https://bistro.ae', title: 'Bistro', snippet: 'call us' }] }), { status: 200 });
  });
  try {
    const p = new WebSearchProvider('serper', 'serper-key');
    const results = await p.search(filters);
    assert.equal(results[0].website, 'https://bistro.ae');
  } finally {
    stub.restore();
  }
  const failing = stubFetch(async () => new Response('denied', { status: 403 }));
  try {
    const p = new WebSearchProvider('serper', 'serper-key');
    await assert.rejects(() => p.search(filters), /HTTP 403/);
  } finally {
    failing.restore();
  }
});

test('google places maps places and never scans chat links as websites', async () => {
  const stub = stubFetch(async (url, init) => {
    assert.match(String(url), /places\.googleapis\.com\/v1\/places:searchText/);
    const body = JSON.parse(init?.body);
    assert.match(body.textQuery, /restaurant/);
    return new Response(JSON.stringify({ places: [{ id: 'p1', displayName: { text: 'Cafe One' }, formattedAddress: 'Dubai', websiteUri: 'https://chat.whatsapp.com/abc', internationalPhoneNumber: '+971400000000' }] }), {
      status: 200,
    });
  });
  try {
    const p = new WebSearchProvider('google_places', 'g-key');
    const results = await p.search(filters);
    assert.equal(results[0].businessName, 'Cafe One');
    assert.equal(results[0].website, '', 'chat.whatsapp.com links are never treated as business websites');
    assert.equal(results[0].phone, '+971400000000');
    assert.deepEqual(await p.search({ ...filters, batchIndex: 1 }), [], 'google places does not paginate');
  } finally {
    stub.restore();
  }
});

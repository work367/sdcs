import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wassengerRequest } from '../server/sources/wassenger.js';
import { accountContacts } from '../server/sources/accountContacts.js';

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  const calls: { url: string; init?: any }[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    calls.push({ url: String(url), init });
    return impl(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

test('wassenger validates input before any network call', async () => {
  await assert.rejects(() => wassengerRequest('devices', {}, ''), /API key/);
  await assert.rejects(() => wassengerRequest('nope', {}, 'tok'), /Unsupported Wassenger action/);
  await assert.rejects(() => wassengerRequest('contacts', { deviceId: 'bad' }, 'tok'), /connected Wassenger number/);
  await assert.rejects(() => wassengerRequest('verify', { phone: 'abc', country: '' }, 'tok'), /valid supplied phone/);
  await assert.rejects(() => wassengerRequest('devices', {}, 'x'.repeat(1001)), /API key/);
});

test('wassenger maps devices and verify responses', async () => {
  const stub = stubFetch(async (url) => {
    if (String(url).includes('/devices')) return new Response(JSON.stringify([{ id: 'a'.repeat(24), phone: '+971500000000', alias: 'Sales', status: 'connected', session: { status: 'active' } }]), { status: 200 });
    if (String(url).includes('/numbers/exists')) return new Response(JSON.stringify({ exists: true, phone: '+971500000000', isBusiness: true, businessInfo: { name: 'Acme' } }), { status: 200 });
    throw new Error('unexpected ' + url);
  });
  try {
    const devices = await wassengerRequest('devices', {}, 'tok');
    assert.equal(devices.items.length, 1);
    assert.equal(devices.items[0].sessionStatus, 'active');
    assert.equal(devices.hasMore, false);
    const verify = await wassengerRequest('verify', { phone: '+971 50 000 0000', country: 'AE' }, 'tok');
    assert.equal(verify.exists, true);
    assert.equal(verify.isBusiness, true);
    assert.equal(verify.name, 'Acme');
    assert.equal(verify.provider, 'Wassenger');
  } finally {
    stub.restore();
  }
});

test('wassenger surfaces HTTP errors and 404 verify as not-exists', async () => {
  const stub = stubFetch(async (url) => {
    if (String(url).includes('/numbers/exists')) return new Response(JSON.stringify({ exists: false }), { status: 404 });
    return new Response('nope', { status: 401 });
  });
  try {
    await assert.rejects(() => wassengerRequest('devices', {}, 'bad'), /Wassenger HTTP 401/);
    const gone = await wassengerRequest('verify', { phone: '+971 50 000 0000', country: 'AE' }, 'tok');
    assert.equal(gone.exists, false);
  } finally {
    stub.restore();
  }
});

test('accountContacts validates provider input before any network call', async () => {
  await assert.rejects(() => accountContacts({ provider: 'wasender' }), /token/);
  await assert.rejects(() => accountContacts({ provider: 'unknown', token: 't' }), /Unsupported contact provider/);
  await assert.rejects(() => accountContacts({ provider: 'green', token: 't'.repeat(20), instanceId: 'bad!' }), /GREEN-API instance ID/);
  await assert.rejects(() => accountContacts({ provider: 'green', token: 't'.repeat(20), instanceId: '12345', apiUrl: 'https://evil.example.com' }), /green-api\.com/);
  await assert.rejects(() => accountContacts({ provider: 'green', token: 't'.repeat(20), instanceId: '12345', action: 'info', phone: '??' }), /phone/);
});

test('accountContacts maps wasender pages into normalized contacts', async () => {
  const stub = stubFetch(async (url, init) => {
    assert.match(String(url), /^https:\/\/www\.wasenderapi\.com\/api\/contacts\?/);
    assert.equal((init?.headers as any).Authorization, 'Bearer tok123');
    return new Response(JSON.stringify({ data: [{ jid: '971500000000@c.us', name: 'Acme LLC', isBusiness: true }, { id: '971500000001@g.us' }, { phone: 'not-a-number' }], pagination: { has_more: true } }), {
      status: 200,
    });
  });
  try {
    const result = await accountContacts({ provider: 'wasender', token: 'tok123', page: 2 });
    assert.equal(result.contacts.length, 1, 'group jids and invalid numbers are skipped');
    assert.equal(result.contacts[0].number, '+971500000000');
    assert.equal(result.contacts[0].kind, 'business');
    assert.equal(result.hasMore, true);
    assert.equal(result.skipped, 2);
  } finally {
    stub.restore();
  }
});

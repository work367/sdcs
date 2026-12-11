import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wassengerRequest } from '../server/sources/wassenger.js';

const DEVICE = 'aabbccddeeff001122334455'; // 24 hex chars

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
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

test('missing or malformed token fails fast before any network call', async () => {
  const mock = stubFetch(() => Response.json({}));
  try {
    await assert.rejects(wassengerRequest('devices', {}, ''), /Add your Wassenger API key/);
    await assert.rejects(wassengerRequest('devices', {}, 'x'.repeat(1001)), /Add your Wassenger API key/);
    assert.equal(mock.calls.length, 0, 'no request may leave the app without a token');
  } finally {
    mock.restore();
  }
});

test('contact and group actions require a connected 24-hex device id', async () => {
  const mock = stubFetch(() => Response.json([]));
  try {
    await assert.rejects(wassengerRequest('contacts', { deviceId: 'not-hex' }, 'token'), /Select a connected Wassenger number/);
    await assert.rejects(wassengerRequest('groups', {}, 'token'), /Select a connected Wassenger number/);
    await assert.rejects(wassengerRequest('participants', { deviceId: DEVICE, groupId: 'not-a-group' }, 'token'), /Select an accessible WhatsApp group/);
    await assert.rejects(wassengerRequest('unknown-action', {}, 'token'), /Unsupported Wassenger action/);
    assert.equal(mock.calls.length, 0);
  } finally {
    mock.restore();
  }
});

test('verify normalises the phone and maps exists responses', async () => {
  const mock = stubFetch(() => Response.json({ exists: true, isBusiness: true, businessInfo: { name: 'Fixture Cafe' } }));
  try {
    const result = await wassengerRequest('verify', { phone: '+971 50 123 4567', country: 'AE' }, 'token');
    assert.equal(result.exists, true);
    assert.equal(result.isBusiness, true);
    assert.equal(result.name, 'Fixture Cafe');
    assert.equal(result.provider, 'Wassenger');
    assert.match(result.checkedAt, /^\d{4}-/);
    const call = mock.calls[0];
    assert.equal(call.url, 'https://api.wassenger.com/v1/numbers/exists');
    assert.equal(call.init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(call.init?.body)), { phone: '+971501234567' });
    assert.equal((call.init?.headers as any).Token, 'token');
  } finally {
    mock.restore();
  }
});

test('verify accepts an explicit non-existence answer (404 + exists:false)', async () => {
  const mock = stubFetch(() => new Response(JSON.stringify({ exists: false }), { status: 404 }));
  try {
    const result = await wassengerRequest('verify', { phone: '447700900000', country: 'GB' }, 'token');
    assert.equal(result.exists, false);
    assert.equal(result.provider, 'Wassenger');
    assert.equal(mock.calls[0].url, 'https://api.wassenger.com/v1/numbers/exists');
  } finally {
    mock.restore();
  }
});

test('provider HTTP failures surface as a quota/permission hint, never a stack trace', async () => {
  const mock = stubFetch(() => new Response(JSON.stringify({ message: 'quota exceeded' }), { status: 402 }));
  try {
    await assert.rejects(wassengerRequest('devices', {}, 'token'), /Wassenger HTTP 402/);
  } finally {
    mock.restore();
  }
});

test('devices action maps session status and reports hasMore at the 100-item ceiling', async () => {
  const device = { id: DEVICE, phone: '+971501234567', alias: 'Main', status: 'linked', session: { status: 'connected' } };
  const mock = stubFetch(() => Response.json([device]));
  try {
    const result = await wassengerRequest('devices', {}, 'token');
    assert.deepEqual(result.items, [{ id: DEVICE, phone: '+971501234567', alias: 'Main', status: 'linked', sessionStatus: 'connected' }]);
    assert.equal(result.hasMore, false);
    assert.match(mock.calls[0].url, /\/devices\?size=100/);
    const full = stubFetch(() => Response.json(Array.from({ length: 100 }, () => device)));
    try {
      const paged = await wassengerRequest('devices', {}, 'token');
      assert.equal(paged.hasMore, true, 'a full page implies more results');
    } finally {
      full.restore();
    }
  } finally {
    mock.restore();
  }
});

test('contacts parse ids and phones, skip unusable rows and attribute evidence', async () => {
  const items = [{ phone: '+971501234567', name: 'Amina', surname: 'Khan', kind: 'business', country: { name: 'United Arab Emirates' } }, { id: '971501234568@c.us', name: 'Omar' }, { name: 'No phone row' }];
  const mock = stubFetch(() => Response.json({ contacts: items }));
  try {
    const result = await wassengerRequest('contacts', { deviceId: DEVICE, page: 2 }, 'token');
    assert.match(mock.calls[0].url, /\/chat\/DEVICE_PLACEHOLDER|\/chat\/[a-f0-9]{24}\/contacts\?type=user&size=250&page=2/);
    assert.equal(result.contacts!.length, 2);
    assert.equal(result.skipped, 1);
    assert.equal(result.page, 2);
    const first = result.contacts![0];
    assert.equal(first.number, '+971501234567');
    assert.equal(first.name, 'Amina Khan');
    assert.equal(first.status, 'IMPORTED_WHATSAPP');
    assert.equal(first.score, 75);
    assert.ok(first.sources[0].includes(DEVICE), 'source evidence links the workspace device');
    assert.equal(result.contacts![1].number, '+971501234568');
    assert.equal(result.contacts![1].name, 'Omar');
    assert.match(result.contacts![1].sourceNames[0], /Wassenger contacts/);
  } finally {
    mock.restore();
  }
});

test('participants import keeps the authorized group as evidence', async () => {
  const mock = stubFetch(() => Response.json({ results: [{ phone: '+447700900123', name: 'Group Mate' }] }));
  try {
    const result = await wassengerRequest('participants', { deviceId: DEVICE, groupId: '12345678@g.us' }, 'token');
    assert.equal(result.contacts!.length, 1);
    assert.match(result.contacts![0].evidence[0], /Authorized group: 12345678@g\.us/);
    assert.match(result.contacts![0].sourceNames[0], /Wassenger group/);
    assert.match(mock.calls[0].url, /chats\/12345678%40g\.us\/participants/);
  } finally {
    mock.restore();
  }
});

test('page parameter is clamped into the 0-300 window', async () => {
  const mock = stubFetch(() => Response.json({ contacts: [] }));
  try {
    await wassengerRequest('contacts', { deviceId: DEVICE, page: 9999 }, 'token');
    assert.match(mock.calls[0].url, /page=300/);
    await wassengerRequest('contacts', { deviceId: DEVICE, page: -5 }, 'token');
    assert.match(mock.calls[1].url, /page=0/);
    await wassengerRequest('contacts', { deviceId: DEVICE }, 'token');
    assert.match(mock.calls[2].url, /page=0/, 'missing page defaults to 0');
  } finally {
    mock.restore();
  }
});

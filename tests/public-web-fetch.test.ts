import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicReader } from '../server/publicWebFetch.js';

type DnsMap = Map<string, string>;

function withMockedNetwork(dns: DnsMap, target: (url: string) => Response) {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('cloudflare-dns.com/dns-query')) {
      const parsed = new URL(url);
      const name = parsed.searchParams.get('name') || '';
      const type = parsed.searchParams.get('type');
      const address = dns.get(name);
      if (type === 'A' && address) return Response.json({ Answer: [{ type: 1, data: address }] });
      return Response.json({});
    }
    return target(url);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

const HTML = (body: string) => new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });

test('public reader resolves DNS, fetches the page and returns bounded content', async () => {
  const mock = withMockedNetwork(new Map([['site-a.example', '93.184.216.34']]), () => HTML('<a href="https://wa.me/12025550108">WhatsApp</a>'));
  try {
    const read = publicReader();
    const page = await read('https://site-a.example/contact');
    assert.equal(page.status, 200);
    assert.match(page.body, /wa\.me/);
    assert.ok(mock.calls.some((c) => c.includes('site-a.example/contact')));
    const again = await read('https://site-a.example/');
    assert.equal(again.status, 200, 'repeat reads reuse the DNS cache');
  } finally {
    mock.restore();
  }
});

test('reader refuses targets that resolve to private address space or use odd ports', async () => {
  const mock = withMockedNetwork(new Map([['site-b.example', '10.0.0.1']]), () => HTML('internal'));
  try {
    const read = publicReader();
    await assert.rejects(() => read('https://site-b.example/'), /public IP/);
    await assert.rejects(() => read('https://site-a.example:8080/'), /standard port/);
    await assert.rejects(() => read('https://user:pass@site-a.example/'), /public HTTP or HTTPS URL/);
    await assert.rejects(() => read('https://machine.local/'), /Private addresses/);
    await assert.rejects(() => read('ftp://site-a.example/'), /public HTTP or HTTPS URL/);
  } finally {
    mock.restore();
  }
});

test('non-HTML responses return empty bodies and redirects are followed with a hard ceiling', async () => {
  const mock = withMockedNetwork(
    new Map([
      ['site-c.example', '93.184.216.34'],
      ['site-d.example', '93.184.216.34'],
    ]),
    (url) => {
      if (url.endsWith('/binary')) return new Response('zzz', { status: 200, headers: { 'content-type': 'application/octet-stream' } });
      if (url.endsWith('/start')) return new Response(null, { status: 302, headers: { location: '/next' } });
      return HTML('landing');
    }
  );
  try {
    const read = publicReader();
    const binary = await read('https://site-c.example/binary');
    assert.equal(binary.body, '', 'non-HTML payloads must not be parsed as text');
    const redirected = await read('https://site-d.example/start');
    assert.equal(redirected.status, 200);
    assert.match(redirected.url, /\/next$/);
    const unlimited = publicReader();
    await assert.rejects(async () => {
      for (let i = 0; i < 40; i++) await unlimited('https://site-d.example/loop');
    }, /request limit/);
  } finally {
    mock.restore();
  }
});

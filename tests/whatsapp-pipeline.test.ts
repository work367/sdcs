import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractContactsFromHtml as extract, normalizePhone } from '../server/engine/contactExtractor.js';
import { PublicWebsiteEnricher } from '../server/sources/publicWebsite.js';
import { importWhatsApp, mergeWhatsApp } from '../server/engine/whatsappImport.js';
import { SourceRegistry } from '../server/sources/registry.js';
import { OpenStreetMapProvider } from '../server/sources/osm.js';
import { issueSession, validSession, verifyPin } from '../server/pinGate.js';
import { pbkdf2Sync } from 'node:crypto';
test('extracts multiple explicit international links and local labels, never plain phones', () => {
  const r = extract('<a href="https://wa.me/923001234567">A</a><a href="https://api.whatsapp.com/send?phone=%2B12025550108&amp;text=Hi">B</a>', '', 'Pakistan');
  assert.deepEqual(r.whatsAppNumbers, ['+923001234567', '+12025550108']);
  assert.equal(extract('WhatsApp: <b>0300 1234567</b>', '', 'Pakistan').whatsAppNumber, '+923001234567');
  assert.deepEqual(extract('<a href="tel:+12025550108">Call</a>').whatsAppNumbers, []);
  assert.equal(normalizePhone('garbage', 'Pakistan').phone, '');
});
test('follows contact pages, keeps evidence and does not invent emails', async () => {
  const read = async (url: string) => ({
    url,
    status: url.endsWith('robots.txt') ? 404 : 200,
    headers: { 'content-type': 'text/html' },
    body: url.endsWith('/contact') ? '<a href="https://wa.me/12025550108">WhatsApp</a>' : url.endsWith('/') ? '<a href="/contact">Contact</a>' : '',
  });
  const r = await new PublicWebsiteEnricher(read).enrichBusiness('https://example.com/', 'Example', 'United States', 'City');
  assert.deepEqual(r.whatsAppNumbers, ['+12025550108']);
  assert.deepEqual(r.emails, []);
  assert.deepEqual(r.evidenceUrls, ['https://example.com/contact']);
});
test('respects robots disallow', async () => {
  const r = await new PublicWebsiteEnricher(async (url) => ({
    url,
    status: 200,
    headers: { 'content-type': 'text/html' },
    body: url.endsWith('robots.txt') ? 'User-agent: *\nDisallow: /' : 'WhatsApp: +12025550108',
  })).enrichBusiness('https://example.com', 'Example', 'United States', 'City');
  assert.deepEqual(r.whatsAppNumbers, []);
});
test('imports CSV/chat and merges duplicate evidence', () => {
  const csv = importWhatsApp('num,name\n+12025550108,"Example, Contact"\n12345@lid,Hidden', { format: 'csv' });
  assert.equal(csv.length, 1);
  assert.equal(csv[0].name, 'Example, Contact');
  const chat = importWhatsApp('[21/10/2026, 10:30:00] +1 202 555 0108: Hi\n[21/10/2026, 10:31:00] Alice: Hi', { format: 'chat' });
  assert.equal(chat.length, 1);
  const result = mergeWhatsApp(csv, chat);
  assert.equal(result.contacts.length, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.contacts[0].evidence.length, 2);
});
test('default discovery only uses real configured sources', () => {
  const registry = new SourceRegistry();
  assert.deepEqual(
    registry.getEligibleSources('Philippines', 'restaurants').map((s) => s.info.id),
    ['osm']
  );
  for (const info of registry.getAllInfo().filter((s) => !['osm', 'opencorporates', 'brave', 'serper', 'google_places', 'pickanagency'].includes(s.id))) assert.notEqual(info.status, 'ACTIVE');
});
test('OpenStreetMap builds location bounds and prioritizes explicit WhatsApp fields', async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (url: any, init: any) => {
    calls.push(String(url));
    if (String(url).includes('nominatim')) return Response.json([{ boundingbox: ['14', '15', '120', '121'] }]);
    assert.match(decodeURIComponent(init.body), /14,120,15,121/);
    assert.match(decodeURIComponent(init.body), /\.wa out center/);
    return Response.json({ elements: [{ type: 'node', id: 1, tags: { name: 'Real Listing', 'contact:whatsapp': '+639171234567', website: 'https://example.com' } }] });
  };
  try {
    const r = await new OpenStreetMapProvider().search({ country: 'Philippines', city: 'Manila', businessNature: 'restaurant', keywords: '', limit: 10 });
    assert.equal(r.length, 1);
    assert.equal(r[0].sourceUrl, 'https://www.openstreetmap.org/node/1');
    assert.equal(r[0].whatsAppHint, '+639171234567');
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = original;
  }
});
test('PIN sessions require correct PIN and reject tampering', async () => {
  const salt = 'unit-test-salt';
  const env = { SESSION_SECRET: 'unit-test-session-secret', PIN_VERIFIER: salt + ':' + pbkdf2Sync('654321', salt, 100000, 32, 'sha256').toString('hex') };
  assert.equal(await verifyPin('000000', env), false);
  assert.equal(await verifyPin('654321', env), true);
  const token = await issueSession(env);
  assert.equal(await validSession(new Request('https://example.com', { headers: { cookie: 'pulse_session=' + token } }), env), true);
  assert.equal(await validSession(new Request('https://example.com', { headers: { cookie: 'pulse_session=' + token + 'x' } }), env), false);
});
test('buyer worker retains labelled real starter businesses when listing services fail', async () => {
  const { runBuyerResearch } = await import('../server/sales/buyerResearch.js');
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    throw Error('Service unavailable');
  };
  try {
    const result = await runBuyerResearch({ city: 'Dubai', country: 'United Arab Emirates' });
    assert.equal(result.prospects.length, 2);
    assert.equal(result.warnings.length, 2);
    assert.ok(result.prospects.every((p) => p.status === 'UNCONTACTED' && p.researchMethod === 'Curated official business website'));
    assert.ok(result.prospects.every((p) => p.websiteReachable === false));
    assert.match(result.note, /not confirmed interest/);
  } finally {
    globalThis.fetch = original;
  }
});
test('public website reader rejects local and private targets before network access', async () => {
  const { publicReader } = await import('../server/publicWebFetch.js');
  for (const url of ['http://127.0.0.1', 'http://10.0.0.1', 'http://localhost', 'http://192.168.1.1', 'http://[::1]']) await assert.rejects(() => publicReader()(url));
});
test('application locks data routes and rejects cross-origin writes', async () => {
  const { createApp } = await import('../server/appHandler.js');
  const app = createApp();
  const env = { SESSION_SECRET: 'test-app-secret' };
  const locked = await app.fetch(new Request('https://example.com/api/sales/prospects'), env, {});
  assert.equal(locked.status, 401);
  const token = await issueSession(env);
  const blocked = await app.fetch(
    new Request('https://example.com/api/whatsapp/scan-site', { method: 'POST', headers: { origin: 'https://other.example', 'content-type': 'application/json', cookie: 'pulse_session=' + token }, body: '{}' }),
    env,
    {}
  );
  assert.equal(blocked.status, 403);
});
test('bulk campaigns enforce 1,000–10,000 integer targets and bounded batches', async () => {
  const { validateCampaign, discoverWhatsApp } = await import('../server/engine/whatsappCampaign.js');
  const scope = { country: 'United Arab Emirates', city: 'Dubai', businessNature: 'marketing agency' };
  for (const [input, expected] of [
    [undefined, 1000],
    [1, 1000],
    [1000, 1000],
    [10000, 10000],
    [10001, 10000],
    [2500.8, 2500],
    [Infinity, 1000],
  ])
    assert.equal(validateCampaign({ ...scope, targetLeads: input }).targetLeads, expected);
  await assert.rejects(() => discoverWhatsApp(scope, {}, ['osm'], 65), /Invalid discovery batch/);
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ results: [] });
  try {
    const response = await discoverWhatsApp({ ...scope, targetLeads: 10000 }, {}, ['pickanagency'], 9);
    assert.equal(response.nextBatch, null);
    assert.equal(response.filters.targetLeads, 10000);
  } finally {
    globalThis.fetch = original;
  }
});
test('public agency adapter uses documented facets and retains attribution without treating ratings as WhatsApp checks', async () => {
  const { PickAnAgencyProvider } = await import('../server/sources/pickAnAgency.js');
  const original = globalThis.fetch;
  let requested = '';
  globalThis.fetch = async (url: any) => {
    requested = String(url);
    return Response.json({ results: [{ name: 'Fixture Agency', website: 'https://example.com', profile_url: 'https://www.pickanagency.com/agencies/fixture', rating: 5, is_verified: true }] });
  };
  try {
    const results = await new PickAnAgencyProvider().search({ country: 'United Arab Emirates', city: 'Dubai', businessNature: 'marketing agency', keywords: '', limit: 250, batchIndex: 1 });
    assert.match(requested, /service=SEO/);
    assert.match(requested, /limit=25/);
    assert.equal(results.length, 1);
    assert.equal(results[0].whatsAppHint, undefined);
    assert.match(results[0].rawTags!.attribution, /CC BY/);
    assert.deepEqual(await new PickAnAgencyProvider().search({ country: 'United Arab Emirates', city: 'Dubai', businessNature: 'marketing agency', keywords: '', limit: 250, batchIndex: 10 }), []);
  } finally {
    globalThis.fetch = original;
  }
});
test('integrated CRM API provides correct filters, profiles and read-only access', async () => {
  const { crmResponse } = await import('../server/crm/handler.js');
  const get = async (path: string) => await crmResponse(new Request('https://example.com/api/v1/crm-comparison/' + path)).json();
  assert.equal((await get('')).count, 7);
  assert.equal((await get('popular/')).count, 3);
  assert.equal((await get('free_tier/')).count, 5);
  assert.equal((await get('whatsapp_supported/')).count, 7);
  assert.equal((await get('?category=SMB')).count, 3);
  assert.equal((await get('?search=Zoho')).results[0].id, 'zoho-crm');
  assert.equal((await get('categories/')).categories.length, 5);
  assert.equal((await get('hubspot-crm/')).crm_name, 'HubSpot CRM');
  assert.equal(crmResponse(new Request('https://example.com/api/v1/crm-comparison/missing/')).status, 404);
  assert.equal(crmResponse(new Request('https://example.com/api/v1/crm-comparison/', { method: 'POST' })).status, 405);
  assert.equal(crmResponse(new Request('https://example.com/api/v1/crm-comparison/?page=99')).status, 404);
});
test('integrated CRM records remain protected by the existing PIN session', async () => {
  const { createApp } = await import('../server/appHandler.js');
  const app = createApp();
  const env = { SESSION_SECRET: 'crm-test-secret' };
  assert.equal((await app.fetch(new Request('https://example.com/api/v1/crm-comparison/'), env, {})).status, 401);
  const token = await issueSession(env);
  const response = await app.fetch(new Request('https://example.com/api/v1/crm-comparison/', { headers: { cookie: 'pulse_session=' + token } }), env, {});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).count, 7);
});
test('binary attachments stream with an attachment disposition', async () => {
  const { createApp } = await import('../server/appHandler.js');
  const path = '/downloads/brief.pdf';
  const app = createApp({ [path]: { body: 'H4sI', encoding: 'base64', type: 'application/pdf' } });
  const env = { SESSION_SECRET: 'archive-test-secret' };
  const response = await app.fetch(new Request('https://example.com' + path), env, {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.match(response.headers.get('content-disposition') || '', /attachment/);
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [31, 139, 8]);
});

test('discovery isolates an unavailable map service and stops retrying it in later batches', async () => {
  const { discoverWhatsApp } = await import('../server/engine/whatsappCampaign.js');
  const original = globalThis.fetch;
  let mapCalls = 0,
    agencyCalls = 0;
  globalThis.fetch = async (url: any) => {
    const address = String(url);
    if (address.includes('nominatim')) return Response.json([{ boundingbox: ['24', '25', '54', '55'] }]);
    if (address.includes('pickanagency')) {
      agencyCalls++;
      return Response.json({ results: [{ name: 'Real Agency Fixture', website: 'https://example.com', profile_url: 'https://www.pickanagency.com/agencies/fixture' }] });
    }
    mapCalls++;
    return new Response('', { status: 521 });
  };
  try {
    const scope = { country: 'United Arab Emirates', city: 'Dubai', businessNature: 'marketing agency' };
    const first = await discoverWhatsApp(scope, {}, ['osm', 'pickanagency']);
    assert.deepEqual(first.activeSources, ['pickanagency']);
    assert.deepEqual(first.failedSources, ['osm']);
    assert.equal(first.candidates.length, 1);
    assert.equal(first.maxBatches, 10);
    assert.equal(first.nextBatch, 1);
    assert.equal(mapCalls, 2);
    const second = await discoverWhatsApp(scope, {}, first.activeSources, 1);
    assert.equal(second.candidates.length, 1);
    assert.equal(mapCalls, 2);
    assert.equal(agencyCalls, 2);
    const outage = await discoverWhatsApp({ ...scope, businessNature: 'restaurants' }, {}, ['osm']);
    assert.equal(outage.nextBatch, null);
    assert.equal(outage.contacts.length, 0);
    assert.equal(mapCalls, 2);
    assert.match(outage.logs[0].message, /cooling down/);
  } finally {
    globalThis.fetch = original;
  }
});

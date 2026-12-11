import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { localCRMDatabase } from '../server/crm/localDatabase.js';
import { nativeCRMResponse } from '../server/crm/native.js';
import { createApp } from '../server/appHandler.js';
import { issueSession } from '../server/pinGate.js';
const migrations = readdirSync('migrations')
  .filter((n) => n.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: readFileSync('migrations/' + name, 'utf8') }));
function fixture(t: any) {
  const store = localCRMDatabase(':memory:', migrations);
  t.after(() => store.close());
  const env = { CRM_DB: store.database, SCAN_LIMIT: { limit: async () => ({ success: true }) }, SESSION_SECRET: 'native-crm-test-session' };
  const request = async (url: string, method = 'GET', body?: unknown, origin?: string) => {
    const response = await nativeCRMResponse(
      new Request('https://example.com/api/crm/' + url, {
        method,
        headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(origin ? { origin } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      env
    );
    return { status: response.status, data: response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text() };
  };
  return { request, env, db: store.database };
}
const contact = { name: 'CRM Test Contact', phone: '+12025550108', email: 'test@example.com', company: 'Fixture Company' };
const deal = { title: 'Test deal', pipeline_id: 'sales', stage_id: 'sales:new', value: '1234.56' };
test('contacts create, normalize, edit with versions and prevent duplicate phones', async (t) => {
  const { request } = fixture(t);
  const created = await request('contacts', 'POST', contact);
  assert.equal(created.status, 201);
  assert.equal(created.data.phone, contact.phone);
  assert.equal(created.data.version, 1);
  assert.equal((await request('contacts', 'POST', contact)).status, 409);
  const edited = await request('contacts/' + created.data.id, 'PATCH', { version: 1, company: 'Updated' });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.version, 2);
  assert.equal(edited.data.company, 'Updated');
  assert.equal((await request('contacts/' + created.data.id, 'PATCH', { version: 1, name: 'Stale' })).status, 409);
  assert.equal((await request('contacts/' + created.data.id, 'DELETE', { version: 1 })).status, 409);
  assert.equal((await request('contacts/' + created.data.id, 'DELETE', { version: 2 })).status, 200);
  assert.equal((await request('contacts/' + created.data.id)).status, 404);
});
test('contact fields reject invalid email, number, source and missing names', async (t) => {
  const { request } = fixture(t);
  for (const bad of [{ name: '' }, { ...contact, email: 'bad' }, { ...contact, phone: '123' }, { ...contact, source_url: 'javascript:alert(1)' }, { ...contact, status: 'unknown' }])
    assert.equal((await request('contacts', 'POST', bad)).status, 400);
  assert.equal((await request('contacts')).data.total, 0);
});
test('bulk import skips phone duplicates, permits empty optional fields and validates the whole batch', async (t) => {
  const { request } = fixture(t);
  const imported = await request('import', 'POST', { contacts: [contact, contact, { name: 'Email only', phone: '', status: '' }] });
  assert.equal(imported.status, 200);
  assert.equal(imported.data.inserted, 2);
  assert.equal(imported.data.duplicates, 1);
  assert.equal((await request('contacts')).data.total, 2);
  assert.equal((await request('import', 'POST', { contacts: [{ name: 'Should not save' }, { name: '' }] })).status, 400);
  assert.equal((await request('contacts')).data.total, 2);
  assert.equal((await request('import', 'POST', { contacts: Array.from({ length: 101 }, () => contact) })).status, 400);
});
test('search, status filtering, pagination and safe CSV export are functional', async (t) => {
  const { request } = fixture(t);
  await request('contacts', 'POST', { ...contact, company: '=SUM(1,2)' });
  await request('contacts', 'POST', { name: 'Second contact', status: 'customer' });
  assert.equal((await request('contacts?search=Fixture')).data.total, 0);
  assert.equal((await request('contacts?search=CRM%20Test')).data.total, 1);
  assert.equal((await request('contacts?status=customer')).data.total, 1);
  assert.equal((await request('contacts?search=%27%20OR%201%3D1')).data.total, 0);
  assert.equal((await request('contacts?limit=1&page=2')).data.items.length, 1);
  assert.equal((await request('contacts?limit=10000')).status, 400);
  const exported = await request('contacts/export');
  assert.equal(exported.status, 200);
  assert.match(exported.data, /\t=SUM/);
  assert.match(exported.data, /\t\+12025550108/);
});
test('deals preserve exact cents, move stages and produce activity events', async (t) => {
  const { request } = fixture(t);
  const c = await request('contacts', 'POST', contact);
  const created = await request('deals', 'POST', { ...deal, contact_id: c.data.id });
  assert.equal(created.status, 201);
  assert.equal(created.data.value_minor, 123456);
  const moved = await request('deals/' + created.data.id, 'PATCH', { version: 1, stage_id: 'sales:won' });
  assert.equal(moved.status, 200);
  assert.equal(moved.data.version, 2);
  assert.equal((await request('dashboard')).data.deals.won, 1);
  assert.ok((await request('activity')).data.items.some((e: any) => e.summary.includes('moved to Won')));
  assert.equal((await request('deals/' + created.data.id, 'PATCH', { version: 1, stage_id: 'sales:lost' })).status, 409);
});
test('pipelines validate stages, currencies, values and protected deletion', async (t) => {
  const { request } = fixture(t);
  const p = await request('pipelines', 'POST', { name: 'Partnerships', currency: 'AED' });
  assert.equal(p.status, 201);
  const pipelines = (await request('pipelines')).data.items;
  const target = pipelines.find((row: any) => row.id === p.data.id);
  assert.equal(target.stages.length, 5);
  for (const bad of [
    { ...deal, stage_id: target.stages[0].id },
    { ...deal, value: '-1' },
    { ...deal, value: '12.345' },
  ])
    assert.equal((await request('deals', 'POST', bad)).status, 400);
  await request('deals', 'POST', { ...deal, pipeline_id: p.data.id, stage_id: target.stages[0].id });
  assert.equal((await request('pipelines/' + p.data.id, 'PATCH', { name: 'New name', currency: 'USD' })).status, 409);
  assert.equal((await request('pipelines/' + p.data.id, 'DELETE', {})).status, 409);
  assert.equal((await request('pipelines', 'POST', { name: 'Invalid', currency: 'XYZ' })).status, 400);
});
test('dashboard never combines different currencies into a misleading total', async (t) => {
  const { request } = fixture(t);
  await request('deals', 'POST', { ...deal, value: '100.01' });
  const p = await request('pipelines', 'POST', { name: 'UAE', currency: 'AED' });
  const target = (await request('pipelines')).data.items.find((p1: any) => p1.id === p.data.id);
  await request('deals', 'POST', { ...deal, pipeline_id: p.data.id, stage_id: target.stages[0].id, value: '200.02' });
  const values = (await request('dashboard')).data.pipelineValues;
  assert.equal(values.find((v: any) => v.currency === 'USD').value_minor, 10001);
  assert.equal(values.find((v: any) => v.currency === 'AED').value_minor, 20002);
});
test('tasks support due dates, priorities, completion and reopen', async (t) => {
  const { request } = fixture(t);
  assert.equal((await request('tasks', 'POST', { title: 'Bad date', due_date: '2026-02-30' })).status, 400);
  const created = await request('tasks', 'POST', { title: 'Follow up', due_date: '2020-01-01', priority: 'high' });
  assert.equal(created.status, 201);
  assert.equal((await request('tasks?overdue=true')).data.total, 1);
  const done = await request('tasks/' + created.data.id, 'PATCH', { status: 'done', version: 1 });
  assert.equal(done.data.status, 'done');
  assert.equal((await request('dashboard')).data.tasks.overdue, 0);
  assert.equal((await request('tasks/' + created.data.id, 'PATCH', { status: 'open', version: 2 })).data.status, 'open');
});
test('notes can be added, edited, removed and require exactly one existing parent', async (t) => {
  const { request } = fixture(t);
  const c = await request('contacts', 'POST', contact);
  assert.equal((await request('notes', 'POST', { body: 'Orphan' })).status, 400);
  const note = await request('notes', 'POST', { contact_id: c.data.id, body: 'First note' });
  assert.equal(note.status, 201);
  assert.equal((await request('notes/' + note.data.id, 'PATCH', { body: 'Updated note', version: 1 })).data.version, 2);
  assert.equal((await request('notes?contact_id=' + c.data.id)).data.items[0].body, 'Updated note');
  assert.equal((await request('notes/' + note.data.id, 'PATCH', { body: 'Stale', version: 1 })).status, 409);
  assert.equal((await request('notes/' + note.data.id, 'DELETE', { version: 2 })).status, 200);
  assert.equal((await request('notes?contact_id=' + c.data.id)).data.items.length, 0);
});
test('contact deletion removes notes but retains linked deals and tasks', async (t) => {
  const { request } = fixture(t);
  const c = await request('contacts', 'POST', contact);
  const d = await request('deals', 'POST', { ...deal, contact_id: c.data.id });
  const task = await request('tasks', 'POST', { title: 'Linked task', deal_id: d.data.id });
  await request('notes', 'POST', { contact_id: c.data.id, body: 'Private context' });
  assert.equal((await request('contacts/' + c.data.id, 'DELETE', { version: 1 })).status, 200);
  assert.equal((await request('deals/' + d.data.id)).data.contact_id, null);
  assert.equal((await request('tasks/' + task.data.id)).data.contact_id, null);
  assert.equal((await request('notes?contact_id=' + c.data.id)).data.items.length, 0);
});
test('tasks reject contacts that conflict with their linked deal', async (t) => {
  const { request } = fixture(t);
  const a = await request('contacts', 'POST', contact),
    b = await request('contacts', 'POST', { name: 'Other' });
  const d = await request('deals', 'POST', { ...deal, contact_id: a.data.id });
  assert.equal((await request('tasks', 'POST', { title: 'Mismatch', contact_id: b.data.id, deal_id: d.data.id })).status, 400);
});
test('writes reject cross-origin requests and locked sessions cannot read the CRM', async (t) => {
  const { request, env } = fixture(t);
  assert.equal((await request('contacts', 'POST', contact, 'https://untrusted.example')).status, 403);
  const app = createApp();
  assert.equal((await app.fetch(new Request('https://example.com/api/crm/contacts'), env, {})).status, 401);
  const token = await issueSession(env);
  assert.equal((await app.fetch(new Request('https://example.com/api/crm/contacts', { headers: { cookie: 'pulse_session=' + token } }), env, {})).status, 200);
});
test('database survives reopening and migrations do not run twice', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'leadpulse-crm-test-'));
  try {
    const filename = path.join(dir, 'crm.sqlite');
    const first = localCRMDatabase(filename, migrations);
    await first.database.prepare('INSERT INTO crm_contacts(id,name,created_at,updated_at) VALUES(?,?,?,?)').bind('persistent', 'Saved contact', new Date().toISOString(), new Date().toISOString()).run();
    first.close();
    const second = localCRMDatabase(filename, migrations);
    assert.equal((await second.database.prepare('SELECT name FROM crm_contacts WHERE id=?').bind('persistent').first<any>()).name, 'Saved contact');
    second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

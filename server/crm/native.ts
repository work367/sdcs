import type { D1Database } from '@cloudflare/workers-types';
import { json, boundedText } from '../pinGate.js';
import { normalizePhone } from '../engine/contactExtractor.js';
export type CRMEnv = { CRM_DB?: D1Database; SCAN_LIMIT?: { limit(input: { key: string }): Promise<{ success: boolean }> } };
class Problem extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}
const now = () => new Date().toISOString();
const text = (value: unknown, max = 200) =>
  String(value ?? '')
    .trim()
    .slice(0, max);
const required = (value: unknown, label: string, max = 200) => {
  const result = text(value, max);
  if (!result) throw new Problem(label + ' is required.');
  return result;
};
const oneOf = (value: unknown, values: string[], fallback: string) => {
  const selected = String(value === undefined || value === null || value === '' ? fallback : value);
  if (!values.includes(selected)) throw new Problem('Invalid option: ' + selected);
  return selected;
};
const date = (value: unknown) => {
  if (!value) return null;
  const v = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v + 'T00:00:00Z')) || new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) !== v) throw new Problem('Use a valid calendar date.');
  return v;
};
const money = (value: unknown) => {
  const v = String(value ?? '0');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(v) || Number(v) > 1000000000) throw new Problem('Deal value must be between 0 and 1 billion, with at most two decimals.');
  const [whole, fraction = ''] = v.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
};
const currencies = ['USD', 'AED', 'EUR', 'GBP', 'INR', 'PKR', 'PHP', 'SAR', 'AUD', 'CAD'];
const contactFields = ['name', 'phone', 'email', 'company', 'country', 'city', 'status', 'owner', 'tags', 'source_url', 'evidence'];
function contactData(input: any) {
  const name = required(input.name, 'Contact name'),
    country = text(input.country, 100);
  let phone: string | null = null;
  if (input.phone) {
    phone = normalizePhone(text(input.phone, 40), country).phone;
    if (!phone) throw new Problem('Enter a valid phone number with country code.');
  }
  const email = text(input.email, 254);
  if (email && !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)) throw new Problem('Enter a valid email address.');
  const source_url = text(input.source_url, 2048);
  if (source_url) {
    let url: URL;
    try {
      url = new URL(source_url);
    } catch {
      throw new Problem('Source must be a valid HTTP or HTTPS URL.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Problem('Source must be a public HTTP or HTTPS URL.');
  }
  return {
    name,
    phone,
    email,
    company: text(input.company),
    country,
    city: text(input.city, 100),
    status: oneOf(input.status, ['lead', 'qualified', 'customer', 'inactive'], 'lead'),
    owner: text(input.owner, 120),
    tags: text(input.tags, 300),
    source_url,
    evidence: text(input.evidence || 'Manual entry', 500),
  };
}
function pageParams(url: URL) {
  const page = Number(url.searchParams.get('page') || 1),
    limit = Number(url.searchParams.get('limit') || 50);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Problem('Invalid pagination.');
  return { page, limit, offset: (page - 1) * limit };
}
async function existing(db: D1Database, table: string, id: string) {
  const row = await db.prepare(`SELECT * FROM ${table} WHERE id=?`).bind(id).first<any>();
  if (!row) throw new Problem('Record not found.', 404);
  return row;
}
async function update(db: D1Database, table: string, id: string, input: any, fields: Record<string, unknown>) {
  const version = Number(input.version);
  if (!Number.isInteger(version) || version < 1) throw new Problem('Reload the record before editing.');
  const columns = Object.keys(fields);
  const result = await db
    .prepare(`UPDATE ${table} SET ${columns.map((k) => k + '=?').join(',')},updated_at=?,version=version+1 WHERE id=? AND version=?`)
    .bind(...Object.values(fields), now(), id, version)
    .run();
  if (!result.meta.changes) throw new Problem('This record changed in another session. Reload and try again.', 409);
  return existing(db, table, id);
}
async function remove(db: D1Database, table: string, id: string, version: unknown) {
  if (!Number.isInteger(Number(version)) || Number(version) < 1) throw new Problem('Reload the record before deleting.');
  const result = await db.prepare(`DELETE FROM ${table} WHERE id=? AND version=?`).bind(id, Number(version)).run();
  if (!result.meta.changes) throw new Problem('Record changed or was already removed. Reload and try again.', 409);
  return json({ success: true });
}
function contactQuery(url: URL) {
  const terms: string[] = [],
    params: unknown[] = [];
  const q = text(url.searchParams.get('search'), 200).toLowerCase(),
    status = url.searchParams.get('status');
  if (q) {
    terms.push("instr(lower(name||' '||coalesce(phone,'')||' '||email||' '||company||' '||tags),?)>0");
    params.push(q);
  }
  if (status) {
    oneOf(status, ['lead', 'qualified', 'customer', 'inactive'], 'lead');
    terms.push('status=?');
    params.push(status);
  }
  return { where: terms.length ? ' WHERE ' + terms.join(' AND ') : '', params };
}
function csv(rows: any[]) {
  const columns = ['name', 'phone', 'email', 'company', 'country', 'city', 'status', 'owner', 'tags', 'source_url', 'evidence'];
  const escape = (value: unknown) =>
    '"' +
    String(value ?? '')
      .replace(/^([=+@-])/, '\t$1')
      .replace(/"/g, '""') +
    '"';
  return '\uFEFF' + [columns, ...rows.map((r) => columns.map((c) => r[c]))].map((r) => r.map(escape).join(',')).join('\r\n');
}
export async function nativeCRMResponse(request: Request, env: CRMEnv) {
  try {
    if (!env.CRM_DB) return json({ error: 'The CRM database is not configured.' }, 503);
    const db = env.CRM_DB,
      url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/crm\/?/, '').replace(/\/$/, '');
    const [resource, id] = path.split('/');
    const method = request.method;
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method)) return json({ error: 'Method not allowed.' }, 405);
    let data: any = {};
    if (method !== 'GET') {
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return json({ error: 'Invalid origin.' }, 403);
      if (!env.SCAN_LIMIT || !(await env.SCAN_LIMIT.limit({ key: 'crm:' + request.headers.get('cf-connecting-ip') })).success)
        return json({ error: 'Please wait a minute before retrying.' }, 429, { 'Retry-After': '60' });
      if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON required.' }, 415);
      try {
        data = JSON.parse(await boundedText(request.body, resource === 'import' ? 512000 : 20000));
      } catch {
        throw new Problem('Invalid or oversized request.');
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Problem('Invalid request.');
    }
    if (resource === 'dashboard' && method === 'GET') {
      const today = now().slice(0, 10);
      const result = await db.batch([
        db.prepare("SELECT count(*) total,sum(status='lead') leads,sum(status='customer') customers FROM crm_contacts"),
        db.prepare("SELECT count(*) total,sum(s.status='open') open,sum(s.status='won') won,sum(s.status='lost') lost FROM crm_deals d JOIN crm_stages s ON s.id=d.stage_id"),
        db.prepare("SELECT count(*) total,sum(status='open') open,sum(status='done') done,sum(status='open' AND due_date<?) overdue FROM crm_tasks").bind(today),
        db.prepare(
          "SELECT p.currency,sum(d.value_minor) value_minor,sum(d.value_minor*s.probability/100.0) weighted_minor FROM crm_deals d JOIN crm_stages s ON s.id=d.stage_id JOIN crm_pipelines p ON p.id=d.pipeline_id WHERE s.status='open' GROUP BY p.currency"
        ),
        db.prepare('SELECT * FROM crm_events ORDER BY id DESC LIMIT 8'),
      ]);
      return json({ contacts: result[0].results[0], deals: result[1].results[0], tasks: result[2].results[0], pipelineValues: result[3].results, activity: result[4].results });
    }
    if (resource === 'pipelines') {
      if (method === 'GET') {
        const [pipelines, stages] = await db.batch([db.prepare('SELECT * FROM crm_pipelines ORDER BY created_at,id'), db.prepare('SELECT * FROM crm_stages ORDER BY position')]);
        return json({ items: pipelines.results.map((p: any) => ({ ...p, stages: stages.results.filter((s: any) => s.pipeline_id === p.id) })), currencies });
      }
      if (method === 'POST') {
        const pipelineId = crypto.randomUUID(),
          name = required(data.name, 'Pipeline name', 100),
          currency = oneOf(data.currency, currencies, 'USD');
        const statements = [db.prepare('INSERT INTO crm_pipelines(id,name,currency,created_at) VALUES(?,?,?,?)').bind(pipelineId, name, currency, now())];
        for (const [position, stage] of ['New', 'Qualified', 'Proposal', 'Won', 'Lost'].entries())
          statements.push(
            db
              .prepare('INSERT INTO crm_stages(id,pipeline_id,name,position,probability,status) VALUES(?,?,?,?,?,?)')
              .bind(pipelineId + ':' + position, pipelineId, stage, position, [10, 35, 65, 100, 0][position], position === 3 ? 'won' : position === 4 ? 'lost' : 'open')
          );
        await db.batch(statements);
        return json({ id: pipelineId, name, currency }, 201);
      }
      if (method === 'PATCH' && id) {
        const old = await existing(db, 'crm_pipelines', id);
        const currency = oneOf(data.currency, currencies, old.currency);
        const count = await db.prepare('SELECT count(*) n FROM crm_deals WHERE pipeline_id=?').bind(id).first<any>();
        if (count.n && currency !== old.currency) throw new Problem('Currency cannot change while a pipeline contains deals.', 409);
        await db
          .prepare('UPDATE crm_pipelines SET name=?,currency=? WHERE id=?')
          .bind(required(data.name, 'Pipeline name', 100), currency, id)
          .run();
        return json(await existing(db, 'crm_pipelines', id));
      }
      if (method === 'DELETE' && id) {
        const row = await db.prepare('SELECT count(*) n FROM crm_deals WHERE pipeline_id=?').bind(id).first<any>();
        if (row.n) throw new Problem('Move or remove this pipeline’s deals first.', 409);
        const count = await db.prepare('SELECT count(*) n FROM crm_pipelines').first<any>();
        if (count.n <= 1) throw new Problem('Keep at least one pipeline.', 409);
        await db.prepare('DELETE FROM crm_pipelines WHERE id=?').bind(id).run();
        return json({ success: true });
      }
    }
    if (resource === 'contacts') {
      if (method === 'GET' && id === 'export') {
        const { where, params } = contactQuery(url);
        const result = await db
          .prepare('SELECT * FROM crm_contacts' + where + ' ORDER BY name LIMIT 10001')
          .bind(...params)
          .all();
        if (result.results.length > 10000) throw new Problem('Narrow the filters to export at most 10,000 contacts.');
        return new Response(csv(result.results), {
          headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename=leadpulse-crm-contacts.csv', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
        });
      }
      if (method === 'GET' && id) return json(await existing(db, 'crm_contacts', id));
      if (method === 'GET') {
        const { where, params } = contactQuery(url),
          { page, limit, offset } = pageParams(url);
        const result = await db.batch([
          db.prepare('SELECT count(*) n FROM crm_contacts' + where).bind(...params),
          db.prepare('SELECT * FROM crm_contacts' + where + ' ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?').bind(...params, limit, offset),
        ]);
        return json({ items: result[1].results, total: (result[0].results[0] as any).n, page, limit });
      }
      if (method === 'POST') {
        const contact = contactData(data),
          contactId = crypto.randomUUID(),
          time = now();
        await db
          .prepare('INSERT INTO crm_contacts(id,' + contactFields.join(',') + ',created_at,updated_at) VALUES(' + Array(14).fill('?').join(',') + ')')
          .bind(contactId, ...contactFields.map((f) => (contact as Record<string, unknown>)[f]), time, time)
          .run();
        return json(await existing(db, 'crm_contacts', contactId), 201);
      }
      if (method === 'PATCH' && id) {
        const old = await existing(db, 'crm_contacts', id);
        return json(await update(db, 'crm_contacts', id, data, contactData({ ...old, ...data })));
      }
      if (method === 'DELETE' && id) return await remove(db, 'crm_contacts', id, data.version);
    }
    if (resource === 'import' && method === 'POST') {
      if (!Array.isArray(data.contacts) || !data.contacts.length || data.contacts.length > 100) throw new Problem('Import between 1 and 100 contacts per batch.');
      const contacts = data.contacts.map(contactData),
        time = now();
      const result = await db.batch(
        contacts.map((contact: Record<string, unknown>) =>
          db
            .prepare('INSERT INTO crm_contacts(id,' + contactFields.join(',') + ',created_at,updated_at) VALUES(' + Array(14).fill('?').join(',') + ') ON CONFLICT(phone) DO NOTHING')
            .bind(crypto.randomUUID(), ...contactFields.map((f) => (contact as Record<string, unknown>)[f]), time, time)
        )
      );
      const inserted = result.reduce((n, r) => n + (r.meta.changes || 0), 0);
      return json({ inserted, duplicates: contacts.length - inserted });
    }
    if (resource === 'deals') {
      if (method === 'GET' && id) return json(await existing(db, 'crm_deals', id));
      if (method === 'GET') {
        const { page, limit, offset } = pageParams(url),
          pipeline = url.searchParams.get('pipeline_id'),
          contact = url.searchParams.get('contact_id');
        const terms: string[] = [],
          params: unknown[] = [];
        if (pipeline) {
          terms.push('d.pipeline_id=?');
          params.push(pipeline);
        }
        if (contact) {
          terms.push('d.contact_id=?');
          params.push(contact);
        }
        const search = text(url.searchParams.get('search'), 200).toLowerCase();
        if (search) {
          terms.push('instr(lower(d.title),?)>0');
          params.push(search);
        }
        const where = terms.length ? ' WHERE ' + terms.join(' AND ') : '';
        const result = await db.batch([
          db.prepare('SELECT count(*) n FROM crm_deals d' + where).bind(...params),
          db
            .prepare(
              'SELECT d.*,c.name contact_name,p.currency,s.name stage_name,s.status stage_status FROM crm_deals d LEFT JOIN crm_contacts c ON c.id=d.contact_id JOIN crm_pipelines p ON p.id=d.pipeline_id JOIN crm_stages s ON s.id=d.stage_id' +
                where +
                ' ORDER BY d.updated_at DESC,d.id DESC LIMIT ? OFFSET ?'
            )
            .bind(...params, limit, offset),
        ]);
        return json({ items: result[1].results, total: (result[0].results[0] as any).n, page, limit });
      }
      if (method === 'POST' || (method === 'PATCH' && id)) {
        const old = method === 'PATCH' ? await existing(db, 'crm_deals', id) : {};
        const input = { ...old, ...data };
        const stage = await existing(db, 'crm_stages', required(input.stage_id, 'Deal stage', 100));
        if (input.pipeline_id !== stage.pipeline_id) throw new Problem('Choose a stage from the selected pipeline.');
        const contact = input.contact_id || null;
        if (contact) await existing(db, 'crm_contacts', contact);
        const fields = {
          title: required(input.title, 'Deal title'),
          contact_id: contact,
          pipeline_id: stage.pipeline_id,
          stage_id: stage.id,
          value_minor: data.value !== undefined ? money(data.value) : old.value_minor || 0,
          expected_close: date(input.expected_close),
          owner: text(input.owner, 120),
        };
        if (method === 'PATCH') return json(await update(db, 'crm_deals', id, data, fields));
        const dealId = crypto.randomUUID(),
          time = now();
        await db
          .prepare('INSERT INTO crm_deals(id,' + Object.keys(fields).join(',') + ',created_at,updated_at) VALUES(' + Array(10).fill('?').join(',') + ')')
          .bind(dealId, ...Object.values(fields), time, time)
          .run();
        return json(await existing(db, 'crm_deals', dealId), 201);
      }
      if (method === 'DELETE' && id) return await remove(db, 'crm_deals', id, data.version);
    }
    if (resource === 'tasks') {
      if (method === 'GET' && id) return json(await existing(db, 'crm_tasks', id));
      if (method === 'GET') {
        const { page, limit, offset } = pageParams(url);
        const terms: string[] = [],
          params: unknown[] = [];
        for (const key of ['status', 'contact_id', 'deal_id']) {
          const value = url.searchParams.get(key);
          if (value) {
            terms.push('t.' + key + '=?');
            params.push(value);
          }
        }
        if (url.searchParams.get('overdue') === 'true') {
          terms.push("t.status='open' AND t.due_date<?");
          params.push(now().slice(0, 10));
        }
        const where = terms.length ? ' WHERE ' + terms.join(' AND ') : '';
        const result = await db.batch([
          db.prepare('SELECT count(*) n FROM crm_tasks t' + where).bind(...params),
          db
            .prepare(
              'SELECT t.*,c.name contact_name,d.title deal_title FROM crm_tasks t LEFT JOIN crm_contacts c ON c.id=t.contact_id LEFT JOIN crm_deals d ON d.id=t.deal_id' +
                where +
                ' ORDER BY t.status ASC,t.due_date IS NULL,t.due_date,t.created_at DESC LIMIT ? OFFSET ?'
            )
            .bind(...params, limit, offset),
        ]);
        return json({ items: result[1].results, total: (result[0].results[0] as any).n, page, limit });
      }
      if (method === 'POST' || (method === 'PATCH' && id)) {
        const old = method === 'PATCH' ? await existing(db, 'crm_tasks', id) : {},
          input = { ...old, ...data };
        let contact = input.contact_id || null;
        const deal = input.deal_id || null;
        if (deal) {
          const row = await existing(db, 'crm_deals', deal);
          if (contact && row.contact_id && contact !== row.contact_id) throw new Problem('Task contact does not match the deal.');
          contact = contact || row.contact_id;
        }
        if (contact) await existing(db, 'crm_contacts', contact);
        const fields = {
          title: required(input.title, 'Task title'),
          contact_id: contact,
          deal_id: deal,
          due_date: date(input.due_date),
          priority: oneOf(input.priority, ['low', 'normal', 'high'], 'normal'),
          status: oneOf(input.status, ['open', 'done'], 'open'),
          assignee: text(input.assignee, 120),
        };
        if (method === 'PATCH') return json(await update(db, 'crm_tasks', id, data, fields));
        const taskId = crypto.randomUUID(),
          time = now();
        await db
          .prepare('INSERT INTO crm_tasks(id,' + Object.keys(fields).join(',') + ',created_at,updated_at) VALUES(' + Array(10).fill('?').join(',') + ')')
          .bind(taskId, ...Object.values(fields), time, time)
          .run();
        return json(await existing(db, 'crm_tasks', taskId), 201);
      }
      if (method === 'DELETE' && id) return await remove(db, 'crm_tasks', id, data.version);
    }
    if (resource === 'notes') {
      if (method === 'GET') {
        const contact = url.searchParams.get('contact_id'),
          deal = url.searchParams.get('deal_id');
        if (Boolean(contact) === Boolean(deal)) throw new Problem('Select a contact or deal.');
        const field = contact ? 'contact_id' : 'deal_id';
        const result = await db
          .prepare('SELECT * FROM crm_notes WHERE ' + field + '=? ORDER BY created_at DESC,id DESC LIMIT 100')
          .bind(contact || deal)
          .all();
        return json({ items: result.results });
      }
      if (method === 'POST') {
        if (Boolean(data.contact_id) === Boolean(data.deal_id)) throw new Problem('Select a contact or deal.');
        const field = data.contact_id ? 'contact_id' : 'deal_id';
        await existing(db, data.contact_id ? 'crm_contacts' : 'crm_deals', data[field]);
        const noteId = crypto.randomUUID();
        await db
          .prepare('INSERT INTO crm_notes(id,contact_id,deal_id,body,created_at,updated_at) VALUES(?,?,?,?,?,?)')
          .bind(noteId, data.contact_id || null, data.deal_id || null, required(data.body, 'Note', 4000), now(), now())
          .run();
        return json(await existing(db, 'crm_notes', noteId), 201);
      }
      if (method === 'PATCH' && id) {
        await existing(db, 'crm_notes', id);
        return json(await update(db, 'crm_notes', id, data, { body: required(data.body, 'Note', 4000) }));
      }
      if (method === 'DELETE' && id) return await remove(db, 'crm_notes', id, data.version);
    }
    if (resource === 'activity' && method === 'GET') {
      const before = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
      if (!Number.isSafeInteger(before) || before < 1) throw new Problem('Invalid activity cursor.');
      const result = await db.prepare('SELECT * FROM crm_events WHERE id<? ORDER BY id DESC LIMIT 50').bind(before).all<any>();
      return json({ items: result.results, next: result.results.length === 50 ? result.results.at(-1).id : null });
    }
    return json({ error: 'CRM route not found.' }, 404);
  } catch (error: any) {
    if (error instanceof Problem) return json({ error: error.message }, error.status);
    if (/UNIQUE constraint failed: crm_contacts.phone/.test(error.message || '')) return json({ error: 'A CRM contact with this phone number already exists.' }, 409);
    console.error(JSON.stringify({ event: 'crm_request_failed', message: String(error.message).slice(0, 200) }));
    return json({ error: 'CRM request failed. Please retry.' }, 500);
  }
}

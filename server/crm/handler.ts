import records from './data.json' with { type: 'json' };
import { json } from '../pinGate.js';
export function crmResponse(request: Request) {
  const url = new URL(request.url);
  const base = '/api/v1/crm-comparison/';
  if (!url.pathname.startsWith(base)) return json({ detail: 'Not found.' }, 404);
  if (!['GET', 'HEAD'].includes(request.method)) return json({ detail: 'This comparison API is read-only.' }, 405, { Allow: 'GET, HEAD' });
  const action = decodeURIComponent(url.pathname.slice(base.length).replace(/\/$/, ''));
  if (action === 'categories') return json({ categories: [...new Set(records.map((r) => r.category))].sort() });
  const actions = ['', 'popular', 'free_tier', 'whatsapp_supported'];
  if (!actions.includes(action)) {
    const record = records.find((r) => r.id === action);
    return record ? json({ ...record, data_status: 'USER_SUPPLIED_UNVERIFIED' }) : json({ detail: 'Not found.' }, 404);
  }
  let rows = records.filter((r) => (action !== 'popular' || r.is_popular) && (action !== 'free_tier' || r.has_free_tier) && (action !== 'whatsapp_supported' || r.supports_whatsapp));
  for (const field of ['category', 'pricing_model'] as const) {
    const value = url.searchParams.get(field);
    if (value) rows = rows.filter((r) => r[field] === value);
  }
  for (const field of ['is_popular', 'has_free_tier', 'supports_whatsapp'] as const) {
    const value = url.searchParams.get(field);
    if (value) {
      if (!['true', 'false', '1', '0'].includes(value.toLowerCase())) return json({ detail: 'Invalid boolean filter: ' + field }, 400);
      rows = rows.filter((r) => r[field] === (value === '1' || value.toLowerCase() === 'true'));
    }
  }
  const search = (url.searchParams.get('search') || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (search.length) rows = rows.filter((r) => search.every((term) => (r.crm_name + ' ' + r.best_for).toLowerCase().includes(term)));
  const order = url.searchParams.get('ordering') || 'crm_name',
    field = order.replace(/^-/, '') === 'category' ? 'category' : 'crm_name';
  rows = [...rows].sort((a, b) => {
    const compare = a[field].localeCompare(b[field]);
    return order.startsWith('-') ? -compare : compare;
  });
  const count = rows.length,
    page = Number(url.searchParams.get('page') || 1),
    pageCount = Math.max(1, Math.ceil(count / 10));
  if (!Number.isInteger(page) || page < 1 || page > pageCount) return json({ detail: 'Invalid page.' }, 404);
  const link = (number: number) => {
    const next = new URL(url);
    next.searchParams.set('page', String(number));
    return next.href;
  };
  return json({ count, next: page < pageCount ? link(page + 1) : null, previous: page > 1 ? link(page - 1) : null, results: rows.slice((page - 1) * 10, page * 10), data_status: 'USER_SUPPLIED_UNVERIFIED' });
}

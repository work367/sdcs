export type CRMContact = {
  id: string;
  name: string;
  phone: string | null;
  email: string;
  company: string;
  country: string;
  city: string;
  status: string;
  owner: string;
  tags: string;
  source_url: string;
  evidence: string;
  version: number;
  created_at: string;
  updated_at: string;
};
export type Stage = { id: string; name: string; position: number; probability: number; status: 'open' | 'won' | 'lost' };
export type Pipeline = { id: string; name: string; currency: string; stages: Stage[] };
export type Deal = {
  id: string;
  title: string;
  contact_id: string | null;
  contact_name?: string;
  pipeline_id: string;
  stage_id: string;
  stage_name?: string;
  stage_status?: string;
  currency?: string;
  value_minor: number;
  expected_close: string | null;
  owner: string;
  version: number;
  created_at: string;
  updated_at: string;
};
export type Task = {
  id: string;
  title: string;
  contact_id: string | null;
  contact_name?: string;
  deal_id: string | null;
  deal_title?: string;
  due_date: string | null;
  priority: string;
  status: string;
  assignee: string;
  version: number;
};
export type Note = { id: string; contact_id: string | null; deal_id: string | null; body: string; version: number; created_at: string; updated_at: string };
export type Activity = { id: number; entity_type: string; entity_id: string; contact_id: string | null; summary: string; created_at: string };
export type List<T> = { items: T[]; total: number; page: number; limit: number };
export type Dashboard = {
  contacts: { total: number; leads: number; customers: number };
  deals: { total: number; open: number; won: number; lost: number };
  tasks: { total: number; open: number; done: number; overdue: number };
  pipelineValues: { currency: string; value_minor: number; weighted_minor: number }[];
  activity: Activity[];
};
export type Client = <T = any>(path: string, options?: { method?: string; body?: unknown; signal?: AbortSignal }) => Promise<T>;
export function crmClient(onLock: () => void): Client {
  return async (path, options = {}) => {
    const response = await fetch('/api/crm/' + path, {
      method: options.method || 'GET',
      signal: options.signal,
      ...(options.body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : {}),
    });
    const data = await response.json();
    if (response.status === 401) onLock();
    if (!response.ok) throw Error(data.error || 'The CRM request failed.');
    return data;
  };
}
export const moneyLabel = (minor: number, currency = 'USD') => new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 2 }).format((minor || 0) / 100);
export const inputClass = 'w-full mt-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100';
export const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold hover:border-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed';
export const primaryClass = buttonClass + ' !bg-cyan-500 !border-cyan-500 text-slate-950 hover:!bg-cyan-400';
export const prettyDate = (value: string | null) => (value ? new Date(value.length === 10 ? value + 'T12:00:00' : value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date');

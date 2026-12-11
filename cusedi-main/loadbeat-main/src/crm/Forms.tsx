import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Client, CRMContact, Deal, Task, Pipeline, List } from './client';
import { inputClass, primaryClass } from './client';
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLElement | null>(null);
  const label = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key === 'Tab') {
        const items = [...(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]') || [])].filter(
          (el) => el.offsetParent !== null
        );
        const first = items[0],
          last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    if (!panel.current?.contains(document.activeElement)) (panel.current?.querySelector('input,textarea,select,button') as HTMLElement)?.focus();
    document.addEventListener('keydown', handler);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', handler);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-sm flex justify-center items-start overflow-y-auto p-4 sm:p-8"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section ref={panel} role="dialog" aria-modal="true" aria-labelledby={label} className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl my-auto p-6 sm:p-8">
        <button className="absolute top-5 right-5 text-slate-400 hover:text-slate-800" aria-label="Close dialog" onClick={onClose}>
          <X size={20} />
        </button>
        <h2 id={label} className="text-xl font-extrabold pr-8 mb-6">
          {title}
        </h2>
        {children}
      </section>
    </div>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs font-semibold text-slate-600">
      {label}
      {children}
    </label>
  );
}
export function RecordPicker({ client, kind, value, onChange }: { client: Client; kind: 'contacts' | 'deals'; value: string; onChange: (value: string) => void }) {
  const [query, setQuery] = useState(''),
    [options, setOptions] = useState<{ id: string; label: string }[]>([]),
    [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      Promise.all([
        client<List<CRMContact | Deal>>(kind + '?limit=20&search=' + encodeURIComponent(query), { signal: controller.signal }),
        value ? client<CRMContact | Deal>(kind + '/' + encodeURIComponent(value), { signal: controller.signal }) : Promise.resolve(null),
      ])
        .then(([list, selected]) => {
          const all = [...(selected ? [selected] : []), ...list.items];
          setOptions([...new Map(all.map((row) => [row.id, { id: row.id, label: 'name' in row ? row.name : row.title }])).values()]);
          setError('');
        })
        .catch((e) => {
          if (e.name !== 'AbortError') setError(e.message);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [client, kind, query, value]);
  return (
    <div>
      <input className={inputClass} aria-label={'Search ' + kind + ' to link'} type="search" placeholder={'Search ' + kind + '…'} value={query} onChange={(e) => setQuery(e.target.value)} />
      <select className={inputClass} aria-label={'Linked ' + (kind === 'contacts' ? 'contact' : 'deal')} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">No linked {kind === 'contacts' ? 'contact' : 'deal'}</option>
        {options.map((row) => (
          <option key={row.id} value={row.id}>
            {row.label}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="text-xs text-rose-600 mt-2">
          {error}
        </p>
      )}
    </div>
  );
}
type Common = { client: Client; onSaved: (record: any) => void };
function useSubmit(client: Client, path: string, method: string, onSaved: (record: any) => void) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const save = async (body: unknown) => {
    setBusy(true);
    setError('');
    try {
      onSaved(await client(path, { method, body }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}
function Submit({ busy, error, label = 'Save' }: { busy: boolean; error: string; label?: string }) {
  return (
    <div className="mt-6">
      <p role="alert" className="text-xs text-rose-700 mb-3">
        {error}
      </p>
      <button className={primaryClass} disabled={busy}>
        {busy ? 'Saving…' : label}
      </button>
    </div>
  );
}
export function ContactForm({ client, initial, onSaved }: { initial?: Partial<CRMContact> } & Common) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    phone: initial?.phone || '',
    email: initial?.email || '',
    company: initial?.company || '',
    country: initial?.country || '',
    city: initial?.city || '',
    status: initial?.status || 'lead',
    owner: initial?.owner || '',
    tags: initial?.tags || '',
    source_url: initial?.source_url || '',
    evidence: initial?.evidence || 'Manual entry',
  });
  const { save, busy, error } = useSubmit(client, 'contacts' + (initial?.id ? '/' + initial.id : ''), initial?.id ? 'PATCH' : 'POST', onSaved);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save({ ...form, version: initial?.version });
      }}
    >
      <div className="grid sm:grid-cols-2 gap-4">
        {[
          ['name', 'Name *'],
          ['company', 'Company'],
          ['phone', 'Phone / WhatsApp'],
          ['email', 'Email'],
          ['country', 'Country'],
          ['city', 'City'],
          ['owner', 'Owner / team label'],
          ['tags', 'Tags, separated by commas'],
        ].map(([key, label]) => (
          <div key={key}>
            <Field label={label}>
              <input
                autoFocus={key === 'name'}
                required={key === 'name'}
                className={inputClass}
                value={(form as any)[key]}
                type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                maxLength={key === 'tags' ? 300 : 200}
                placeholder={key === 'phone' ? '+country code and number' : undefined}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            </Field>
          </div>
        ))}
        <Field label="Contact status">
          <select className={inputClass} value={form.status} onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}>
            {['lead', 'qualified', 'customer', 'inactive'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
        <Field label="Source URL">
          <input className={inputClass} type="url" maxLength={2048} value={form.source_url} onChange={(e) => setForm((prev) => ({ ...prev, source_url: e.target.value }))} />
        </Field>
      </div>
      <p className="text-[10px] leading-5 text-slate-400 mt-4">
        Phone numbers are standardized and unique. A manual phone entry does not verify a WhatsApp account. Owner labels organize this shared workspace; they are not separate user accounts.
      </p>
      <Submit busy={busy} error={error} />
    </form>
  );
}
export function DealForm({ client, initial, pipelines, onSaved }: { initial?: Partial<Deal>; pipelines: Pipeline[] } & Common) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    contact_id: initial?.contact_id || '',
    pipeline_id: initial?.pipeline_id || pipelines[0]?.id || '',
    stage_id: initial?.stage_id || pipelines[0]?.stages[0]?.id || '',
    value: ((initial?.value_minor || 0) / 100).toFixed(2),
    expected_close: initial?.expected_close || '',
    owner: initial?.owner || '',
  });
  const pipeline = pipelines.find((p) => p.id === form.pipeline_id);
  const { save, busy, error } = useSubmit(client, 'deals' + (initial?.id ? '/' + initial.id : ''), initial?.id ? 'PATCH' : 'POST', onSaved);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save({ ...form, version: initial?.version });
      }}
    >
      <Field label="Deal title *">
        <input autoFocus required maxLength={200} className={inputClass} value={form.title} onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field label="Pipeline">
          <select
            required
            className={inputClass}
            value={form.pipeline_id}
            onChange={(e) => {
              const pipeline = pipelines.find((p) => p.id === e.target.value);
              setForm((prev) => ({ ...prev, pipeline_id: e.target.value, stage_id: pipeline?.stages[0]?.id || '' }));
            }}
          >
            {pipelines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.currency}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Stage">
          <select required className={inputClass} value={form.stage_id} onChange={(e) => setForm((prev) => ({ ...prev, stage_id: e.target.value }))}>
            {pipeline?.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={'Value (' + (pipeline?.currency || 'USD') + ')'}>
          <input className={inputClass} type="number" min="0" max="1000000000" step="0.01" required value={form.value} onChange={(e) => setForm((prev) => ({ ...prev, value: e.target.value }))} />
        </Field>
        <Field label="Expected close date">
          <input className={inputClass} type="date" value={form.expected_close} onChange={(e) => setForm((prev) => ({ ...prev, expected_close: e.target.value }))} />
        </Field>
        <Field label="Owner / team label">
          <input className={inputClass} maxLength={120} value={form.owner} onChange={(e) => setForm((prev) => ({ ...prev, owner: e.target.value }))} />
        </Field>
      </div>
      <div className="mt-4">
        <p className="text-xs font-semibold text-slate-600">Link a contact</p>
        <RecordPicker client={client} kind="contacts" value={form.contact_id} onChange={(value) => setForm((prev) => ({ ...prev, contact_id: value }))} />
      </div>
      <Submit busy={busy} error={error} />
    </form>
  );
}
export function TaskForm({ client, initial, onSaved }: { initial?: Partial<Task> } & Common) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    contact_id: initial?.contact_id || '',
    deal_id: initial?.deal_id || '',
    due_date: initial?.due_date || '',
    priority: initial?.priority || 'normal',
    status: initial?.status || 'open',
    assignee: initial?.assignee || '',
  });
  const { save, busy, error } = useSubmit(client, 'tasks' + (initial?.id ? '/' + initial.id : ''), initial?.id ? 'PATCH' : 'POST', onSaved);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save({ ...form, version: initial?.version });
      }}
    >
      <Field label="Task title *">
        <input required autoFocus className={inputClass} maxLength={200} value={form.title} onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field label="Due date">
          <input className={inputClass} type="date" value={form.due_date} onChange={(e) => setForm((prev) => ({ ...prev, due_date: e.target.value }))} />
        </Field>
        <Field label="Priority">
          <select className={inputClass} value={form.priority} onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}>
            {['low', 'normal', 'high'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select className={inputClass} value={form.status} onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}>
            <option value="open">Open</option>
            <option value="done">Done</option>
          </select>
        </Field>
        <Field label="Assignee / team label">
          <input className={inputClass} maxLength={120} value={form.assignee} onChange={(e) => setForm((prev) => ({ ...prev, assignee: e.target.value }))} />
        </Field>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <div>
          <p className="text-xs font-semibold text-slate-600">Link contact</p>
          <RecordPicker client={client} kind="contacts" value={form.contact_id} onChange={(value) => setForm((prev) => ({ ...prev, contact_id: value, deal_id: '' }))} />
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-600">Link deal (optional)</p>
          <RecordPicker client={client} kind="deals" value={form.deal_id} onChange={(value) => setForm((prev) => ({ ...prev, deal_id: value }))} />
        </div>
      </div>
      <Submit busy={busy} error={error} />
    </form>
  );
}
export function PipelineForm({ client, initial, currencies, onSaved }: { initial?: Pipeline; currencies: string[] } & Common) {
  const [name, setName] = useState(initial?.name || ''),
    [currency, setCurrency] = useState(initial?.currency || 'USD');
  const { save, busy, error } = useSubmit(client, 'pipelines' + (initial?.id ? '/' + initial.id : ''), initial?.id ? 'PATCH' : 'POST', onSaved);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save({ name, currency });
      }}
    >
      <Field label="Pipeline name *">
        <input autoFocus required maxLength={100} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="mt-4">
        <Field label="Currency">
          <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>
      <p className="text-xs leading-6 text-slate-400 mt-4">Each pipeline has New, Qualified, Proposal, Won and Lost stages. Currency can change only while the pipeline is empty.</p>
      <Submit busy={busy} error={error} />
    </form>
  );
}

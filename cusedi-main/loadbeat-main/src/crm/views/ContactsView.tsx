import { useEffect, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import type { Client, CRMContact, List } from '../client';
import { inputClass, buttonClass, prettyDate, primaryClass } from '../client';
import { box, Empty, Pager } from './shared';

export function ContactsView({
  client,
  revision,
  onOpen,
  onNew,
  onImport,
  onError,
}: {
  client: Client;
  revision: number;
  onOpen: (id: string) => void;
  onNew: () => void;
  onImport: () => void;
  onError: (s: string) => void;
}) {
  const [query, setQuery] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1),
    [data, setData] = useState<List<CRMContact>>({ items: [], total: 0, page: 1, limit: 50 }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      client<List<CRMContact>>('contacts?' + new URLSearchParams({ search: query, status, page: String(page) }), { signal: controller.signal })
        .then((data) => {
          setData(data);
          setError('');
        })
        .catch((e) => {
          if (e.name !== 'AbortError') setError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [client, revision, query, status, page]);
  const exportContacts = async () => {
    try {
      const r = await fetch('/api/crm/contacts/export?' + new URLSearchParams({ search: query, status }));
      if (!r.ok) {
        const data = await r.json();
        throw Error(data.error || 'Export failed');
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'leadpulse-crm-contacts.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: any) {
      onError(e.message);
    }
  };
  return (
    <section className={box + ' overflow-hidden'}>
      <div className="p-5 flex flex-wrap gap-3 items-center">
        <div className="flex gap-2 items-center border border-slate-200 rounded-xl px-3 flex-1 min-w-[200px]">
          <Search size={15} className="text-slate-400" />
          <input
            type="search"
            aria-label="Search CRM contacts"
            placeholder="Name, phone, company or tags"
            className="outline-none w-full text-xs py-3"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className={inputClass + ' !mt-0 !w-auto !text-xs'}
          aria-label="CRM contact status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {['lead', 'qualified', 'customer', 'inactive'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className={buttonClass} onClick={onImport}>
          Import
        </button>
        <button className={buttonClass} onClick={exportContacts}>
          <Download size={14} />
          Export CSV
        </button>
        <button className={primaryClass} onClick={onNew}>
          <Plus size={14} />
          New contact
        </button>
      </div>
      {error ? (
        <p role="alert" className="p-8 text-rose-700 text-sm">
          {error}
        </p>
      ) : loading ? (
        <p role="status" className="p-12 text-center text-sm text-slate-400">
          Loading contacts…
        </p>
      ) : data.items.length ? (
        <div className="overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-400">
              <tr>
                {['Contact', 'Company', 'Phone / email', 'Status', 'Owner', 'Updated'].map((label) => (
                  <th scope="col" className="px-5 py-3 whitespace-nowrap" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.items.map((contact) => (
                <tr className="border-t border-slate-100 hover:bg-slate-50" key={contact.id}>
                  <td className="px-5 py-4 min-w-[180px]">
                    <button className="font-bold text-cyan-700 text-left" onClick={() => onOpen(contact.id)}>
                      {contact.name}
                    </button>
                    <p className="text-[10px] text-slate-400 mt-1">{[contact.city, contact.country].filter(Boolean).join(', ')}</p>
                  </td>
                  <td className="px-5 py-4">{contact.company || '—'}</td>
                  <td className="px-5 py-4 whitespace-nowrap">
                    <span>{contact.phone || '—'}</span>
                    <span className="block text-[10px] text-slate-400 mt-1">{contact.email}</span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={'rounded-lg px-2 py-1 text-[10px] ' + (contact.status === 'customer' ? 'bg-emerald-50 text-emerald-700' : 'bg-cyan-50 text-cyan-700')}>{contact.status}</span>
                  </td>
                  <td className="px-5 py-4">{contact.owner || 'Unassigned'}</td>
                  <td className="px-5 py-4 text-slate-400 whitespace-nowrap">{prettyDate(contact.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title="Your CRM contacts start here"
          description="Create a contact or import the WhatsApp leads you’ve discovered. Records are saved to the workspace database."
          action={
            <button className={primaryClass} onClick={onImport}>
              Import discovered contacts
            </button>
          }
        />
      )}
      <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Send, Square, Trash2, ExternalLink, Search, CircleCheck, CircleX, CircleDashed } from 'lucide-react';
import { field, primary, secondary, type WhatsAppLead } from './styles';

// WhatsApp messaging to the generated leads: one composer, one lead table.
// Messages are sent through the server proxy (POST /api/whatsapp/send) so the
// Meta system-user token never reaches the browser. The WhatsApp Business
// phone number ID identifies the sender; it is stored on this device only.
type Config = { token: boolean; phoneNumberId: boolean; graphApiVersion: string };
type SendState = { current: string | null; index: number; total: number; sent: number; failed: number; running: boolean };
const PHONE_ID_KEY = 'leadpulse-wa-phone-id';
const SEND_PAUSE_MS = 1200; // stay well below Meta Cloud API throughput limits

export function WhatsAppPanel({
  api,
  leads,
  storageReady,
  onRemove,
  onClear,
  onUpdateLead,
  onStatus,
}: {
  api: (path: string, body?: any, signal?: AbortSignal) => Promise<any>;
  leads: WhatsAppLead[];
  storageReady: boolean;
  onRemove: (number: string) => void;
  onClear: () => void;
  onUpdateLead: (lead: WhatsAppLead) => void;
  onStatus: (message: string) => void;
}) {
  const [phoneId, setPhoneId] = useState(() => localStorage.getItem(PHONE_ID_KEY) || ''),
    [config, setConfig] = useState<Config | null>(null),
    [message, setMessage] = useState('Hello {{name}}, we would like to introduce our services to your business. Reply here anytime.'),
    [send, setSend] = useState<SendState>({ current: null, index: 0, total: 0, sent: 0, failed: 0, running: false }),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(0);
  const stopRef = useRef(false),
    leadsRef = useRef(leads);
  useEffect(() => {
    leadsRef.current = leads;
  });
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(() => {
    apiRef
      .current('/api/whatsapp/config')
      .then(setConfig)
      .catch(() => setConfig(null));
  }, []);
  const configurePhoneId = (value: string) => {
    setPhoneId(value);
    try {
      localStorage.setItem(PHONE_ID_KEY, value.trim());
    } catch {
      /* private browsing may block storage access */
    }
  };
  const resolveText = (lead: WhatsAppLead) => message.replaceAll('{{name}}', lead.name || 'there').replaceAll('{{category}}', lead.category || 'business');
  const dispatch = async (lead: WhatsAppLead, text: string): Promise<WhatsAppLead> => {
    try {
      await api('/api/whatsapp/send', { to: lead.number, text, ...(phoneId.trim() ? { phoneNumberId: phoneId.trim() } : {}) });
      return { ...lead, sendStatus: 'sent', sentAt: new Date().toISOString(), sendError: undefined };
    } catch (e: any) {
      return { ...lead, sendStatus: 'failed', sendError: String(e.message || 'Send failed') };
    }
  };
  const sendOne = async (lead: WhatsAppLead) => {
    if (!storageReady) return;
    const updated = await dispatch(lead, resolveText(lead));
    onUpdateLead(updated);
    onStatus(updated.sendStatus === 'sent' ? `Message sent to ${lead.number}.` : `Send to ${lead.number} failed: ${updated.sendError}`);
  };
  const sendAllPending = async () => {
    if (send.running || !storageReady) return;
    const queue = leadsRef.current.filter((l) => l.sendStatus === 'pending');
    if (!queue.length) {
      onStatus('No pending leads: every lead has already been sent a message or failed.');
      return;
    }
    stopRef.current = false;
    let sent = 0,
      failed = 0;
    setSend({ current: null, index: 0, total: queue.length, sent, failed, running: true });
    for (let index = 0; index < queue.length; index++) {
      if (stopRef.current) break;
      const lead = leadsRef.current.find((l) => l.number === queue[index].number);
      if (!lead || lead.sendStatus !== 'pending') continue;
      setSend((s) => ({ ...s, current: lead.number, index: index + 1 }));
      const updated = await dispatch(lead, resolveText(lead));
      if (updated.sendStatus === 'sent') sent++;
      else failed++;
      onUpdateLead(updated);
      setSend((s) => ({ ...s, sent, failed }));
      if (index < queue.length - 1 && !stopRef.current) await new Promise((resolve) => setTimeout(resolve, SEND_PAUSE_MS));
    }
    setSend({ current: null, index: 0, total: 0, sent: 0, failed: 0, running: false });
    onStatus(stopRef.current ? `Stopped: ${sent} sent, ${failed} failed, ${queue.length - sent - failed} remaining.` : `Batch finished: ${sent} sent, ${failed} failed of ${queue.length}.`);
    stopRef.current = false;
  };
  const filtered = leads.filter((l) => !query || [l.number, l.name, l.category].join(' ').toLowerCase().includes(query.toLowerCase()));
  const pageSize = 50,
    pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    safePage = Math.min(page, pages - 1),
    pageRows = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const pendingCount = leads.filter((l) => l.sendStatus === 'pending').length;
  const sentCount = leads.filter((l) => l.sendStatus === 'sent').length;
  const failedCount = leads.filter((l) => l.sendStatus === 'failed').length;
  const exportCsv = () => {
    const rows = [
      ['WhatsApp Number', 'Name', 'Category', 'Address', 'Email', 'Send Status', 'Sent At', 'Error', 'Source'],
      ...filtered.map((l) => [l.number, l.name, l.category, l.address, l.email, l.sendStatus, l.sentAt || '', l.sendError || '', l.sourceUrl]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map(
            (cell) =>
              '"' +
              String(cell)
                .replace(/"/g, '""')
                .replace(/^([=+@-])/, '\t$1') +
              '"'
          )
          .join(',')
      )
      .join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'whatsapp-leads.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const statusIcon = (lead: WhatsAppLead) =>
    lead.sendStatus === 'sent' ? (
      <CircleCheck size={15} className="text-emerald-600" />
    ) : lead.sendStatus === 'failed' ? (
      <CircleX size={15} className="text-rose-600" />
    ) : (
      <CircleDashed size={15} className="text-slate-400" />
    );
  const statusLabel = (lead: WhatsAppLead) => (lead.sendStatus === 'sent' ? 'Sent' : lead.sendStatus === 'failed' ? 'Failed' : 'Pending');
  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="grid md:grid-cols-3 gap-4 items-end">
          <label className="text-xs font-semibold text-slate-600 md:col-span-2">
            Message ({'{{name}}'} becomes the lead's business name, {'{{category}}'} its category)
            <textarea className={field + ' mt-2 min-h-[96px]'} maxLength={4096} value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 block">
              WhatsApp Business phone number ID
              <input className={field + ' mt-2'} type="text" inputMode="numeric" placeholder="from Meta Business Manager" value={phoneId} onChange={(e) => configurePhoneId(e.target.value.replace(/[^\d]/g, ''))} />
            </label>
            {config && (
              <p className={'text-[10px] font-bold ' + (config.token ? 'text-emerald-600' : 'text-rose-600')}>
                {config.token ? 'Server access token configured.' : 'Server access token missing: set META_ACCESS_TOKEN in the deployment environment.'}
              </p>
            )}
            {!config && <p className="text-[10px] text-slate-400">Server configuration unknown: the API could not be reached.</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {send.running ? (
            <button className={secondary + ' !border-rose-200 !text-rose-700 hover:!bg-rose-50'} onClick={() => (stopRef.current = true)}>
              <Square size={14} />
              Stop after current ({send.index}/{send.total})
            </button>
          ) : (
            <button className={primary} onClick={sendAllPending} disabled={!leads.length || !pendingCount}>
              <Send size={14} />
              Send to all pending ({pendingCount})
            </button>
          )}
          <button className={secondary} onClick={exportCsv} disabled={!filtered.length}>
            <Download size={14} />
            Export CSV
          </button>
          <button className={secondary + ' !border-rose-200 !text-rose-700 hover:!bg-rose-50'} onClick={onClear} disabled={!leads.length}>
            <Trash2 size={14} />
            Clear list
          </button>
        </div>
        {send.running && (
          <p role="status" className="text-xs text-slate-500 flex items-center gap-2">
            <Loader2 size={13} className="animate-spin" />
            Sending {send.index}/{send.total} — {send.sent} delivered, {send.failed} failed{send.current ? ` — current: ${send.current}` : ''}.
          </p>
        )}
        <p className="text-[10px] text-slate-400">
          Meta WhatsApp Cloud API: free-form text messages are delivered inside the 24-hour customer-service window; outside it Meta rejects the send and the exact error is shown on the lead. Retried leads keep their
          per-lead result. Numbers are E.164, deduplicated by phone.
        </p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
          <span className="text-slate-500">{leads.length} leads on this device</span>
          <span className="text-slate-400 flex items-center gap-1">
            <CircleDashed size={13} /> {pendingCount} pending
          </span>
          <span className="text-emerald-600 flex items-center gap-1">
            <CircleCheck size={13} /> {sentCount} sent
          </span>
          <span className="text-rose-600 flex items-center gap-1">
            <CircleX size={13} /> {failedCount} failed
          </span>
        </div>
        <label className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={field + ' !pl-9 w-56'} type="search" placeholder="Search number or name" value={query} onChange={(e) => (setQuery(e.target.value), setPage(0))} aria-label="Search leads" />
        </label>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[520px]">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 sticky top-0">
              <tr>
                {['Lead', 'Number', 'Status', 'Actions'].map((label) => (
                  <th key={label} className="text-left font-bold px-4 py-3 border-b border-slate-100 whitespace-nowrap">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((lead) => (
                <tr key={lead.number} className="border-b border-slate-50 hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">{lead.name || 'Unnamed business'}</p>
                    <p className="text-slate-400">{lead.category || '—'}</p>
                    {lead.sendError && <p className="text-rose-600 mt-1 max-w-md">{lead.sendError}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-mono">{lead.number}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      {statusIcon(lead)}
                      {statusLabel(lead)}
                    </span>
                    {lead.sentAt && <p className="text-[10px] text-slate-400">{new Date(lead.sentAt).toLocaleString()}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        className={secondary + ' !px-3 !py-1.5'}
                        disabled={send.running || lead.sendStatus === 'sent'}
                        onClick={() => void sendOne(lead)}
                        title={lead.sendStatus === 'sent' ? 'Already sent; clear the list to resend' : 'Send message'}
                      >
                        {send.current === lead.number ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                        Send
                      </button>
                      <a className={secondary + ' !px-3 !py-1.5'} href={'https://wa.me/' + lead.number.slice(1)} target="_blank" rel="noreferrer" title="Open WhatsApp chat">
                        <ExternalLink size={13} />
                      </a>
                      <button className={secondary + ' !px-3 !py-1.5 !border-rose-200 !text-rose-700 hover:!bg-rose-50'} onClick={() => onRemove(lead.number)} title="Remove lead">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!pageRows.length && (
                <tr>
                  <td colSpan={4} className="text-center py-10 text-slate-400">
                    {leads.length ? 'No leads match this search.' : 'No leads yet: generate leads in the Lead generation tab and choose "Upload to WhatsApp".'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-500">
            <button className={secondary + ' !px-3 !py-1.5'} disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
              Previous
            </button>
            <span>
              Page {safePage + 1} of {pages}
            </span>
            <button className={secondary + ' !px-3 !py-1.5'} disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

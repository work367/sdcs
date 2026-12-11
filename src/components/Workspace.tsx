import { useEffect, useRef, useState } from 'react';
import { Lock, Radar, MessageCircle } from 'lucide-react';
import { PlayBeatLogo } from './PlayBeatLogo';
import { loadContacts, saveContacts, removeContacts } from '../storage/contacts';
import { primary, secondary, type WhatsAppLead } from './workspace/styles';
import { ProspectsPanel } from './workspace/ProspectsPanel';
import { WhatsAppPanel } from './workspace/WhatsAppPanel';

// Two-tab workspace: worldwide lead generation, then WhatsApp messaging to
// exactly those leads. Leads live in the browser (IndexedDB) and are deduped
// by their E.164 number.
export function WhatsAppWorkspace({ onLock }: { onLock: () => void }) {
  const [tab, setTab] = useState<'generate' | 'whatsapp'>('generate'),
    [leads, setLeads] = useState<WhatsAppLead[]>([]),
    [status, setStatus] = useState(''),
    [storageReady, setStorageReady] = useState(false);
  const leadsRef = useRef(leads);
  useEffect(() => {
    leadsRef.current = leads;
  });
  useEffect(() => {
    let active = true;
    loadContacts()
      .then((saved) => {
        if (!active) return;
        const restored = (Array.isArray(saved) ? saved : []).filter((c) => /^\+[1-9]\d{7,14}$/.test(c.number)).map(normaliseLead);
        leadsRef.current = restored;
        setLeads(restored);
      })
      .catch(() => setStatus('Persistent device storage unavailable; export your leads before closing.'))
      .finally(() => {
        if (active) setStorageReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const updateLeads = (next: WhatsAppLead[]) => {
    leadsRef.current = next;
    setLeads(next);
  };
  /** Adds generated leads to the WhatsApp list; duplicates by number are skipped. */
  const addLeads = (incoming: { name: string | null; phone: string | null; category: string | null; address: string | null; email: string | null; sourceUrl: string }[]): number => {
    const existing = new Set(leadsRef.current.map((l) => l.number));
    const fresh: WhatsAppLead[] = [];
    for (const lead of incoming) {
      const phone = (lead.phone || '').split('\n')[0].trim();
      if (!/^\+[1-9]\d{7,14}$/.test(phone) || existing.has(phone)) continue;
      existing.add(phone);
      fresh.push(
        normaliseLead({
          number: phone,
          name: lead.name || '',
          category: lead.category || '',
          address: lead.address || '',
          email: lead.email || '',
          sourceUrl: lead.sourceUrl || '',
          addedAt: new Date().toISOString(),
          sendStatus: 'pending',
        })
      );
    }
    if (fresh.length) {
      updateLeads([...leadsRef.current, ...fresh]);
      void saveContacts(fresh).catch(() => setStatus('Device storage unavailable. Export your leads before closing.'));
    }
    return fresh.length;
  };
  const removeLead = (number: string) => {
    updateLeads(leadsRef.current.filter((l) => l.number !== number));
    void removeContacts(number).catch(() => setStatus('Unable to delete the saved lead.'));
  };
  const clearLeads = () => {
    updateLeads([]);
    void removeContacts().catch(() => setStatus('Unable to clear saved leads.'));
  };
  /** Records a send outcome in state and on this device. */
  const updateLead = (lead: WhatsAppLead) => {
    updateLeads(leadsRef.current.map((l) => (l.number === lead.number ? lead : l)));
    void saveContacts([lead]).catch(() => setStatus('Device storage unavailable.'));
  };
  async function api(path: string, body?: any, signal?: AbortSignal) {
    const res = await fetch(path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, ...(body ? { body: JSON.stringify(body) } : {}), signal });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      onLock();
      throw Error('Workspace locked. Enter your PIN again.');
    }
    if (!res.ok) throw Error(data.error || 'Request failed');
    return data;
  }
  return (
    <main className="min-h-screen bg-slate-100 text-slate-800">
      <header className="bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <PlayBeatLogo size="sm" showSubline={false} />
            <div className="min-w-0">
              <h1 className="font-black text-sm truncate">Lead generation → WhatsApp</h1>
              <p className="text-[10px] text-slate-400 truncate">Generate leads worldwide, upload them to WhatsApp, send messages.</p>
            </div>
          </div>
          <button className={secondary + ' !bg-slate-900 !border-slate-700 !text-slate-300 hover:!bg-slate-800'} onClick={onLock}>
            <Lock size={14} />
            Lock
          </button>
        </div>
        <nav className="max-w-7xl mx-auto px-5 flex gap-2 pb-3" aria-label="Workspace sections">
          {(
            [
              ['generate', 'Lead generation', Radar],
              ['whatsapp', 'WhatsApp messaging', MessageCircle],
            ] as const
          ).map(([key, label, Icon]) => (
            <button key={key} onClick={() => setTab(key)} aria-current={tab === key} className={primary + ' ' + (tab === key ? 'bg-cyan-400' : '!bg-slate-900 !text-slate-300 hover:!bg-slate-800')}>
              <Icon size={14} />
              {label}
            </button>
          ))}
        </nav>
      </header>
      <div className="max-w-7xl mx-auto px-5 py-6">
        {status && (
          <p role="status" className="mb-4 text-xs text-slate-500">
            {status}
          </p>
        )}
        {tab === 'generate' ? (
          <ProspectsPanel api={api} onUploadToWhatsApp={addLeads} />
        ) : (
          <WhatsAppPanel api={api} leads={leads} storageReady={storageReady} onRemove={removeLead} onClear={clearLeads} onUpdateLead={updateLead} onStatus={setStatus} />
        )}
      </div>
    </main>
  );
}

function normaliseLead(raw: any): WhatsAppLead {
  return {
    number: String(raw.number),
    name: String(raw.name ?? ''),
    category: String(raw.category ?? ''),
    address: String(raw.address ?? ''),
    email: String(raw.email ?? ''),
    sourceUrl: String(raw.sourceUrl ?? ''),
    addedAt: String(raw.addedAt ?? new Date().toISOString()),
    sendStatus: raw.sendStatus === 'sent' || raw.sendStatus === 'failed' ? raw.sendStatus : 'pending',
    sendError: raw.sendError ? String(raw.sendError) : undefined,
    sentAt: raw.sentAt ? String(raw.sentAt) : undefined,
  };
}

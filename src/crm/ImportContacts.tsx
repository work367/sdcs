import { useEffect, useRef, useState } from 'react';
import { Upload, Database } from 'lucide-react';
import { parseCsv } from '../../server/engine/whatsappImport';
import type { Client } from './client';
import { buttonClass, primaryClass } from './client';
type Incoming = { name: string; phone?: string; email?: string; company?: string; country?: string; city?: string; status?: string; owner?: string; tags?: string; source_url?: string; evidence?: string };
export function ImportContacts({ client, discovered, onSaved }: { client: Client; discovered: any[]; onSaved: (message: string) => void }) {
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const importRows = async (rows: Incoming[]) => {
    if (!rows.length) {
      setMessage('No contacts available to import.');
      return;
    }
    if (rows.length > 10000) {
      setMessage('Import at most 10,000 contacts at a time.');
      return;
    }
    controller.current = new AbortController();
    const signal = controller.current.signal;
    setBusy(true);
    let inserted = 0,
      duplicates = 0;
    try {
      for (let start = 0; start < rows.length; start += 100) {
        const result = await client<{ inserted: number; duplicates: number }>('import', { method: 'POST', body: { contacts: rows.slice(start, start + 100) }, signal });
        inserted += result.inserted;
        duplicates += result.duplicates;
        setMessage(`Imported ${inserted} contacts; ${duplicates} phone duplicates skipped. ${Math.min(rows.length, start + 100)}/${rows.length} processed.`);
      }
      onSaved(`${inserted} contacts added to CRM; ${duplicates} phone duplicates skipped.`);
    } catch (e: any) {
      setMessage(`${e.message} ${inserted} contacts were already imported; previous batches are retained.`);
    } finally {
      setBusy(false);
    }
  };
  const fromDiscovery = (contacts: any[]): Incoming[] =>
    contacts.map((contact) => ({
      name: contact.name || contact.number,
      phone: contact.number,
      country: contact.country || '',
      city: contact.city || '',
      source_url: (contact.sources || []).find((s: string) => /^https?:\/\//i.test(s)) || '',
      evidence: contact.status === 'PUBLIC_WHATSAPP' ? 'Published WhatsApp evidence; account activity not verified.' : 'Supplied WhatsApp contact; account activity not verified.',
      tags: 'WhatsApp discovery',
    }));
  return (
    <div>
      <p className="text-sm text-slate-500 leading-6 mb-5">
        Bring your discovered contacts into the shared CRM database. Phone duplicates are skipped without overwriting existing CRM records. CSV rows without phone numbers cannot be deduplicated by phone.
      </p>
      <div className="space-y-4">
        <button disabled={busy || !discovered.length} className={primaryClass + ' w-full'} onClick={() => importRows(fromDiscovery(discovered))}>
          <Database size={15} />
          Import {discovered.length} contacts from this device
        </button>
        <button
          disabled={busy}
          className={buttonClass + ' w-full'}
          onClick={async () => {
            setBusy(true);
            try {
              const sample = await fetch('/api/whatsapp/sample-results');
              if (!sample.ok) throw Error('Unlock the workspace and retry.');
              const data = await sample.json();
              setBusy(false);
              await importRows(fromDiscovery(data.contacts || []));
            } catch (e: any) {
              setMessage(e.message);
              setBusy(false);
            }
          }}
        >
          Import saved live WhatsApp sample
        </button>
        <label className={buttonClass + ' w-full cursor-pointer ' + (busy ? 'opacity-40 pointer-events-none' : '')}>
          <Upload size={15} />
          Import contacts CSV
          <input
            disabled={busy}
            className="hidden"
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 5000000) {
                setMessage('Choose a CSV smaller than 5 MB.');
                return;
              }
              try {
                const rows = parseCsv((await file.text()).replace(/^\uFEFF/, ''));
                const headers = (rows.shift() || []).map((h) => h.trim().toLowerCase());
                const aliases: Record<string, string> = { 'business name': 'name', 'contact name': 'name', 'phone number': 'phone', 'whatsapp number': 'phone', number: 'phone', num: 'phone', 'source url': 'source_url' };
                const mapped = headers.map((h) => aliases[h] || h);
                if (!mapped.includes('name')) throw Error('CSV must include a name column.');
                const supported = ['name', 'phone', 'email', 'company', 'country', 'city', 'status', 'owner', 'tags', 'source_url'];
                const records = rows.filter((row) => row.some((v) => v.trim())).map((row) => Object.fromEntries(mapped.map((h, i) => [h, row[i]?.trim() || '']).filter(([key]) => supported.includes(key)))) as Incoming[];
                await importRows(records);
              } catch (e: any) {
                setMessage(e.message);
              } finally {
                e.target.value = '';
              }
            }}
          />
        </label>
      </div>
      <p className="text-[10px] leading-5 text-slate-400 mt-5">
        CSV columns: name (required), phone, email, company, country, city, status, owner, tags, source_url. Use country codes for phone numbers. New records are labelled as leads unless a valid status is supplied.
      </p>
      <p role="status" className="mt-4 text-xs text-cyan-800 leading-6">
        {message}
      </p>
    </div>
  );
}

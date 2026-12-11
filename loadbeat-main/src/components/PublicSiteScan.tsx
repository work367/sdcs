import React, { useState } from 'react';
export function PublicSiteScan({ onContacts, onLock }: { onContacts: (contacts: any[]) => void; onLock: () => void }) {
  const [urls, setUrls] = useState(''),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState('');
  async function scan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    let total = 0;
    const sites = [...new Set(urls.split(/[\s,]+/).filter(Boolean))].slice(0, 10);
    try {
      for (const url of sites) {
        setStatus(`Scanning ${url}…`);
        const r = await fetch('/api/whatsapp/scan-site', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
        const d = await r.json();
        if (r.status === 401) {
          onLock();
          return;
        }
        if (!r.ok) throw Error(d.error || 'Scan failed');
        onContacts(d.contacts);
        total += d.contacts.length;
        setStatus(`${total} published WhatsApp contact(s) extracted so far.`);
      }
      setStatus(`Finished ${sites.length} website(s): ${total} published contact record(s) before merging duplicates. Numbers are not account-verified.`);
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={scan} className="bg-white rounded-2xl border border-slate-200 p-6 mt-5">
      <h2 className="font-bold">Scan websites directly</h2>
      <p className="text-xs text-slate-500 mt-2 mb-4 leading-6">
        No connection or listing service needed. Enter public business website addresses; the scanner checks their pages for explicit WhatsApp links and labels. Up to 10 websites per run.
      </p>
      <textarea required aria-label="Website addresses" value={urls} onChange={(e) => setUrls(e.target.value)} placeholder="https://business-website.example" className="w-full border rounded-xl p-3 text-sm min-h-24" />
      <button disabled={busy} className="rounded-xl bg-cyan-500 text-slate-950 px-5 py-3 text-xs font-bold mt-3 disabled:opacity-40">
        {busy ? 'Scanning websites…' : 'Scan website addresses'}
      </button>
      <p role="status" className="text-xs text-slate-600 mt-3">
        {status}
      </p>
    </form>
  );
}

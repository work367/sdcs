import { CRMWorkspace } from '../crm/CRMWorkspace';
import { loadContacts, saveContacts, removeContacts } from '../storage/contacts';
import { leadTarget } from '../../server/engine/campaignLimits';
import { BuyerFinder } from './BuyerFinder';
import React, { useEffect, useRef, useState } from 'react';
import { Globe, Database, Settings, Upload, Lock, MessageCircle, Download, Link2, KeyRound, Users, ShieldCheck, Layers, CloudSun, Flag, Target } from 'lucide-react';
import { PlayBeatLogo } from './PlayBeatLogo';
import { mergeWhatsApp } from '../../server/engine/whatsappImport';
import { buildWhatsAppCsv } from '../utils/whatsappCsv';
import type { SourceInfo } from '../types';
import { button, initialKeys, secondary, type Contact, type Filters, type Log } from './workspace/styles';
import { ContactsPanel } from './workspace/ContactsPanel';
import { DiscoveryPanel } from './workspace/DiscoveryPanel';
import { ImportPanel } from './workspace/ImportPanel';
import { SourcesPanel } from './workspace/SourcesPanel';
import { WassengerPanel } from './workspace/WassengerPanel';
import { CountriesPanel } from './workspace/CountriesPanel';
import { ProspectsPanel } from './workspace/ProspectsPanel';
import { WeatherPanel } from './workspace/WeatherPanel';

function safeStored(): Contact[] {
  try {
    const data = JSON.parse(localStorage.getItem('leadpulse-whatsapp-v2') || '[]');
    return Array.isArray(data) ? data.filter((c) => /^\+[1-9]\d{7,14}$/.test(c.number) && Array.isArray(c.sources) && Array.isArray(c.evidence)) : [];
  } catch {
    return [];
  }
}

export function WhatsAppWorkspace({ onLock, onLanding }: { onLock: () => void; onLanding: () => void }) {
  const [tab, setTab] = useState(() => (location.hash.startsWith('#crm') ? 'crm' : 'discovery')),
    [contacts, setContacts] = useState<Contact[]>(safeStored),
    [sources, setSources] = useState<SourceInfo[]>([]),
    [keys, setKeys] = useState(initialKeys),
    [selected, setSelected] = useState<string[]>(['osm', 'pickanagency']),
    [busy, setBusy] = useState(false),
    [logs, setLogs] = useState<Log[]>([]),
    [status, setStatus] = useState(''),
    [groups, setGroups] = useState<{ url: string; title: string; source: string }[]>([]),
    [progress, setProgress] = useState({ processed: 0, total: 0 }),
    [duplicates, setDuplicates] = useState(0),
    [contactPage, setContactPage] = useState(0),
    [query, setQuery] = useState(''),
    [kind, setKind] = useState('all'),
    [evidence, setEvidence] = useState('all'),
    [storageReady, setStorageReady] = useState(false),
    [crmSaving, setCrmSaving] = useState(''),
    [verifyBusy, setVerifyBusy] = useState(false),
    [discoveryUnavailable, setDiscoveryUnavailable] = useState(false);
  const [filters, setFilters] = useState<Filters>({ country: '', city: '', area: '', businessNature: '', keywords: '', targetLeads: 1000 });
  const controller = useRef<AbortController | null>(null),
    contactsRef = useRef(contacts),
    foundRef = useRef(new Set<string>());
  useEffect(() => {
    contactsRef.current = contacts;
  });
  const log = (item: Log) => setLogs((prev) => [item, ...prev].slice(0, 100));
  const add = (incoming: Contact[]) => {
    const merged = mergeWhatsApp(contactsRef.current, incoming);
    const previous = new Map(contactsRef.current.map((c) => [c.number, c.verification]));
    const next = merged.contacts.map((c) => ({ ...c, verification: previous.get(c.number) }));
    contactsRef.current = next;
    setContacts(next);
    setDuplicates((n) => n + merged.duplicates);
    const touched = new Set(incoming.map((c) => c.number));
    void saveContacts(next.filter((c) => touched.has(c.number))).catch(() => setStatus('Device storage unavailable. Export your contacts before closing.'));
    return merged;
  };
  useEffect(() => {
    let active = true;
    loadContacts()
      .then(async (saved) => {
        if (!active) return;
        const legacy = safeStored();
        const next = mergeWhatsApp(saved, legacy).contacts as Contact[];
        contactsRef.current = next;
        setContacts(next);
        if (legacy.length) {
          await saveContacts(legacy);
          localStorage.removeItem('leadpulse-whatsapp-v2');
        }
      })
      .catch(() => setStatus('Persistent device storage unavailable; export before closing.'))
      .finally(() => {
        if (active) setStorageReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const deleteContact = (number: string) => {
    const next = contactsRef.current.filter((c) => c.number !== number);
    contactsRef.current = next;
    setContacts(next);
    void removeContacts(number).catch(() => setStatus('Unable to delete the saved contact.'));
  };
  const clearContacts = () => {
    contactsRef.current = [];
    setContacts([]);
    void removeContacts().catch(() => setStatus('Unable to clear saved contacts.'));
  };
  async function api(path: string, body?: any, signal?: AbortSignal) {
    const res = await fetch(path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, ...(body ? { body: JSON.stringify(body) } : {}), signal });
    const data = await res.json();
    if (res.status === 401 && path !== '/api/whatsapp/wassenger') {
      onLock();
      throw Error('Workspace locked. Enter your PIN again.');
    }
    if (!res.ok) {
      if (data.code === 'DISCOVERY_UNAVAILABLE') {
        setDiscoveryUnavailable(true);
        for (const entry of data.logs || []) log(entry);
      }
      throw Error(data.error || 'Request failed');
    }
    return data;
  }
  useEffect(() => {
    const request = new AbortController();
    fetch('/api/whatsapp/sources', { signal: request.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(Error('Unable to load the source catalogue.'))))
      .then((d) => setSources(d.sources))
      .catch((e) => setStatus(e.message));
    return () => request.abort();
  }, []);
  async function startCampaign(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !storageReady) return;
    const target = leadTarget(filters.targetLeads);
    controller.current = new AbortController();
    const signal = controller.current.signal;
    setBusy(true);
    setDiscoveryUnavailable(false);
    setLogs([]);
    setStatus('Scanning public listings and websites…');
    setProgress({ processed: 0, total: 0 });
    foundRef.current = new Set();
    const visited = new Set<string>();
    let batch = 0,
      processed = 0,
      queued = 0,
      activeSources = selected;
    const pause = () =>
      new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          reject(new DOMException('Stopped', 'AbortError'));
          return;
        }
        const abort = () => {
          clearTimeout(timer);
          reject(new DOMException('Stopped', 'AbortError'));
        };
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', abort);
          resolve();
        }, 1200);
        signal.addEventListener('abort', abort, { once: true });
      });
    try {
      while (!signal.aborted && foundRef.current.size < target) {
        const result = await api('/api/whatsapp/discover', { filters: { ...filters, targetLeads: target }, keys, selected: activeSources, batchIndex: batch }, signal);
        setSources(result.sources);
        activeSources = result.activeSources || activeSources;
        log({
          source: 'Batch ' + (batch + 1),
          level: 'info',
          message: `${result.candidates.length} listings in ${(result.discoveryDurationMs / 1000).toFixed(1)} seconds. ${foundRef.current.size}/${target} unique contacts so far.`,
        });
        for (const entry of result.logs) log(entry);
        const direct = result.contacts.filter((c: Contact) => !foundRef.current.has(c.number)).slice(0, target - foundRef.current.size);
        add(direct);
        for (const c of direct) foundRef.current.add(c.number);
        setGroups((prev) => [...new Map([...prev, ...result.groups].map((g) => [g.url, g])).values()]);
        const candidates: any[] = result.candidates.filter((c: any) => c.website && !visited.has(c.website));
        for (const c of candidates) visited.add(c.website!);
        queued += candidates.length;
        setProgress({ processed, total: queued });
        let cursor = 0;
        const run = async () => {
          while (cursor < candidates.length && !signal.aborted && foundRef.current.size < target) {
            const candidate = candidates[cursor++];
            try {
              await pause();
              const enriched = await api('/api/whatsapp/enrich', { candidate }, signal);
              const incoming = enriched.contacts.filter((c: Contact) => !foundRef.current.has(c.number)).slice(0, target - foundRef.current.size);
              for (const c of incoming) foundRef.current.add(c.number);
              add(incoming);
              if (incoming.length) log({ source: candidate.businessName, level: 'success', message: `${incoming.length} published WhatsApp contact(s).` });
            } catch (e: any) {
              if (e.name === 'AbortError') break;
              log({ source: candidate.businessName, level: 'error', message: e.message });
            }
            processed++;
            setProgress({ processed, total: queued });
            setStatus(`Batch ${batch + 1}/${result.maxBatches}: ${processed} websites checked · ${foundRef.current.size}/${target} unique WhatsApp contacts.`);
          }
        };
        await Promise.all([run(), run()]);
        if (result.nextBatch === null || result.nextBatch === undefined) break;
        batch = result.nextBatch;
        await pause();
      }
      setStatus(
        signal.aborted
          ? `Stopped: ${foundRef.current.size} contacts retained.`
          : `Search finished: ${foundRef.current.size}/${target} unique WhatsApp contacts. ${foundRef.current.size < 1000 ? 'Below the 1,000 minimum goal; available records were insufficient.' : foundRef.current.size < target ? 'Target not reached; available batches were exhausted.' : 'Requested target reached.'}`
      );
    } catch (e: any) {
      setStatus(e.name === 'AbortError' ? `Stopped: ${foundRef.current.size} contacts retained.` : `${e.message} ${foundRef.current.size} contacts retained.`);
    } finally {
      setBusy(false);
    }
  }
  const visible = contacts.filter(
    (c) =>
      (!query || [c.number, c.name, ...c.sources].join(' ').toLowerCase().includes(query.toLowerCase())) &&
      (kind === 'all' || c.kind === kind) &&
      (evidence === 'all' || (evidence === 'verified' && c.verification?.exists) || (evidence === 'public' && c.status === 'PUBLIC_WHATSAPP') || (evidence === 'imported' && c.status === 'IMPORTED_WHATSAPP'))
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / 100)),
    page = Math.min(contactPage, pageCount - 1),
    pageRows = visible.slice(page * 100, (page + 1) * 100);
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([buildWhatsAppCsv(visible)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leadpulse-whatsapp.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const changeKey = (key: string, value: string) => {
    setKeys((prev) => ({ ...prev, [key]: value }));
    const id = { brave: 'brave', serper: 'serper', googlePlaces: 'google_places', openCorporates: 'opencorporates' }[key];
    if (id && value.trim()) setSelected((prev) => [...new Set([...prev, id])]);
  };
  async function verify(contact: Contact) {
    setVerifyBusy(true);
    try {
      const result = await api('/api/whatsapp/wassenger', { action: 'verify', token: keys.wassenger, phone: contact.number });
      const updated = { ...contact, verification: result };
      contactsRef.current = contactsRef.current.map((c) => (c.number === contact.number ? updated : c));
      setContacts(contactsRef.current);
      await saveContacts([updated]);
      setStatus(`Wassenger: ${contact.number} ${result.exists ? 'exists on WhatsApp' : 'was not found on WhatsApp'}.`);
    } catch (e: any) {
      setStatus(e.message);
    } finally {
      setVerifyBusy(false);
    }
  }
  async function saveToCRM(contact: Contact) {
    setCrmSaving(contact.number);
    try {
      await api('/api/crm/contacts', {
        name: contact.name || contact.number,
        phone: contact.number,
        company: contact.kind === 'business' ? contact.name : '',
        country: contact.country,
        city: contact.city,
        source_url: contact.sources.find((source) => /^https?:\/\//i.test(source)) || '',
        tags: 'WhatsApp discovery',
        evidence: contact.status === 'PUBLIC_WHATSAPP' ? 'Published WhatsApp evidence; account activity not verified.' : 'Imported WhatsApp contact; account activity not verified.',
      });
      setStatus(contact.name + ' saved to your CRM workspace.');
    } catch (error: any) {
      setStatus(error.message);
    } finally {
      setCrmSaving('');
    }
  }
  const loadSample = async () => {
    try {
      const result = await api('/api/whatsapp/sample-results');
      add(result.contacts);
      setStatus(`${result.contacts.length} live-sample contacts loaded from ${result.sites || 0} checked websites. Published evidence only.`);
    } catch (e: any) {
      setStatus(e.message);
    }
  };
  const nav = [
    ['discovery', 'Worldwide discovery', Globe],
    ['contacts', 'WhatsApp contacts', Database],
    ['sources', 'Sources & APIs', Settings],
    ['import', 'Import & chat exports', Upload],
    ['wassenger', 'Wassenger', KeyRound],
    ['weather', 'Weather', CloudSun],
    ['countries', 'Country info', Flag],
    ['prospects', 'Worldwide leads', Target],
    ['crm', 'CRM workspace', Layers],
    ['buyers', 'Sell this tool', Users],
    ['groups', 'Public group links', Users],
  ] as const;
  const sourceEnabled = (s: SourceInfo) => s.id === 'osm' || !!{ brave: keys.brave, serper: keys.serper, google_places: keys.googlePlaces, opencorporates: keys.openCorporates }[s.id] || s.status === 'ACTIVE';
  const whatsappTab = ['discovery', 'contacts', 'sources', 'import', 'wassenger', 'groups'].includes(tab);
  const toolTab = tab === 'weather' || tab === 'countries' || tab === 'prospects';
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-cyan-900/40">
        <div className="max-w-[1500px] mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <button onClick={onLanding} aria-label="Back to LeadPulse landing page">
            <PlayBeatLogo size="sm" />
          </button>
          <div className="hidden sm:block">
            <span className="text-[10px] uppercase tracking-[.25em] text-cyan-400 font-bold">LeadPulse21 · WhatsApp Edition</span>
            <p className="text-xs text-slate-400 mt-1">Global sources → public evidence → clean WhatsApp contacts</p>
          </div>
          <button onClick={onLock} className={button + ' border border-slate-700 text-slate-300'}>
            <Lock size={14} />
            Lock
          </button>
        </div>
        <nav className="max-w-[1500px] mx-auto flex overflow-auto px-5 gap-1 pb-3">
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                if (id === 'crm') {
                  if (!location.hash.startsWith('#crm')) location.hash = 'crm';
                } else history.replaceState(null, '', location.pathname + location.search);
              }}
              className={button + ' whitespace-nowrap ' + (tab === id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-900')}
            >
              <Icon size={14} />
              {label}
              {id === 'contacts' && <span className="rounded bg-slate-800 text-white px-1.5 text-[10px]">{contacts.length}</span>}
            </button>
          ))}
        </nav>
      </header>
      <main className="max-w-[1500px] mx-auto p-4 sm:p-7">
        <div className="flex items-end justify-between gap-5 mb-6">
          <div>
            <div className="text-[10px] uppercase tracking-[.25em] text-cyan-700 font-bold mb-2">{tab === 'crm' ? 'Your sales workspace.' : toolTab ? 'Research tools.' : 'One channel. Worldwide reach.'}</div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{nav.find((n) => n[0] === tab)?.[1]}</h1>
            <p className="text-xs text-slate-500 mt-2">
              {tab === 'crm'
                ? 'Contacts, deal pipelines, tasks and notes — saved to your CRM database.'
                : toolTab
                  ? 'Weather, country information and worldwide business lead generation, all behind your workspace PIN.'
                  : 'Business and personal contacts, with evidence and source attribution.'}
            </p>
          </div>
          {whatsappTab && (
            <button className={secondary} onClick={exportCsv} disabled={!visible.length}>
              <Download size={15} />
              <span className="hidden sm:inline">Export WhatsApp CSV</span>
            </button>
          )}
        </div>
        {whatsappTab && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            {[
              [contacts.length, 'Unique WhatsApp contacts', MessageCircle],
              [contacts.filter((c) => c.status === 'PUBLIC_WHATSAPP').length, 'Public WhatsApp evidence', Link2],
              [contacts.filter((c) => c.verification?.exists).length, 'API-verified numbers', ShieldCheck],
              [duplicates, 'Duplicates merged', Database],
            ].map(([n, label, Icon]: any) => (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-4" key={label}>
                <div className="rounded-xl p-3 bg-cyan-50 text-cyan-600">
                  <Icon size={20} />
                </div>
                <div>
                  <strong className="text-2xl font-black">{n}</strong>
                  <p className="text-[10px] text-slate-500 mt-1">{label}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        {status && (
          <div role="status" className="mb-5 p-4 rounded-xl border border-cyan-200 bg-cyan-50 text-sm text-cyan-900">
            {status}
          </div>
        )}
        {tab === 'crm' && <CRMWorkspace onLock={onLock} discoveredContacts={contacts} />}
        {tab === 'buyers' && <BuyerFinder />}
        {tab === 'weather' && <WeatherPanel api={api} />}
        {tab === 'countries' && <CountriesPanel api={api} />}
        {tab === 'prospects' && <ProspectsPanel api={api} />}
        {tab === 'discovery' && (
          <DiscoveryPanel
            filters={filters}
            setFilters={setFilters}
            sources={sources}
            selected={selected}
            setSelected={setSelected}
            sourceEnabled={sourceEnabled}
            busy={busy}
            storageReady={storageReady}
            startCampaign={startCampaign}
            logs={logs}
            progress={progress}
            discoveryUnavailable={discoveryUnavailable}
            add={add}
            onLock={onLock}
            abort={() => controller.current?.abort()}
          />
        )}
        {tab === 'contacts' && (
          <ContactsPanel
            contacts={contacts}
            query={query}
            setQuery={setQuery}
            kind={kind}
            setKind={setKind}
            evidence={evidence}
            setEvidence={setEvidence}
            visible={visible}
            pageRows={pageRows}
            page={page}
            pageCount={pageCount}
            setPage={setContactPage}
            hasWassengerKey={!!keys.wassenger}
            verifyBusy={verifyBusy}
            verify={verify}
            saveToCRM={saveToCRM}
            crmSaving={crmSaving}
            deleteContact={deleteContact}
            clearContacts={clearContacts}
            loadSample={loadSample}
          />
        )}
        {tab === 'sources' && <SourcesPanel sources={sources} keys={keys} changeKey={changeKey} sourceEnabled={sourceEnabled} />}
        {tab === 'import' && <ImportPanel add={add} setStatus={setStatus} country={filters.country} setCountry={(value) => setFilters((prev) => ({ ...prev, country: value }))} onImported={() => setTab('contacts')} />}
        {tab === 'wassenger' && <WassengerPanel keys={keys} changeKey={changeKey} add={add} setStatus={setStatus} api={api} />}
        {tab === 'groups' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="font-bold">Public WhatsApp group links</h2>
            <p className="text-xs text-slate-500 mt-2 mb-5">Links found in connected search API results. Links are not phone numbers; finding a link does not join or export the group.</p>
            {groups.length ? (
              groups.map((g) => (
                <div key={g.url} className="border-t border-slate-100 py-4">
                  <strong className="text-sm">{g.title}</strong>
                  <a className="text-xs text-cyan-700 block mt-2 break-all" href={g.url} target="_blank" rel="noreferrer">
                    {g.url} ↗
                  </a>
                  <span className="text-[10px] text-slate-400">{g.source}</span>
                </div>
              ))
            ) : (
              <div className="text-center p-10 text-sm text-slate-400">Connect Brave or Serper, then search a topic such as “WhatsApp group gardening”.</div>
            )}
          </section>
        )}
        <footer className="mt-8 text-[10px] text-slate-400 flex flex-wrap justify-between gap-3">
          <span>PlayBeat LeadPulse21 · WhatsApp Edition · nextradepro.top</span>
          <span>Source evidence ≠ active account verification · Review permission before contacting people.</span>
        </footer>
      </main>
    </div>
  );
}

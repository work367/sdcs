import { useState } from 'react';
import { Download, Loader2, MessageCircle, Play, Radar } from 'lucide-react';
import { field, primary, secondary } from './styles';

// Worldwide lead generation tool (OSM/Overpass port): find businesses in a
// radius around any place on earth, optionally excluding ones that already
// have a website, with phone/email extraction, dedup, CSV export and a direct
// hand-off of the collected leads to the WhatsApp messaging tab.
type Lead = { name: string | null; category: string | null; address: string | null; phone: string | null; email: string | null; sourceUrl: string };
type Result = { leads: Lead[]; stats: { requested: number; returned: number; withPhone: number; withEmail: number; withAddress: number; radiusKm: number; batches: number }; logs: { level: string; message: string }[] };

type UploadLead = { name: string | null; phone: string | null; category: string | null; address: string | null; email: string | null; sourceUrl: string };

const checkLabel = 'flex items-start gap-2 text-xs font-semibold text-slate-600';
const checkInput = 'mt-0.5 h-4 w-4 accent-cyan-600';

export function ProspectsPanel({ api, onUploadToWhatsApp }: { api: (path: string, body?: any, signal?: AbortSignal) => Promise<any>; onUploadToWhatsApp?: (leads: UploadLead[]) => number }) {
  const [form, setForm] = useState({ place: '', countryCode: 'US', sample: 100, startRadiusKm: 5, maxRadiusKm: 100, categories: '' }),
    [options, setOptions] = useState({ includeWithWebsite: false, allowNoPhone: false, allowNoName: false, allowNoAddress: false, requireEmail: false }),
    [result, setResult] = useState<Result | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [uploadNote, setUploadNote] = useState('');
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));
  const toggle = (key: keyof typeof options) => setOptions((prev) => ({ ...prev, [key]: !prev[key] }));

  const run = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setUploadNote('');
    setResult(null);
    try {
      setResult(await api('/api/prospects/generate', { ...form, ...options }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const uploadToWhatsApp = () => {
    if (!result?.leads.length || !onUploadToWhatsApp) return;
    const added = onUploadToWhatsApp(result.leads);
    setUploadNote(added ? `${added} lead(s) added to the WhatsApp messaging tab. Switch tabs to write and send messages.` : 'No new leads added: every lead with a valid phone number is already on the WhatsApp list.');
  };

  const exportCsv = () => {
    if (!result?.leads.length) return;
    const rows = [
      ['Name', 'Category', 'Address', 'Phone', 'Email', 'Source'],
      ...result.leads.map((lead) => [lead.name || '', lead.category || '', lead.address || '', (lead.phone || '').replace(/\n/g, ' / '), lead.email || '', lead.sourceUrl]),
    ];
    const csv = rows.map((row) => row.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'prospects.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      <form onSubmit={run} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="grid md:grid-cols-3 gap-4">
          <label className="text-xs font-semibold text-slate-600 md:col-span-2">
            Place (city, region or country)
            <input className={field + ' mt-2'} type="text" required placeholder='for example "Austin, Texas" or "Mumbai, India"' value={form.place} onChange={(e) => set({ place: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Country code for phones (ISO 3166-1 alpha-2)
            <input className={field + ' mt-2'} type="text" required maxLength={2} minLength={2} placeholder="US" value={form.countryCode} onChange={(e) => set({ countryCode: e.target.value.toUpperCase() })} />
          </label>
        </div>
        <div className="grid md:grid-cols-4 gap-4">
          {(
            [
              ['sample', 'Leads to collect (1-500)'],
              ['startRadiusKm', 'Start radius km (1-50)'],
              ['maxRadiusKm', 'Max radius km (5-150)'],
            ] as const
          ).map(([key, label]) => (
            <label className="text-xs font-semibold text-slate-600" key={key}>
              {label}
              <input className={field + ' mt-2'} type="number" min={1} max={150} value={form[key]} onChange={(e) => set({ [key]: Number(e.target.value) } as any)} />
            </label>
          ))}
          <label className="text-xs font-semibold text-slate-600">
            Category keywords (optional)
            <input className={field + ' mt-2'} type="text" placeholder="restaurant,bakery,gym" value={form.categories} onChange={(e) => set({ categories: e.target.value })} />
          </label>
        </div>
        <fieldset className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
          <legend className="text-[10px] uppercase tracking-wider font-bold text-slate-400 px-1">Filters</legend>
          {(
            [
              ['includeWithWebsite', 'Include businesses that already have a website'],
              ['allowNoPhone', 'Allow leads without a phone number'],
              ['allowNoName', 'Allow leads without a business name'],
              ['allowNoAddress', 'Allow leads without an address'],
              ['requireEmail', 'Only leads with an email address'],
            ] as const
          ).map(([key, label]) => (
            <label className={checkLabel} key={key}>
              <input className={checkInput} type="checkbox" checked={options[key]} onChange={() => toggle(key)} />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button className={primary} disabled={busy} type="submit">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            {busy ? 'Generating…' : 'Generate leads'}
          </button>
          <p className="text-[10px] text-slate-400">Data source: OpenStreetMap via Overpass (ODbL) · numbers normalised to E.164 · duplicates removed by phone.</p>
        </div>
      </form>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-900">
          {error}
        </div>
      )}

      {result && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              [result.stats.returned, 'Leads collected'],
              [result.stats.withPhone, 'With phone'],
              [result.stats.withEmail, 'With email'],
              [result.stats.withAddress, 'With address'],
              [result.stats.radiusKm + ' km', 'Final radius · ' + result.stats.batches + ' batch(es)'],
            ].map(([value, label]) => (
              <div className="bg-white rounded-2xl border border-slate-200 p-4" key={label}>
                <strong className="text-2xl font-black">{value}</strong>
                <p className="text-[10px] text-slate-500 mt-1">{label}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-sm">Lead list</h2>
            <div className="flex items-center gap-2">
              {onUploadToWhatsApp && (
                <button className={primary} onClick={uploadToWhatsApp} disabled={!result.leads.some((lead) => lead.phone)}>
                  <MessageCircle size={14} />
                  Upload to WhatsApp
                </button>
              )}
              <button className={secondary} onClick={exportCsv} disabled={!result.leads.length}>
                <Download size={14} />
                Export CSV
              </button>
            </div>
          </div>
          {uploadNote && (
            <p role="status" className="text-xs font-semibold text-emerald-700">
              {uploadNote}
            </p>
          )}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-auto max-h-[520px]">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 sticky top-0">
                  <tr>
                    {['Name', 'Category', 'Address', 'Phone', 'Email'].map((label) => (
                      <th key={label} className="text-left font-bold px-4 py-3 border-b border-slate-100 whitespace-nowrap">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.leads.map((lead, index) => (
                    <tr key={lead.sourceUrl + index} className="border-b border-slate-50 hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <a className="font-semibold text-slate-800 hover:text-cyan-700" href={lead.sourceUrl} target="_blank" rel="noreferrer">
                          {lead.name || 'Unnamed business'}
                        </a>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{lead.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{lead.address || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{lead.phone ? lead.phone.replace(/\n/g, ' / ') : '—'}</td>
                      <td className="px-4 py-3">{lead.email || '—'}</td>
                    </tr>
                  ))}
                  {!result.leads.length && (
                    <tr>
                      <td colSpan={5} className="text-center py-10 text-slate-400">
                        <Radar size={20} className="inline-block mr-2" />
                        No leads matched these filters. Widen the radius or relax the filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
          <details className="bg-white border border-slate-200 rounded-2xl p-5">
            <summary className="text-xs font-bold text-slate-500 cursor-pointer">Generation log</summary>
            <ul className="mt-3 space-y-1">
              {result.logs.map((entry, index) => (
                <li key={index} className={'text-xs ' + (entry.level === 'error' ? 'text-rose-600' : 'text-slate-500')}>
                  {entry.message}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

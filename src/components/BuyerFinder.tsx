import React, { useEffect, useState } from 'react';
export function BuyerFinder() {
  const [city, setCity] = useState('Dubai'),
    [country, setCountry] = useState('United Arab Emirates'),
    [report, setReport] = useState<any>({ prospects: [] }),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const call = async (path: string, body?: any) => {
    const response = await fetch(path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Research failed.');
    return data;
  };
  useEffect(() => {
    call('/api/sales/prospects')
      .then(setReport)
      .catch((e) => setMessage(e.message));
  }, []);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('Researching potential business buyers…');
    try {
      const data = await call('/api/sales/run', { city, country });
      setReport(data);
      setMessage(`${data.prospects.length} potential buyers found in ${(data.durationMs / 1000).toFixed(1)} seconds. No messages sent.`);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-5">
      <div className="rounded-2xl bg-slate-950 text-white p-6">
        <h2 className="font-bold text-xl">Find a buyer for LeadPulse21</h2>
        <p className="text-sm text-slate-400 mt-3 leading-6">
          Research potential agency and technology buyers, review why they may fit, and copy an introduction draft. A scheduled worker also researches one market daily. These are prospects, not confirmed customers.
        </p>
        <a className="inline-block mt-4 text-cyan-300 text-sm underline" href="/downloads/LeadPulse21_Project_Core.pdf" download>
          Download the premium project PDF
        </a>
      </div>
      <form onSubmit={run} className="flex flex-wrap gap-4 bg-white border rounded-2xl p-5">
        <label className="text-xs">
          City
          <input required value={city} onChange={(e) => setCity(e.target.value)} className="block border rounded-lg p-3 mt-2" />
        </label>
        <label className="text-xs">
          Country
          <input required value={country} onChange={(e) => setCountry(e.target.value)} className="block border rounded-lg p-3 mt-2" />
        </label>
        <button disabled={busy} className="self-end rounded-lg bg-cyan-500 px-5 py-3 font-bold text-sm disabled:opacity-50">
          {busy ? 'Researching…' : 'Find potential buyers'}
        </button>
      </form>
      {message && (
        <p role="status" className="text-sm text-cyan-800">
          {message}
        </p>
      )}
      {report.createdAt && (
        <p className="text-xs text-slate-500">
          Latest run: {new Date(report.createdAt).toLocaleString()} · {report.city}, {report.country} · Fit scores are estimates.
        </p>
      )}
      {report.warnings?.map((warning: string) => (
        <p key={warning} className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl">
          {warning}. The curated starter prospects remain available for review.
        </p>
      ))}
      <div className="grid lg:grid-cols-2 gap-4">
        {report.prospects?.map((p: any) => (
          <article key={p.id} className="rounded-2xl border bg-white p-5">
            <div className="flex justify-between">
              <h3 className="font-bold">{p.name}</h3>
              <span className="text-xs text-cyan-700">Fit {p.fitScore}/100</span>
            </div>
            <p className="text-xs text-slate-500 my-3 leading-5">{p.reason}</p>
            <p className="text-[10px] text-slate-400 mb-3">
              {p.researchMethod} · {p.websiteReachable === true ? 'Website reached during research' : p.websiteReachable === false ? 'Website check incomplete' : 'Listing evidence; website not checked'}
            </p>
            <a href={/^https?:\/\//i.test(p.website) ? p.website : 'https://' + p.website} target="_blank" rel="noreferrer" className="text-sm text-cyan-700 underline">
              Review business website ↗
            </a>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold">Review introduction draft</summary>
              <p className="whitespace-pre-wrap text-xs leading-6 mt-3">{p.draft}</p>
              <button
                className="mt-3 border rounded-lg px-3 py-2 text-xs"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(p.draft);
                    setMessage('Draft copied. Review it before sending.');
                  } catch {
                    setMessage('Select and copy the draft text manually.');
                  }
                }}
              >
                Copy draft
              </button>
            </details>
          </article>
        ))}
      </div>
      {!report.prospects?.length && <p className="p-8 text-center text-sm text-slate-500">No prospects retained yet. Run a location search above.</p>}
    </section>
  );
}

import React from 'react';
import { ArrowRight, Globe, RefreshCw, Search, StopCircle } from 'lucide-react';
import { PublicSiteScan } from '../PublicSiteScan';
import { countries } from './countries';
import { field, primary, secondary, type Contact, type Filters, type Log } from './styles';
import type { SourceInfo } from '../../types';

type Props = {
  filters: Filters;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  sources: SourceInfo[];
  selected: string[];
  setSelected: React.Dispatch<React.SetStateAction<string[]>>;
  sourceEnabled: (source: SourceInfo) => boolean;
  busy: boolean;
  storageReady: boolean;
  startCampaign: (event: React.FormEvent) => void;
  logs: Log[];
  progress: { processed: number; total: number };
  discoveryUnavailable: boolean;
  add: (incoming: Contact[]) => void;
  onLock: () => void;
  abort: () => void;
};

export function DiscoveryPanel(props: Props) {
  const { filters, setFilters, sources, selected, setSelected, sourceEnabled, busy, storageReady, startCampaign, logs, progress, discoveryUnavailable, add, onLock } = props;
  return (
    <>
      <div className="grid xl:grid-cols-[1.2fr_1fr] gap-5">
        <form onSubmit={startCampaign} className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-5">
            <Globe className="text-cyan-600" />
            <div>
              <h2 className="font-bold">WhatsApp discovery campaign</h2>
              <p className="text-xs text-slate-500 mt-1">Search by location and topic. Enrich the real listings returned.</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              ['country', 'Country', 'Pakistan'],
              ['city', 'City', 'Karachi'],
              ['area', 'Area (optional)', 'Clifton'],
              ['businessNature', 'Category or keyword', 'Restaurants, salons, real estate'],
              ['keywords', 'Extra keywords (optional)', 'Exporters, wedding venues'],
            ].map(([key, label, placeholder]) => (
              <label className="text-xs font-semibold text-slate-600" key={key}>
                {label}
                <input
                  className={field + ' mt-2'}
                  list={key === 'country' ? 'countries' : undefined}
                  name={key}
                  required={['country', 'city', 'businessNature'].includes(key)}
                  placeholder={placeholder}
                  value={(filters as any)[key]}
                  onChange={(e) => setFilters((prev) => ({ ...prev, [key]: e.target.value }))}
                />
              </label>
            ))}
            <label className="text-xs font-semibold text-slate-600">
              Target WhatsApp numbers
              <input
                name="targetLeads"
                className={field + ' mt-2'}
                type="number"
                min="1000"
                max="10000"
                value={filters.targetLeads}
                onChange={(e) => setFilters((prev) => ({ ...prev, targetLeads: Number(e.target.value) }))}
              />
            </label>
          </div>
          <datalist id="countries">
            {countries.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-xs font-bold mb-3">Discovery sources</p>
            <div className="flex flex-wrap gap-2">
              {sources
                .filter((s) => ['osm', 'brave', 'serper', 'google_places', 'opencorporates', 'pickanagency'].includes(s.id))
                .map((s) => (
                  <label key={s.id} className={'text-[10px] rounded-lg border px-3 py-2 flex items-center gap-2 ' + (sourceEnabled(s) ? 'border-slate-200 text-slate-700' : 'border-slate-100 text-slate-400')}>
                    <input
                      type="checkbox"
                      className="accent-cyan-500"
                      disabled={!sourceEnabled(s)}
                      checked={selected.includes(s.id)}
                      onChange={(e) => setSelected((prev) => (e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)))}
                    />
                    {s.name}
                    {!sourceEnabled(s) && ' · key required'}
                  </label>
                ))}
            </div>
            <p className="text-[10px] text-slate-400 mt-3">Add optional search API keys in Sources to widen discovery beyond map listings.</p>
          </div>
          <div className="flex gap-3 mt-6">
            <button disabled={busy || !selected.length || !storageReady} className={primary + ' flex-1'} type="submit">
              <Search size={16} />
              {busy ? 'Discovering & enriching…' : 'Start WhatsApp campaign'}
              <ArrowRight size={15} />
            </button>
            {busy && (
              <button type="button" onClick={props.abort} className={secondary}>
                <StopCircle size={15} />
                Stop
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-3">
            Search target: 1,000–10,000. The scanner checks multiple batches and keeps this tab open while running. Actual results can be below the minimum goal. Only explicit WhatsApp evidence becomes a result. A public
            link does not prove the account is active.
          </p>
        </form>
        <section className="bg-slate-950 rounded-2xl text-slate-300 p-6 border border-slate-800">
          <div className="flex justify-between items-center mb-5">
            <h2 className="font-bold text-white flex gap-2 items-center">
              <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
              Waterfall activity
            </h2>
            <span className="text-[10px] text-cyan-400">
              {progress.processed}/{progress.total} websites
            </span>
          </div>
          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mb-5">
            <div className="bg-cyan-400 h-full transition-all" style={{ width: progress.total ? `${(progress.processed / progress.total) * 100}%` : '0%' }} />
          </div>
          <div className="space-y-3 max-h-[480px] overflow-auto" aria-live="polite">
            {!logs.length && (
              <p className="text-sm text-slate-500 leading-7">Choose a country, city and topic to start. Your selected APIs discover listings, then the engine checks their public contact pages for WhatsApp numbers.</p>
            )}
            {logs.map((entry, i) => (
              <div key={i} className="text-xs border-b border-slate-800 pb-3">
                <span className={entry.level === 'error' ? 'text-amber-400' : entry.level === 'success' ? 'text-emerald-400' : 'text-cyan-400'}>{entry.source}</span>
                <p className="text-slate-400 mt-1 leading-5">{entry.message}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section id="direct-website-scan">
        {discoveryUnavailable && (
          <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Listing service unavailable</strong>
            <p className="mt-2">
              Your saved contacts are safe. Enter known business website addresses below to scan independently of the map service. Retry the campaign in 3 minutes. No contacts are generated when a source is unavailable.
            </p>
          </div>
        )}
        <PublicSiteScan onContacts={add} onLock={onLock} />
      </section>
    </>
  );
}

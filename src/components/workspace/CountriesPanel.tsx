import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Flag, Search, X } from 'lucide-react';
import { field, primary, secondary } from './styles';

// World country information tool: search, region filter and A-Z sorting over
// the shared country catalogue (mledoze/countries dataset + World Bank population).
type Country = {
  name: string;
  officialName: string;
  code: string;
  code3: string;
  capital: string[];
  region: string;
  subregion: string;
  population: number | null;
  areaKm2: number | null;
  flagSvg: string;
  flagAlt: string;
  languages: string[];
  currencies: { code: string; name: string; symbol: string }[];
  callingCode: string;
  mapUrl: string;
};

const REGIONS = ['all', 'africa', 'americas', 'asia', 'europe', 'oceania'] as const;
const REGION_LABELS: Record<string, string> = { all: 'All', africa: 'Africa', americas: 'Americas', asia: 'Asia', europe: 'Europe', oceania: 'Oceania' };
const numberFormat = new Intl.NumberFormat('en-US');

const statCard = 'bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-4';

export function CountriesPanel({ api }: { api: (path: string, body?: any, signal?: AbortSignal) => Promise<any> }) {
  const [countries, setCountries] = useState<Country[]>([]),
    [search, setSearch] = useState(''),
    [region, setRegion] = useState<string>('all'),
    [direction, setDirection] = useState<'asc' | 'desc'>('asc'),
    [selected, setSelected] = useState<Country | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);

  useEffect(() => {
    const request = new AbortController();
    api('/api/tools/countries', undefined, request.signal)
      .then((data) => setCountries(data.countries))
      .catch((e: any) => setError(e.name === 'AbortError' ? '' : e.message))
      .finally(() => setLoading(false));
    return () => request.abort();
  }, [api]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return countries
      .filter((country) => (region === 'all' || country.region.toLowerCase() === region) && (!term || [country.name, country.officialName, ...country.capital, country.code].join(' ').toLowerCase().includes(term)))
      .sort((a, b) => (direction === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));
  }, [countries, search, region, direction]);

  const filteredPopulation = visible.reduce((sum, country) => sum + (country.population || 0), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          [visible.length, 'Countries shown', Flag],
          [new Set(visible.map((c) => c.region).filter(Boolean)).size, 'Regions covered', Flag],
          [numberFormat.format(filteredPopulation), 'Combined population', Flag],
        ].map(([value, label, Icon]: any) => (
          <div className={statCard} key={label}>
            <div className="rounded-xl p-3 bg-cyan-50 text-cyan-600">
              <Icon size={20} />
            </div>
            <div>
              <strong className="text-2xl font-black">{value}</strong>
              <p className="text-[10px] text-slate-500 mt-1">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={field + ' pl-9'} type="text" placeholder="Search by name, official name, capital or code" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search countries" />
          </label>
          <div className="flex gap-1">
            <button className={secondary + (direction === 'asc' ? ' bg-cyan-50 text-cyan-700 border-cyan-200' : '')} onClick={() => setDirection('asc')} aria-label="Sort A to Z" title="Sort A to Z">
              <ArrowLeft size={14} />
            </button>
            <button className={secondary + (direction === 'desc' ? ' bg-cyan-50 text-cyan-700 border-cyan-200' : '')} onClick={() => setDirection('desc')} aria-label="Sort Z to A" title="Sort Z to A">
              <ArrowRight size={14} />
            </button>
          </div>
          <select className={field + ' w-auto'} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Filter by region">
            {REGIONS.map((value) => (
              <option key={value} value={value}>
                {REGION_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-900">
          {error}
        </div>
      )}
      {loading && <div className="text-center p-10 text-sm text-slate-400">Loading the world country catalogue…</div>}

      {!loading && !selected && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {visible.map((country) => (
            <button
              key={country.code}
              onClick={() => setSelected(country)}
              className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-cyan-300 hover:shadow-sm transition"
              aria-label={'Open details for ' + country.name}
            >
              <img src={country.flagSvg} alt={country.flagAlt || country.name + ' flag'} className="h-14 w-full object-cover rounded border border-slate-100" loading="lazy" />
              <strong className="block text-sm mt-3">{country.name}</strong>
              <span className="text-[10px] text-slate-500 block mt-1">{country.capital[0] || 'Capital not specified'}</span>
              <span className="text-[10px] text-slate-400 block mt-2">
                {country.population === null ? 'Population n/a' : numberFormat.format(country.population)} · {country.region || '—'}
              </span>
            </button>
          ))}
          {!visible.length && <div className="col-span-full text-center p-10 text-sm text-slate-400">No countries match your search.</div>}
        </div>
      )}

      {selected && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <img src={selected.flagSvg} alt={selected.flagAlt || selected.name + ' flag'} className="h-14 w-24 object-cover rounded border border-slate-100" />
              <div>
                <h2 className="text-xl font-extrabold">{selected.name}</h2>
                <p className="text-xs text-slate-500 mt-1">{selected.officialName}</p>
              </div>
            </div>
            <button className={secondary} onClick={() => setSelected(null)} aria-label="Back to the country list">
              <X size={14} />
              Back
            </button>
          </div>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
            {[
              ['Capital', selected.capital.join(', ') || 'Not specified'],
              ['Region', [selected.region, selected.subregion].filter(Boolean).join(' · ') || '—'],
              ['Population', selected.population === null ? '—' : numberFormat.format(selected.population)],
              ['Area', selected.areaKm2 ? numberFormat.format(Math.round(selected.areaKm2)) + ' km²' : '—'],
              ['Languages', selected.languages.join(', ') || '—'],
              ['Currencies', selected.currencies.map((currency) => [currency.name, currency.code].filter(Boolean).join(' ') + (currency.symbol ? ` (${currency.symbol})` : '')).join(', ') || '—'],
              ['Calling code', selected.callingCode || '—'],
              ['ISO codes', [selected.code, selected.code3].filter(Boolean).join(' / ')],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <dt className="text-[10px] uppercase tracking-wider font-bold text-slate-400">{label}</dt>
                <dd className="text-sm text-slate-800 mt-1 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {selected.mapUrl && (
            <a className={primary + ' mt-6'} href={selected.mapUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={14} />
              Open in maps
            </a>
          )}
        </section>
      )}
    </div>
  );
}

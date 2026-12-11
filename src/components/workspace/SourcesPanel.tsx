import { ExternalLink, KeyRound } from 'lucide-react';
import { field, secondary } from './styles';
import type { SourceInfo } from '../../types';

type Props = {
  sources: SourceInfo[];
  keys: Record<string, string>;
  changeKey: (key: string, value: string) => void;
  sourceEnabled: (source: SourceInfo) => boolean;
};

const PROVIDERS: [string, string, string][] = [
  ['brave', 'Brave Search', 'https://api-dashboard.search.brave.com'],
  ['serper', 'Serper Google Search', 'https://serper.dev'],
  ['googlePlaces', 'Google Places', 'https://console.cloud.google.com'],
  ['openCorporates', 'OpenCorporates', 'https://opencorporates.com'],
  ['wassenger', 'Wassenger', 'https://app.wassenger.com/developers/apikeys'],
];

export function SourcesPanel(props: Props) {
  const { sources, keys, changeKey, sourceEnabled } = props;
  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <h2 className="font-bold mb-2 flex items-center gap-2">
          <KeyRound size={18} className="text-cyan-600" />
          Optional API connections
        </h2>
        <p className="text-xs text-slate-500 mb-5">Keys stay in memory for this session and are sent only to this app and the selected provider. Reloading clears them.</p>
        <div className="grid md:grid-cols-2 gap-4">
          {PROVIDERS.map(([key, label, url]) => (
            <label className="text-xs font-semibold text-slate-600" key={key}>
              {label}
              <div className="flex gap-2 mt-2">
                <input className={field} type="password" autoComplete="off" placeholder="Paste your API key here" value={keys[key] || ''} onChange={(e) => changeKey(key, e.target.value)} />
                <a href={url} target="_blank" rel="noreferrer" className={secondary} aria-label={'Open ' + label + ' dashboard'}>
                  <ExternalLink size={14} />
                </a>
              </div>
            </label>
          ))}
        </div>
        <p className="text-[10px] text-slate-400 mt-4">OpenStreetMap needs no key. Provider subscriptions and quotas apply to optional APIs.</p>
      </section>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sources.map((s) => (
          <div className="bg-white border border-slate-200 rounded-xl p-5" key={s.id}>
            <div className="flex justify-between gap-2">
              <strong className="text-xs">{s.name}</strong>
              <span className={'text-[9px] px-2 py-1 rounded whitespace-nowrap ' + (sourceEnabled(s) ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                {sourceEnabled(s) ? 'Ready to query' : 'Not configured'}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 mt-3">{Array.isArray(s.countryCoverage) ? s.countryCoverage.join(', ') : 'Worldwide coverage'}</p>
            <p className="text-[10px] text-slate-500 mt-2 leading-5">{s.lastError || s.accessMethod}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { CloudSun, Droplets, Gauge, RefreshCw, Thermometer, Wind } from 'lucide-react';
import { field, primary, secondary } from './styles';

// Weather tool: pick a region and country, then read the current conditions
// from the server-side OpenWeatherMap proxy (same flow as the integrated
// Weather app: region -> country -> details).
type Country = { name: string; capital: string[]; lat: number; lon: number; flagSvg: string; region: string };
type Weather = {
  place: string;
  country: string;
  condition: string;
  description: string;
  icon: string;
  tempC: number;
  feelsLikeC: number;
  tempMinC: number;
  tempMaxC: number;
  humidityPct: number;
  pressureHpa: number;
  windMs: number;
  visibilityKm: number | null;
  observedAt: string;
};

const REGIONS = ['africa', 'americas', 'antarctic', 'asia', 'europe', 'oceania'] as const;
const REGION_LABELS: Record<string, string> = { africa: 'Africa', americas: 'Americas', antarctic: 'Antarctic', asia: 'Asia', europe: 'Europe', oceania: 'Oceania' };
const card = 'rounded-xl border border-slate-100 bg-slate-50 p-4';
const weatherIconUrl = (icon: string) => `https://openweathermap.org/img/wn/${icon}@2x.png`;

export function WeatherPanel({ api }: { api: (path: string, body?: any, signal?: AbortSignal) => Promise<any> }) {
  const [region, setRegion] = useState<string>('asia'),
    [countries, setCountries] = useState<Country[]>([]),
    [loadedRegion, setLoadedRegion] = useState(''),
    [selected, setSelected] = useState<Country | null>(null),
    [weather, setWeather] = useState<Weather | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const loadingCountries = loadedRegion !== region;

  useEffect(() => {
    const request = new AbortController();
    api('/api/tools/countries?region=' + region, undefined, request.signal)
      .then((data) => setCountries(data.countries))
      .catch((e: any) => {
        if (e.name !== 'AbortError') setError(e.message);
      })
      .finally(() => setLoadedRegion(region));
    return () => request.abort();
  }, [api, region]);

  const load = async (country: Country) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setWeather(null);
    setSelected(country);
    try {
      setWeather(await api(`/api/tools/weather?lat=${country.lat}&lon=${country.lon}`));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Region
            <select className={field + ' mt-2'} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
              {REGIONS.map((value) => (
                <option key={value} value={value}>
                  {REGION_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-slate-500 flex-1 min-w-[200px]">Choose a country to read its current conditions. Weather comes from the OpenWeatherMap current-conditions endpoint, in metric units.</p>
        </div>
      </section>

      {loadingCountries ? (
        <div className="text-center p-10 text-sm text-slate-400">Loading countries…</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {countries.map((country) => (
            <button
              key={country.name}
              onClick={() => load(country)}
              disabled={busy}
              className={'bg-white border rounded-xl p-4 text-left transition disabled:opacity-50 ' + (selected?.name === country.name ? 'border-cyan-400 ring-2 ring-cyan-100' : 'border-slate-200 hover:border-cyan-300')}
              aria-label={'Load weather for ' + country.name}
            >
              <img src={country.flagSvg} alt={country.name + ' flag'} className="h-10 w-full object-cover rounded border border-slate-100" loading="lazy" />
              <strong className="block text-xs mt-2">{country.name}</strong>
              <span className="text-[10px] text-slate-400">{country.capital[0] || '—'}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-900">
          {error}
        </div>
      )}

      {selected && weather && (
        <section className="bg-gradient-to-br from-slate-950 to-sky-900 text-white rounded-2xl p-6 border border-cyan-900/40">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {weather.icon && <img src={weatherIconUrl(weather.icon)} alt={weather.description} className="h-16 w-16" />}
              <div>
                <h2 className="text-xl font-extrabold">
                  {weather.place}
                  {weather.country ? ', ' + weather.country : ''}
                </h2>
                <p className="text-xs text-cyan-200 capitalize mt-1">{weather.description || weather.condition}</p>
                <p className="text-[10px] text-slate-400 mt-1">Country centre conditions · observed {new Date(weather.observedAt).toLocaleString()}</p>
              </div>
            </div>
            <button className={secondary + ' border-slate-600 bg-slate-900/60 text-slate-200 hover:bg-slate-800'} onClick={() => load(selected)} disabled={busy}>
              {busy ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Refresh
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
            {[
              ['Temperature', Math.round(weather.tempC) + ' °C', Thermometer],
              ['Feels like', Math.round(weather.feelsLikeC) + ' °C', Thermometer],
              ['Min / Max', Math.round(weather.tempMinC) + ' / ' + Math.round(weather.tempMaxC) + ' °C', CloudSun],
              ['Humidity', weather.humidityPct + ' %', Droplets],
              ['Pressure', weather.pressureHpa + ' hPa', Gauge],
              ['Wind', weather.windMs + ' m/s', Wind],
              ['Visibility', weather.visibilityKm === null ? '—' : weather.visibilityKm + ' km', CloudSun],
            ].map(([label, value, Icon]: any) => (
              <div className={card} key={label}>
                <Icon size={16} className="text-cyan-600" />
                <p className="text-lg font-black mt-2">{value}</p>
                <p className="text-[10px] text-slate-500 mt-1">{label}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {selected && busy && <div className="text-center p-6 text-sm text-slate-400">Reading current conditions for {selected.name}…</div>}
      {!selected && !error && !busy && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-400">
          Select a country above to load live conditions
          <div className="mt-4">
            <span className={primary + ' pointer-events-none opacity-60'}>
              <CloudSun size={14} />
              Weather details
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

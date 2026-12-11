// Country information proxy behind the PIN gate, shared by the World country
// info and Weather tools. The original source (restcountries.com v3.1) is
// deprecated, so the same open dataset is served from its canonical home:
// the mledoze/countries catalogue via jsDelivr (MIT/OFL licensed), enriched
// with latest population figures from the free World Bank indicators API.
// Flag images come from flagcdn.com, the same CDN restcountries used.
import { ValidationError } from '../validate.js';

export interface CountrySummary {
  name: string;
  officialName: string;
  code: string;
  code3: string;
  capital: string[];
  region: string;
  subregion: string;
  population: number | null;
  areaKm2: number | null;
  lat: number;
  lon: number;
  flagSvg: string;
  flagAlt: string;
  languages: string[];
  currencies: { code: string; name: string; symbol: string }[];
  callingCode: string;
  mapUrl: string;
}

const REGIONS = ['africa', 'americas', 'antarctic', 'asia', 'europe', 'oceania'] as const;
const DATASET_URL = 'https://cdn.jsdelivr.net/gh/mledoze/countries@master/dist/countries.json';
const POPULATION_URL = 'https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&mrnev=1&per_page=400';
const CACHE_TTL = 900000; // 15 minutes; both datasets change at most yearly.

let cache: { at: number; data: CountrySummary[] } | null = null;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function listOfNames(value: unknown): string[] {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? Object.values(value as Record<string, any>)
        .map((entry) => (entry && typeof entry === 'object' ? String((entry as any).name ?? '') : String(entry)))
        .filter(Boolean)
    : [];
}

export function normalizeRegion(raw: string | null | undefined): string {
  const region = (raw || '').trim().toLowerCase();
  if (!region) return '';
  if (!(REGIONS as readonly string[]).includes(region)) throw new ValidationError(`region must be one of: all, ${REGIONS.join(', ')}.`);
  return region;
}

export function flagUrl(code: string): string {
  return `https://flagcdn.com/${code.toLowerCase()}.svg`;
}

export function toCountrySummary(item: any, population: number | null = null): CountrySummary {
  const latlng = Array.isArray(item?.latlng) ? item.latlng : [];
  const currencies = item?.currencies && typeof item.currencies === 'object' ? item.currencies : {};
  const idd = item?.idd ?? {},
    suffixes = Array.isArray(idd.suffixes) ? idd.suffixes : [];
  const name = text(item?.name?.common);
  return {
    name,
    officialName: text(item?.name?.official),
    code: text(item?.cca2),
    code3: text(item?.cca3),
    capital: Array.isArray(item?.capital) ? item.capital.map(text).filter(Boolean) : [],
    region: text(item?.region),
    subregion: text(item?.subregion),
    population,
    areaKm2: typeof item?.area === 'number' ? item.area : null,
    lat: typeof latlng[0] === 'number' ? latlng[0] : 0,
    lon: typeof latlng[1] === 'number' ? latlng[1] : 0,
    flagSvg: item?.cca2 ? flagUrl(item.cca2) : '',
    flagAlt: name ? `Flag of ${name}` : '',
    languages: listOfNames(item?.languages),
    currencies: Object.entries(currencies).map(([code, value]) => ({ code, name: text((value as any)?.name), symbol: text((value as any)?.symbol) })),
    callingCode: text(idd.root) + (suffixes.length === 1 ? suffixes[0] : suffixes.length > 1 ? suffixes[0] + '-…' : ''),
    mapUrl: name ? 'https://www.google.com/maps/place/' + encodeURIComponent(name) : '',
  };
}

/** Latest population per ISO-3 code from the World Bank indicators API. */
export function populationByCode(payload: any): Map<string, number> {
  const rows = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
  const map = new Map<string, number>();
  for (const row of rows) {
    const code = String(row?.countryiso3code ?? '').toUpperCase(),
      value = row?.value;
    if (code.length === 3 && typeof value === 'number' && Number.isFinite(value) && !map.has(code)) map.set(code, value);
  }
  return map;
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<any> {
  const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Country catalogue is unavailable right now (HTTP ' + response.status + ').');
  return response.json();
}

export async function listCountries(regionInput: string | null | undefined, fetchImpl: typeof fetch = fetch): Promise<CountrySummary[]> {
  const region = normalizeRegion(regionInput);
  if (cache && Date.now() - cache.at < CACHE_TTL) {
    return region ? cache.data.filter((country) => country.region.toLowerCase() === region) : cache.data;
  }
  const [dataset, population] = await Promise.all([fetchJson(DATASET_URL, fetchImpl), fetchJson(POPULATION_URL, fetchImpl).catch(() => null)]);
  if (!Array.isArray(dataset)) throw Error('Country catalogue returned an unexpected payload.');
  const populations = population ? populationByCode(population) : new Map<string, number>();
  const countries = dataset
    .map((item: any) => toCountrySummary(item, populations.get(String(item?.cca3 ?? '').toUpperCase()) ?? null))
    .filter((country) => country.name && country.code)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (countries.length) cache = { at: Date.now(), data: countries };
  return region ? countries.filter((country) => country.region.toLowerCase() === region) : countries;
}

/** Clears the in-memory catalogue cache; used by the offline test suite. */
export function resetCountriesCache(): void {
  cache = null;
}

// Current-weather proxy behind the PIN gate, ported from the integrated
// Weather tool (OpenStreetMap-region country picker + OpenWeatherMap current
// conditions). The API key stays server-side so it is never shipped to the
// browser; deployments set OPENWEATHER_API_KEY in the environment.
import { ValidationError } from '../validate.js';

export interface WeatherReading {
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
}

const CACHE_TTL = 600000; // 10 minutes; current conditions change slowly.
const cache = new Map<string, { at: number; reading: WeatherReading }>();

export function coordinates(rawLat: string | null, rawLon: string | null): { lat: number; lon: number } {
  const lat = Number(rawLat),
    lon = Number(rawLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new ValidationError('Provide lat in -90..90 and lon in -180..180.');
  return { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 };
}

export function toWeatherReading(payload: any): WeatherReading {
  const current = payload?.main ?? {},
    wind = payload?.wind ?? {},
    weather = Array.isArray(payload?.weather) ? (payload.weather[0] ?? {}) : {};
  return {
    place: String(payload?.name ?? ''),
    country: String(payload?.sys?.country ?? ''),
    condition: String(weather.main ?? ''),
    description: String(weather.description ?? ''),
    icon: String(weather.icon ?? ''),
    tempC: typeof current.temp === 'number' ? current.temp : Number.NaN,
    feelsLikeC: typeof current.feels_like === 'number' ? current.feels_like : Number.NaN,
    tempMinC: typeof current.temp_min === 'number' ? current.temp_min : Number.NaN,
    tempMaxC: typeof current.temp_max === 'number' ? current.temp_max : Number.NaN,
    humidityPct: typeof current.humidity === 'number' ? current.humidity : Number.NaN,
    pressureHpa: typeof current.pressure === 'number' ? current.pressure : Number.NaN,
    windMs: typeof wind.speed === 'number' ? wind.speed : Number.NaN,
    visibilityKm: typeof payload?.visibility === 'number' ? payload.visibility / 1000 : null,
    observedAt: typeof payload?.dt === 'number' ? new Date(payload.dt * 1000).toISOString() : new Date().toISOString(),
  };
}

export async function currentWeather(rawLat: string | null, rawLon: string | null, apiKey: string, fetchImpl: typeof fetch = fetch): Promise<WeatherReading> {
  if (!apiKey) throw new ValidationError('Weather lookup is not configured. Set OPENWEATHER_API_KEY to enable it.');
  const { lat, lon } = coordinates(rawLat, rawLon);
  const cacheKey = lat + ',' + lon,
    cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.reading;
  const url = 'https://api.openweathermap.org/data/2.5/weather?units=metric&lat=' + lat + '&lon=' + lon + '&appid=' + encodeURIComponent(apiKey);
  const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (response.status === 401) throw Error('OpenWeatherMap rejected the configured API key.');
  if (response.status === 404) throw Error('No weather station covers those coordinates.');
  if (!response.ok) throw Error('Weather service is unavailable right now (HTTP ' + response.status + ').');
  const reading = toWeatherReading(await response.json());
  if (Number.isNaN(reading.tempC)) throw Error('Weather service returned an unexpected payload.');
  cache.set(cacheKey, { at: Date.now(), reading });
  return reading;
}

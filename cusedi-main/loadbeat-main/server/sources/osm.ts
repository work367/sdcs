import { USER_AGENT } from '../config.js';
import type { ProviderAdapter, RawDiscoveredBusiness } from '../compliance.js';
import { INITIAL_SOURCES } from '../compliance.js';
const endpoints = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
const unavailableUntil = new Map<string, number>();
export class OpenStreetMapProvider implements ProviderAdapter {
  info = { ...INITIAL_SOURCES.find((s) => s.id === 'osm')!, foundCount: 0, requestCount: 0, successRate: 0 };
  isConfigured() {
    return true;
  }
  getQuota() {
    return { used: this.info.requestCount, total: 'Overpass fair use' };
  }
  async healthCheck() {
    try {
      const res = await fetch(endpoints[0] + '?data=' + encodeURIComponent('[out:json][timeout:5];node(1);out;'), { signal: AbortSignal.timeout(7000) });
      return { ok: res.ok, message: res.ok ? 'Overpass responded' : 'HTTP ' + res.status };
    } catch {
      return { ok: false, message: 'Overpass unavailable' };
    }
  }
  private selectors(nature: string) {
    if (/marketing agency|digital agency|advertising agency/i.test(nature)) return ['["office"="advertising_agency"]', '["office"="it"]', '["name"~"marketing|digital agency|advertising",i]'];
    if (/restaurant|food|dining|pizza/i.test(nature)) return ['["amenity"~"^(restaurant|fast_food|food_court)$"]'];
    if (/cafe|coffee|bakery/i.test(nature)) return ['["amenity"="cafe"]', '["shop"="bakery"]'];
    if (/hotel|hostel|resort/i.test(nature)) return ['["tourism"~"^(hotel|guest_house|hostel|motel)$"]'];
    if (/property|real.?estate|broker/i.test(nature)) return ['["office"="estate_agent"]'];
    if (/salon|hair|beauty|barber/i.test(nature)) return ['["shop"~"^(hairdresser|beauty)$"]'];
    if (/clinic|health|dentist|pharmacy/i.test(nature)) return ['["amenity"~"^(clinic|doctors|dentist|pharmacy)$"]'];
    if (/shop|retail|store/i.test(nature)) return ['["shop"]'];
    if (/car|repair|garage/i.test(nature)) return ['["shop"~"^(car|car_repair|motorcycle)$"]'];
    if (/all|any|business|service/i.test(nature)) return ['["amenity"]', '["shop"]', '["office"]'];
    const term = nature.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 60);
    return [`["name"~${JSON.stringify(term)},i]`];
  }
  async search(filters: Parameters<ProviderAdapter['search']>[0]): Promise<RawDiscoveredBusiness[]> {
    if (endpoints.every((endpoint) => (unavailableUntil.get(endpoint) || 0) > Date.now())) throw Error('Map listing service is cooling down after an upstream failure. Retry in a few minutes.');
    const location = [filters.area, filters.city, filters.country].filter(Boolean).join(', ');
    const geoUrl = 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=' + encodeURIComponent(location);
    const cache = (globalThis as any).caches?.default;
    let geo: Response | undefined = cache ? await cache.match(new Request(geoUrl)) : undefined;
    if (!geo) {
      geo = await fetch(geoUrl, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(12000) });
      if (geo.ok && cache) {
        const copy = new Response(await geo.clone().text(), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public,max-age=86400' } });
        await cache.put(new Request(geoUrl), copy);
      }
    }
    if (!geo.ok) throw Error('OpenStreetMap geocoding: HTTP ' + geo.status);
    const places = (await geo.json()) as any[];
    const place = places[0];
    if (!place?.boundingbox) throw Error('Location not found. Use a city and full country name.');
    const bbox: number[] = place.boundingbox.map(Number);
    if (bbox.some((n: number) => !Number.isFinite(n))) throw Error('Invalid location bounds.');
    let [south, north, west, east] = bbox;
    const batch = filters.batchIndex ?? 0;
    if (batch > 0) {
      const tile = batch - 1,
        row = Math.floor(tile / 8),
        column = tile % 8;
      const height = (north - south) / 8,
        width = (east - west) / 8;
      south += row * height;
      north = south + height;
      west += column * width;
      east = west + width;
    }
    const box = [south, west, north, east].join(',');
    const selectors = this.selectors(filters.businessNature + ' ' + (filters.keywords || ''));
    const direct = selectors.flatMap((s) => [`nwr${s}["name"]["contact:whatsapp"](${box});`, `nwr${s}["name"]["whatsapp"](${box});`]).join('');
    const regular = selectors.map((s) => `nwr${s}["name"](${box});`).join('');
    const limit = Math.min(250, Math.max(1, filters.limit));
    // Prioritize explicit WhatsApp tags without losing website-only enrichment candidates.
    const query = `[out:json][timeout:8];(${direct})->.wa;(${regular})->.all;.wa out center ${limit};(.all;-.wa;);out center ${limit};`;
    let data: any,
      last = 'Overpass did not respond';
    for (const endpoint of endpoints) {
      if ((unavailableUntil.get(endpoint) || 0) > Date.now()) {
        last = 'Map listing service is cooling down after an upstream failure. Retry in a few minutes.';
        continue;
      }
      this.info.requestCount++;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          last = 'Overpass HTTP ' + res.status;
          if (res.status === 429 || res.status >= 500) unavailableUntil.set(endpoint, Date.now() + 180000);
          continue;
        }
        data = await res.json();
        if (data.remark && !data.elements?.length) {
          last = data.remark;
          continue;
        }
        unavailableUntil.delete(endpoint);
        break;
      } catch (e: any) {
        last = e.message;
        unavailableUntil.set(endpoint, Date.now() + 180000);
      }
    }
    if (!Array.isArray(data?.elements)) throw Error(last);
    const unique = new Map<string, RawDiscoveredBusiness>();
    for (const item of data.elements) {
      const t = item.tags || {},
        name = t.name || t['name:en'];
      if (!name) continue;
      const sourceUrl = `https://www.openstreetmap.org/${item.type}/${item.id}`;
      unique.set(sourceUrl, {
        businessName: name,
        category: t.amenity || t.shop || t.office || t.tourism || filters.businessNature,
        country: filters.country,
        city: filters.city,
        area: t['addr:suburb'] || filters.area,
        address: [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], filters.city, filters.country].filter(Boolean).join(', '),
        coordinates: { lat: item.lat ?? item.center?.lat, lng: item.lon ?? item.center?.lon },
        website: t['contact:website'] || t.website || '',
        phone: t['contact:phone'] || t.phone || t['contact:mobile'] || '',
        source: 'OpenStreetMap',
        sourceUrl,
        whatsAppHint: t['contact:whatsapp'] || t.whatsapp || '',
        rawTags: t,
      });
    }
    const results = [...unique.values()].sort((a, b) => Number(!!b.whatsAppHint) - Number(!!a.whatsAppHint)).slice(0, limit);
    this.info.foundCount += results.length;
    this.info.lastSuccess = new Date().toISOString();
    return results;
  }
}

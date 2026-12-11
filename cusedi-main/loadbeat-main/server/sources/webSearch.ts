import type { ProviderAdapter, RawDiscoveredBusiness } from '../compliance.js';
import type { SourceInfo } from '../../src/types.js';
import { extractContactsFromHtml } from '../engine/contactExtractor.js';
export type LiveSourceKeys = { brave?: string; serper?: string; googlePlaces?: string; openCorporates?: string };
export class WebSearchProvider implements ProviderAdapter {
  info: SourceInfo;
  constructor(
    private id: 'brave' | 'serper' | 'google_places',
    private key = ''
  ) {
    const name = { brave: 'Brave Search API', serper: 'Google Search via Serper', google_places: 'Google Places API' }[id];
    this.info = {
      id,
      name,
      category: 'SEARCH_DISCOVERY',
      purpose: ['DISCOVERY', 'CONTACT'],
      countryCoverage: 'GLOBAL',
      status: key ? 'ACTIVE' : 'NOT_CONFIGURED',
      priority: id === 'google_places' ? 2 : 1,
      freeQuota: 'Your provider quota',
      foundCount: 0,
      requestCount: 0,
      successRate: 0,
      accessMethod: 'Official authenticated API',
      termsUrl: id === 'brave' ? 'https://api.search.brave.com/' : id === 'serper' ? 'https://serper.dev/' : 'https://developers.google.com/maps/documentation/places/web-service',
      license: 'Provider API terms',
      robotsPolicy: 'API access',
      allowedAutomation: true,
      requiresApiKey: true,
      hasApiKey: !!key,
    };
  }
  isConfigured() {
    return !!this.key;
  }
  getQuota() {
    return { used: this.info.requestCount, total: 'Provider account quota' };
  }
  async healthCheck() {
    return { ok: !!this.key, message: this.key ? 'Key supplied; verified when a search runs.' : 'API key required' };
  }
  async search(filters: Parameters<ProviderAdapter['search']>[0]): Promise<RawDiscoveredBusiness[]> {
    if (!this.key) return [];
    const batch = filters.batchIndex || 0;
    if ((this.id === 'google_places' && batch > 0) || (this.id === 'brave' && batch >= 10)) return [];
    const q = [filters.businessNature, filters.keywords, filters.area, filters.city, filters.country, 'WhatsApp'].filter(Boolean).join(' ');
    let response: Response;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.id === 'brave') {
      headers['X-Subscription-Token'] = this.key;
      response = await fetch('https://api.search.brave.com/res/v1/web/search?q=' + encodeURIComponent(q) + '&count=20&offset=' + batch, { headers, signal: AbortSignal.timeout(15000) });
    } else if (this.id === 'serper') {
      headers['X-API-KEY'] = this.key;
      headers['Content-Type'] = 'application/json';
      response = await fetch('https://google.serper.dev/search', { method: 'POST', headers, body: JSON.stringify({ q, num: Math.min(filters.limit, 100), page: batch + 1 }), signal: AbortSignal.timeout(15000) });
    } else {
      headers['X-Goog-Api-Key'] = this.key;
      headers['X-Goog-FieldMask'] = 'places.id,places.displayName,places.formattedAddress,places.websiteUri,places.internationalPhoneNumber';
      headers['Content-Type'] = 'application/json';
      response = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers,
        body: JSON.stringify({ textQuery: [filters.businessNature, filters.keywords, filters.area, filters.city, filters.country].filter(Boolean).join(' '), pageSize: Math.min(20, filters.limit) }),
        signal: AbortSignal.timeout(15000),
      });
    }
    this.info.requestCount++;
    if (!response.ok) throw Error(`${this.info.name}: HTTP ${response.status}. Check the key, quota and provider access.`);
    const data = (await response.json()) as any;
    const items = this.id === 'brave' ? data.web?.results || [] : this.id === 'serper' ? data.organic || [] : data.places || [];
    const results = items.slice(0, filters.limit).map((item: any) => {
      const website = item.url || item.link || item.websiteUri || '';
      const snippet = item.description || item.snippet || '';
      const found = extractContactsFromHtml(website + '\n' + snippet, website, filters.country);
      return {
        businessName: item.title || item.displayName?.text || 'Public listing',
        category: filters.businessNature,
        country: filters.country,
        city: filters.city,
        area: filters.area,
        address: item.formattedAddress || '',
        website: /chat\.whatsapp\.com|wa\.me\//i.test(website) ? '' : website,
        phone: item.internationalPhoneNumber || '',
        source: this.info.name,
        sourceUrl: website || `https://www.google.com/maps/search/?api=1&query_place_id=${item.id}`,
        whatsAppHint: found.whatsAppNumber,
        rawTags: { publicSnippet: snippet, whatsAppNumbers: JSON.stringify(found.whatsAppNumbers || []) },
      } satisfies RawDiscoveredBusiness;
    });
    this.info.foundCount += results.length;
    this.info.lastSuccess = new Date().toISOString();
    return results;
  }
}

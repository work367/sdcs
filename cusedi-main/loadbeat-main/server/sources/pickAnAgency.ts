import type { ProviderAdapter, RawDiscoveredBusiness } from '../compliance.js';
import type { SourceInfo } from '../../src/types.js';
import { boundedText } from '../pinGate.js';
const facets = ['', 'SEO', 'Social Media Marketing', 'Paid Advertising', 'Web Design', 'Web Development', 'Branding', 'Content Marketing', 'Digital Marketing', 'PPC'];
export class PickAnAgencyProvider implements ProviderAdapter {
  info: SourceInfo = {
    id: 'pickanagency',
    name: 'Pick an Agency',
    category: 'SEARCH_DISCOVERY',
    purpose: ['DISCOVERY'],
    countryCoverage: 'GLOBAL',
    status: 'ACTIVE',
    priority: 1,
    freeQuota: '25 records per query; fair use',
    foundCount: 0,
    requestCount: 0,
    successRate: 0,
    accessMethod: 'Public read-only directory API; agency categories only',
    termsUrl: 'https://www.pickanagency.com/developers',
    license: 'CC BY 4.0; link attribution retained',
    robotsPolicy: 'Official public API',
    allowedAutomation: true,
    requiresApiKey: false,
    hasApiKey: false,
  };
  isConfigured() {
    return true;
  }
  getQuota() {
    return { used: this.info.requestCount, total: 'Public fair use' };
  }
  async healthCheck() {
    return { ok: true, message: 'No key required. Availability is checked during searches.' };
  }
  async search(filters: Parameters<ProviderAdapter['search']>[0]): Promise<RawDiscoveredBusiness[]> {
    const batch = filters.batchIndex || 0;
    if (batch >= facets.length) return [];
    const query = new URLSearchParams({ country: filters.country, city: filters.city, limit: '25' });
    if (facets[batch]) query.set('service', facets[batch]);
    if (filters.keywords) query.set('q', filters.keywords);
    const response = await fetch('https://www.pickanagency.com/api/v1/search?' + query, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    this.info.requestCount++;
    if (!response.ok) throw Error('Pick an Agency HTTP ' + response.status);
    const data = JSON.parse(await boundedText(response.body, 1000000));
    if (!Array.isArray(data.results)) throw Error('Invalid agency directory response.');
    return data.results
      .filter((r: any) => typeof r.name === 'string' && typeof r.website === 'string' && r.website)
      .slice(0, 25)
      .map((r: any) => ({
        businessName: r.name,
        country: r.location?.country || filters.country,
        city: r.location?.city || filters.city,
        category: 'Marketing agency',
        address: '',
        website: r.website,
        source: 'Pick an Agency',
        sourceUrl: r.profile_url || 'https://www.pickanagency.com/agencies/' + encodeURIComponent(r.slug),
        rawTags: { attribution: 'Pick an Agency — CC BY 4.0', directoryRating: String(r.rating ?? '') },
      }));
  }
}

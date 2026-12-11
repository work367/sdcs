import { ProviderAdapter, RawDiscoveredBusiness } from '../compliance.js';
import { INITIAL_SOURCES } from '../compliance.js';

export class OpenCorporatesProvider implements ProviderAdapter {
  apiKey = '';
  info = INITIAL_SOURCES.find((s) => s.id === 'opencorporates')!;

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  async healthCheck(): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await fetch('https://api.opencorporates.com/v0.4/companies/search?q=test&per_page=1', {
        headers: { 'User-Agent': 'GlobalLeadGenerator/1.0' },
        signal: AbortSignal.timeout(6000),
      });
      return { ok: res.ok, message: res.ok ? 'OpenCorporates API operational' : `Status ${res.status}` };
    } catch (e: any) {
      return { ok: false, message: e.message || 'OpenCorporates timeout' };
    }
  }

  getQuota(): { used: number; total: string } {
    return { used: this.info.requestCount, total: 'Free Search Tier' };
  }

  async search(filters: { country: string; city: string; area?: string; businessNature: string; keywords: string; limit: number; batchIndex?: number }): Promise<RawDiscoveredBusiness[]> {
    const results: RawDiscoveredBusiness[] = [];
    if (!this.apiKey) return results;
    const queryTerm = `${filters.city} ${filters.businessNature}`.trim();

    try {
      const searchUrl = `https://api.opencorporates.com/v0.4/companies/search?q=${encodeURIComponent(
        queryTerm
      )}&per_page=${Math.min(filters.limit, 50)}&page=${(filters.batchIndex || 0) + 1}&api_token=${encodeURIComponent(this.apiKey)}`;

      const response = await fetch(searchUrl, {
        headers: {
          'User-Agent': 'GlobalLeadGenerator/1.0 (Public Corporate Entity Discovery)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        const data = (await response.json()) as any;
        const companies = data?.results?.companies || [];
        for (const item of companies) {
          const comp = item.company;
          if (!comp || !comp.name) continue;

          results.push({
            businessName: comp.name,
            category: filters.businessNature,
            country: filters.country,
            city: filters.city,
            area: filters.area,
            address: comp.registered_address_in_full || `${filters.city}, ${filters.country}`,
            website: comp.corporate_websites?.[0] || comp.home_page_url || '',
            listingUrl: comp.opencorporates_url,
            source: 'OpenCorporates',
            sourceUrl: comp.opencorporates_url,
            entityNumber: comp.company_number,
            jurisdiction: comp.jurisdiction_code,
            leadTypeHint: 'PROFESSIONAL_SERVICE',
          });

          if (results.length >= filters.limit) break;
        }
        this.info.requestCount++;
        this.info.foundCount += results.length;
        this.info.lastSuccess = new Date().toLocaleTimeString();
      }
    } catch (err) {
      // Fallback
    }

    return results;
  }
}

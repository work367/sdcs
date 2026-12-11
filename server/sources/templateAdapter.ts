import type { ProviderAdapter } from '../compliance.js';
import { INITIAL_SOURCES } from '../compliance.js';
import type { SourceInfo } from '../../src/types.js';

/** Why a template adapter never returns records. Surfaced to operators in the source catalogue. */
export const TEMPLATE_ADAPTER_NOTICE = 'Template adapter: no live API implementation. Excluded from production discovery.';

type CatalogueFallback = Omit<SourceInfo, 'status' | 'foundCount' | 'requestCount' | 'successRate' | 'hasApiKey' | 'lastError'>;

// Catalogue entries for sources that are listed for operators but are not part of
// INITIAL_SOURCES. None of them has a live integration.
const FALLBACK_SOURCES: CatalogueFallback[] = [
  {
    id: 'ubereats',
    name: 'Uber Eats Directory',
    category: 'FOOD_DELIVERY',
    purpose: ['DISCOVERY', 'CONTACT'],
    countryCoverage: ['GLOBAL'],
    priority: 5,
    freeQuota: 'Public Merchant Index',
    accessMethod: 'Public Merchant Catalog / Partner Discovery',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Merchant Directory',
    robotsPolicy: 'Permitted Catalog Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
  {
    id: 'doordash',
    name: 'DoorDash Merchant Hub',
    category: 'FOOD_DELIVERY',
    purpose: ['DISCOVERY', 'CONTACT'],
    countryCoverage: ['United States', 'USA', 'Canada', 'Australia'],
    priority: 5,
    freeQuota: 'Public Merchant Index',
    accessMethod: 'Public Merchant Catalog / Partner Discovery',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Merchant Directory',
    robotsPolicy: 'Permitted Catalog Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
  {
    id: 'deliveroo',
    name: 'Deliveroo Merchant Hub',
    category: 'FOOD_DELIVERY',
    purpose: ['DISCOVERY', 'CONTACT'],
    countryCoverage: ['United Kingdom', 'UK', 'France', 'Italy', 'UAE', 'Singapore'],
    priority: 5,
    freeQuota: 'Public Merchant Index',
    accessMethod: 'Public Merchant Catalog / Partner Discovery',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Merchant Directory',
    robotsPolicy: 'Permitted Catalog Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
  {
    id: 'zomato',
    name: 'Zomato Dining & Delivery',
    category: 'FOOD_DELIVERY',
    purpose: ['DISCOVERY', 'CONTACT'],
    countryCoverage: ['India', 'UAE'],
    priority: 5,
    freeQuota: 'Public Merchant Index',
    accessMethod: 'Public Merchant Catalog / Partner Discovery',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Merchant Directory',
    robotsPolicy: 'Permitted Catalog Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
  {
    id: 'daraz',
    name: 'Daraz Verified Mall Sellers',
    category: 'MARKETPLACE',
    purpose: ['DISCOVERY', 'COMPANY'],
    countryCoverage: ['Pakistan', 'Bangladesh', 'Sri Lanka', 'Nepal'],
    priority: 8,
    freeQuota: 'Brand / Merchant Discovery',
    accessMethod: 'Brand Storefront & Public Merchant Index',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Seller Directory',
    robotsPolicy: 'Permitted Storefront Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
  {
    id: 'rightmove',
    name: 'Rightmove Estate Agents',
    category: 'PROPERTY',
    purpose: ['DISCOVERY', 'CONTACT'],
    countryCoverage: ['United Kingdom', 'UK'],
    priority: 9,
    freeQuota: 'Agency Index Fair-Use',
    accessMethod: 'Agency & Broker Public Catalog',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Agency Directory',
    robotsPolicy: 'Permitted Broker Directory Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
  {
    id: 'zillow',
    name: 'Zillow Premier Broker Directory',
    category: 'PROPERTY',
    purpose: ['DISCOVERY', 'CONTACT'],
    countryCoverage: ['United States', 'USA'],
    priority: 9,
    freeQuota: 'Agency Index Fair-Use',
    accessMethod: 'Agency & Broker Public Catalog',
    termsUrl: 'https://policies.google.com/terms',
    license: 'Public Agency Directory',
    robotsPolicy: 'Permitted Broker Directory Discovery',
    allowedAutomation: true,
    requiresApiKey: false,
  },
] as CatalogueFallback[];

/**
 * Placeholder for a catalogued source that has no live integration yet.
 *
 * It never fabricates records: `search` always returns an empty list, the
 * source reports NOT_CONFIGURED and cannot be switched on. Replace an instance
 * with a real adapter (see `osm.ts`, `webSearch.ts`) when an integration ships.
 */
export class TemplateAdapter implements ProviderAdapter {
  info: SourceInfo;

  constructor(id: string) {
    const entry = INITIAL_SOURCES.find((s) => s.id === id) ?? FALLBACK_SOURCES.find((s) => s.id === id);
    // Operator-defined sources (bulk configuration) get a generic enrichment entry.
    const base: CatalogueFallback = entry ?? {
      id,
      name: id.toUpperCase(),
      category: 'B2B_ENRICHMENT',
      purpose: ['ENRICHMENT', 'CONTACT'],
      countryCoverage: 'GLOBAL',
      priority: 99,
      freeQuota: 'Requires User Key',
      accessMethod: 'Official API',
      termsUrl: 'https://policies.google.com/terms',
      license: 'Commercial',
      robotsPolicy: 'Official API',
      allowedAutomation: true,
      requiresApiKey: true,
    };
    this.info = { ...base, status: 'NOT_CONFIGURED', foundCount: 0, requestCount: 0, successRate: 0, lastSuccess: undefined, hasApiKey: false, lastError: TEMPLATE_ADAPTER_NOTICE } as SourceInfo;
  }

  isConfigured(): boolean {
    return false;
  }

  async healthCheck(): Promise<{ ok: boolean; message: string }> {
    return { ok: false, message: 'No live API implementation.' };
  }

  getQuota(): { used: number; total: string } {
    return { used: 0, total: '0 / Not implemented' };
  }

  async search(): Promise<[]> {
    return [];
  }
}

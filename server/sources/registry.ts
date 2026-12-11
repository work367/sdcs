import { TemplateAdapter } from './templateAdapter.js';
import { PickAnAgencyProvider } from './pickAnAgency.js';
import { WebSearchProvider, type LiveSourceKeys } from './webSearch.js';
import type { ProviderAdapter } from '../compliance.js';
import { OpenStreetMapProvider } from './osm.js';
import { OpenCorporatesProvider } from './opencorporates.js';
import { SourceInfo } from '../../src/types.js';

const TEMPLATE_SOURCE_IDS = [
  'bizsouthasia',
  'bizbranches',
  'companydata_pk',
  'smbs',
  'public_directories',
  'talabat',
  'foodpanda',
  'ubereats',
  'doordash',
  'deliveroo',
  'zomato',
  'noon',
  'amazon_business',
  'daraz',
  'zameen',
  'bayut',
  'rightmove',
  'zillow',
  'tripadvisor',
  'apollo',
  'hunter',
  'snovio',
];

export class SourceRegistry {
  private providers = new Map<string, ProviderAdapter>();

  constructor(keys: LiveSourceKeys = {}) {
    this.register(new OpenStreetMapProvider());
    this.register(new OpenCorporatesProvider());
    // Catalogued sources without a live integration. They never produce records and cannot be enabled.
    for (const id of TEMPLATE_SOURCE_IDS) this.register(new TemplateAdapter(id));
    // Live adapters start with clean counters.
    for (const id of ['osm', 'opencorporates']) {
      const adapter = this.providers.get(id)!;
      Object.defineProperty(adapter, 'info', { value: { ...adapter.info, foundCount: 0, requestCount: 0, successRate: 0, lastSuccess: undefined }, writable: true, configurable: true });
    }
    const corporate = this.providers.get('opencorporates') as OpenCorporatesProvider;
    corporate.apiKey = keys.openCorporates || '';
    corporate.info.status = keys.openCorporates ? 'ACTIVE' : 'NOT_CONFIGURED';
    corporate.info.requiresApiKey = true;
    corporate.info.hasApiKey = !!keys.openCorporates;
    this.register(new PickAnAgencyProvider());
    this.register(new WebSearchProvider('brave', keys.brave));
    this.register(new WebSearchProvider('serper', keys.serper));
    this.register(new WebSearchProvider('google_places', keys.googlePlaces));
  }

  register(adapter: ProviderAdapter) {
    this.providers.set(adapter.info.id, adapter);
  }

  get(id: string): ProviderAdapter | undefined {
    return this.providers.get(id);
  }

  getAll(): ProviderAdapter[] {
    return Array.from(this.providers.values()).sort((a, b) => a.info.priority - b.info.priority);
  }

  getAllInfo(): SourceInfo[] {
    return this.getAll().map((p) => p.info);
  }

  toggleSource(id: string, enabled: boolean): SourceInfo | null {
    const adapter = this.providers.get(id);
    if (!adapter) return null;
    if (enabled && !['osm', 'opencorporates', 'brave', 'serper', 'google_places', 'pickanagency'].includes(id)) return adapter.info;
    adapter.info.status = enabled ? (adapter.isConfigured() ? 'ACTIVE' : 'NOT_CONFIGURED') : 'DISABLED';
    return adapter.info;
  }

  setPriority(id: string, priority: number): SourceInfo | null {
    const adapter = this.providers.get(id);
    if (!adapter) return null;
    adapter.info.priority = priority;
    return adapter.info;
  }

  bulkConfigure(configs: any[]): { updatedCount: number; errors: string[]; sources: SourceInfo[] } {
    let updatedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      if (!cfg || typeof cfg !== 'object') {
        errors.push(`Row ${i + 1}: Invalid item structure`);
        continue;
      }

      const id = String(cfg.id || cfg.ID || cfg.sourceId || cfg.provider_id || '').trim();
      const name = String(cfg.name || cfg.Name || cfg.provider_name || '').trim();

      if (!id && !name) {
        errors.push(`Row ${i + 1}: Missing identifier ('id' or 'name')`);
        continue;
      }

      // Try finding by exact id or name
      let adapter = id ? this.providers.get(id.toLowerCase()) || this.providers.get(id) : undefined;
      if (!adapter && name) {
        adapter = Array.from(this.providers.values()).find((p) => p.info.name.toLowerCase() === name.toLowerCase() || p.info.id.toLowerCase() === name.toLowerCase());
      }

      if (!adapter) {
        // Register new dynamic provider adapter
        const targetId = (id || name).toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const newAdapter = new TemplateAdapter(targetId);
        if (name) newAdapter.info.name = name;
        this.register(newAdapter);
        adapter = newAdapter;
      }

      // Update provider configuration
      if (name) {
        adapter.info.name = name;
      }

      const rawPriority = cfg.priority ?? cfg.Priority ?? cfg.rank ?? cfg.Rank;
      if (rawPriority !== undefined && rawPriority !== null && rawPriority !== '') {
        const p = Number(rawPriority);
        if (!isNaN(p) && p > 0) adapter.info.priority = p;
      }

      const rawStatus = cfg.status ?? cfg.Status ?? cfg.state ?? cfg.enabled ?? cfg.Enabled;
      if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
        if (typeof rawStatus === 'boolean') {
          adapter.info.status = rawStatus ? 'ACTIVE' : 'DISABLED';
        } else {
          const s = String(rawStatus).toUpperCase().trim();
          if (s === 'ACTIVE' || s === 'ENABLED' || s === 'TRUE' || s === '1') {
            adapter.info.status = 'ACTIVE';
          } else if (s === 'DISABLED' || s === 'FALSE' || s === '0') {
            adapter.info.status = 'DISABLED';
          } else if (s === 'NOT_CONFIGURED') {
            adapter.info.status = 'NOT_CONFIGURED';
          } else if (['RATE_LIMITED', 'QUOTA_EXHAUSTED', 'SOURCE_NOT_AUTHORIZED'].includes(s)) {
            adapter.info.status = s as any;
          }
        }
      }

      const rawCoverage = cfg.countryCoverage ?? cfg.CountryCoverage ?? cfg.coverage ?? cfg.Coverage ?? cfg.countries;
      if (rawCoverage !== undefined && rawCoverage !== null && rawCoverage !== '') {
        if (typeof rawCoverage === 'string') {
          if (rawCoverage.trim().toUpperCase() === 'GLOBAL') {
            adapter.info.countryCoverage = 'GLOBAL';
          } else {
            adapter.info.countryCoverage = rawCoverage
              .split(/[,;|]/)
              .map((c: string) => c.trim().toUpperCase())
              .filter(Boolean);
          }
        } else if (Array.isArray(rawCoverage)) {
          adapter.info.countryCoverage = rawCoverage.map((c: any) => String(c).trim().toUpperCase()).filter(Boolean);
        }
      }

      const rawQuota = cfg.freeQuota ?? cfg.FreeQuota ?? cfg.quota ?? cfg.Quota;
      if (rawQuota) {
        adapter.info.freeQuota = String(rawQuota).trim();
      }

      const rawCat = cfg.category ?? cfg.Category;
      if (rawCat) {
        adapter.info.category = String(rawCat).toUpperCase().trim() as any;
      }

      const rawAccessMethod = cfg.accessMethod ?? cfg.AccessMethod;
      if (rawAccessMethod) {
        adapter.info.accessMethod = String(rawAccessMethod).trim();
      }

      const rawApiKey = cfg.apiKey ?? cfg.api_key;
      const rawHasApiKey = cfg.hasApiKey ?? cfg.has_api_key;
      if (rawApiKey || rawHasApiKey !== undefined) {
        const hasKey = Boolean(rawApiKey || rawHasApiKey === true || String(rawHasApiKey).toLowerCase() === 'true');
        adapter.info.hasApiKey = hasKey;
        if (hasKey && adapter.info.status === 'NOT_CONFIGURED') {
          adapter.info.status = 'ACTIVE';
        }
      }

      const rawAuto = cfg.allowedAutomation ?? cfg.automation;
      if (rawAuto !== undefined && rawAuto !== '') {
        adapter.info.allowedAutomation = String(rawAuto).toLowerCase().trim() === 'true';
      }

      updatedCount++;
    }

    return {
      updatedCount,
      errors,
      sources: this.getAllInfo(),
    };
  }

  // Country-aware routing: selects active sources applicable for country and category
  getEligibleSources(country: string, businessNature: string): ProviderAdapter[] {
    const active = this.getAll().filter((p) => p.info.status === 'ACTIVE' && ['osm', 'opencorporates', 'brave', 'serper', 'google_places', 'pickanagency'].includes(p.info.id) && p.isConfigured());
    const cLower = country.toLowerCase().trim();
    const nLower = businessNature.toLowerCase();

    return active.filter((p) => {
      if (p.info.id === 'pickanagency' && !/agency|marketing|advertis|seo|branding|web design/i.test(businessNature)) return false;
      // 1. Country coverage
      const coverage = p.info.countryCoverage;
      let countryMatches = false;
      if (coverage === 'GLOBAL') {
        countryMatches = true;
      } else if (Array.isArray(coverage)) {
        countryMatches = coverage.some((c) => cLower.includes(c.toLowerCase()) || c.toLowerCase().includes(cLower));
      }

      if (!countryMatches) return false;

      // 2. Category relevance
      if (p.info.category === 'FOOD_DELIVERY') {
        return /restaurant|cafe|food|dining|bistro|pizzeria|burger|coffee|bakery/i.test(nLower);
      }
      if (p.info.category === 'PROPERTY') {
        return /property|real\s*estate|agency|broker|housing|developer|builder/i.test(nLower);
      }
      if (p.info.category === 'HOSPITALITY') {
        return /hotel|resort|hostel|tourism|travel|hospitality|restaurant|cafe/i.test(nLower);
      }

      // OPEN_DATA, DIRECTORY, MARKETPLACE can serve broad categories
      return true;
    });
  }
}

export const sourceRegistry = new SourceRegistry();

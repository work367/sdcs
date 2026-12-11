import { leadTarget, batchIndex, DISCOVERY_BATCH_SIZE, MAX_DISCOVERY_BATCHES } from './campaignLimits.js';
import { SourceRegistry } from '../sources/registry.js';
import type { LiveSourceKeys } from '../sources/webSearch.js';
import type { RawDiscoveredBusiness } from '../compliance.js';
import type { SearchFilters } from '../../src/types.js';
import { PublicWebsiteEnricher, type PublicPageReader } from '../sources/publicWebsite.js';
import { extractContactsFromHtml, normalizePhone } from './contactExtractor.js';
import { calculateMatchConfidence } from './deduplication.js';
import { calculateLeadScore } from './leadScoring.js';
export type WhatsAppContact = {
  number: string;
  name: string;
  country: string;
  city: string;
  kind: 'business' | 'personal' | 'unspecified';
  status: 'PUBLIC_WHATSAPP' | 'IMPORTED_WHATSAPP';
  sources: string[];
  sourceNames: string[];
  evidence: string[];
  discoveredAt: string;
  score: number;
};
export type Candidate = RawDiscoveredBusiness & { candidateId: string };
export function sourceCatalogue(keys: LiveSourceKeys = {}) {
  return new SourceRegistry(keys).getAllInfo();
}
export function validateCampaign(value: any): SearchFilters {
  const country = String(value?.country || '')
      .trim()
      .slice(0, 100),
    city = String(value?.city || '')
      .trim()
      .slice(0, 100),
    businessNature = String(value?.businessNature || '')
      .trim()
      .slice(0, 100);
  if (!country || !city || !businessNature) throw Error('Country, city and category or keyword are required.');
  return {
    country,
    city,
    businessNature,
    area: String(value.area || '')
      .trim()
      .slice(0, 100),
    keywords: String(value.keywords || '')
      .trim()
      .slice(0, 200),
    targetLeads: leadTarget(value.targetLeads),
    requireWhatsApp: true,
  };
}
export function contactFromCandidate(raw: RawDiscoveredBusiness): WhatsAppContact[] {
  const hints = [raw.whatsAppHint || ''];
  try {
    hints.push(...JSON.parse(raw.rawTags?.whatsAppNumbers || '[]'));
  } catch {
    /* malformed tag payload: fall through with the source hint only */
  }
  const numbers = new Set<string>();
  for (const hint of hints) {
    for (const part of String(hint).split(/[;,|]/)) {
      const extracted = extractContactsFromHtml(part, raw.sourceUrl, raw.country);
      for (const number of extracted.whatsAppNumbers || []) numbers.add(number);
      const phone = normalizePhone(part, raw.country).phone;
      if (phone) numbers.add(phone);
    }
  }
  return [...numbers].map((number) => ({
    number,
    name: raw.businessName,
    country: raw.country,
    city: raw.city,
    kind: 'business',
    status: 'PUBLIC_WHATSAPP',
    sources: raw.sourceUrl ? [raw.sourceUrl] : [],
    sourceNames: [raw.source],
    evidence: ['Explicit WhatsApp field/link published by the source'],
    discoveredAt: new Date().toISOString(),
    score: calculateLeadScore({ whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP', website: raw.website, primaryPhone: number, address: raw.address }).score,
  }));
}
export async function discoverWhatsApp(value: any, keys: LiveSourceKeys = {}, selected?: string[], batchValue: unknown = 0) {
  const batch = batchIndex(batchValue);
  const startedAt = Date.now();
  const filters = validateCampaign(value),
    registry = new SourceRegistry(keys);
  let sources = registry.getEligibleSources(filters.country, filters.businessNature);
  if (selected?.length) sources = sources.filter((s) => selected.includes(s.info.id));
  const logs: { source: string; level: string; message: string }[] = [],
    candidates: Candidate[] = [],
    contacts: WhatsAppContact[] = [],
    groups: { url: string; title: string; source: string }[] = [];
  if (!sources.length) throw Error('No selected source supports this search. Select a relevant discovery source or scan business websites directly.');
  const successfulSources: typeof sources = [];
  const outcomes = await Promise.all(
    sources.map(async (source) => {
      try {
        return { source, records: await source.search({ ...filters, limit: DISCOVERY_BATCH_SIZE, batchIndex: batch }) };
      } catch (error: any) {
        return { source, error: String(error.message || error) };
      }
    })
  );
  for (const outcome of outcomes) {
    const { source } = outcome;
    if ('error' in outcome) {
      logs.push({ source: source.info.name, level: 'error', message: outcome.error! });
      continue;
    }
    successfulSources.push(source);
    const records = outcome.records!;
    logs.push({ source: source.info.name, level: 'success', message: `${records.length} real listings returned.` });
    for (const raw of records) {
      for (const match of [raw.sourceUrl, raw.rawTags?.publicSnippet]
        .filter(Boolean)
        .join(' ')
        .matchAll(/https?:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,64}/g))
        groups.push({ url: match[0], title: raw.businessName, source: raw.source });
      contacts.push(...contactFromCandidate(raw));
      const existing = candidates.find(
        (c) =>
          (!!raw.sourceUrl && c.sourceUrl === raw.sourceUrl) ||
          calculateMatchConfidence(
            { businessName: c.businessName, city: c.city, website: c.website, primaryPhone: c.phone },
            { businessName: raw.businessName, city: raw.city, website: raw.website, primaryPhone: raw.phone }
          ) >= 80
      );
      if (existing) {
        if (!existing.whatsAppHint && raw.whatsAppHint) existing.whatsAppHint = raw.whatsAppHint;
        continue;
      }
      candidates.push({ ...raw, candidateId: crypto.randomUUID() });
    }
  }
  const maxBatches = Math.max(
    1,
    ...successfulSources.map((s) => (s.info.id === 'osm' ? MAX_DISCOVERY_BATCHES : s.info.id === 'serper' || s.info.id === 'opencorporates' ? 65 : s.info.id === 'brave' || s.info.id === 'pickanagency' ? 10 : 1))
  );
  return {
    activeSources: successfulSources.map((s) => s.info.id),
    failedSources: outcomes.filter((o) => 'error' in o).map((o) => o.source.info.id),
    batchIndex: batch,
    nextBatch: batch + 1 < maxBatches ? batch + 1 : null,
    maxBatches,
    discoveryDurationMs: Date.now() - startedAt,
    coverage: { country: filters.country, city: filters.city, category: filters.businessNature },
    availabilityVerified: false,
    filters,
    candidates,
    contacts,
    groups: [...new Map(groups.map((g) => [g.url, g])).values()],
    logs,
    sources: registry.getAllInfo(),
  };
}
export async function enrichWhatsApp(raw: Candidate, reader?: PublicPageReader) {
  if (!raw || typeof raw.businessName !== 'string' || typeof raw.country !== 'string') throw Error('Invalid listing.');
  const direct = contactFromCandidate(raw);
  if (!raw.website) return { contacts: direct, pages: 0 };
  const enricher = new PublicWebsiteEnricher(reader);
  const enriched = await enricher.enrichBusiness(raw.website, raw.businessName, raw.country, raw.city, undefined, undefined, raw.isMarketplacePlatform ? undefined : raw.whatsAppHint);
  const contacts = (enriched.whatsAppNumbers || []).map((number) => ({
    number,
    name: raw.businessName,
    country: raw.country,
    city: raw.city,
    kind: 'business' as const,
    status: 'PUBLIC_WHATSAPP' as const,
    sources: [...new Set([raw.sourceUrl, ...enriched.evidenceUrls].filter(Boolean))],
    sourceNames: [raw.source, 'Public Website'],
    evidence: ['Explicit WhatsApp link/label on a public page'],
    discoveredAt: new Date().toISOString(),
    score: calculateLeadScore({ whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP', website: raw.website, primaryPhone: number, address: raw.address }).score,
  }));
  return { contacts: [...new Map([...direct, ...contacts].map((c) => [c.number, c])).values()], pages: enriched.evidenceUrls.length };
}

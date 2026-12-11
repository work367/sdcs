import { PickAnAgencyProvider } from '../sources/pickAnAgency.js';
import { publicReader } from '../publicWebFetch.js';
import { OpenStreetMapProvider } from '../sources/osm.js';
export async function runBuyerResearch(input: { city?: string; country?: string }, store?: any) {
  const city = String(input.city || 'Dubai')
      .trim()
      .slice(0, 100),
    country = String(input.country || 'United Arab Emirates')
      .trim()
      .slice(0, 100);
  if (!city || !country) throw Error('City and country required.');
  const started = Date.now();
  const warnings: string[] = [];
  let records: any[] = [];
  const curated = [
    { name: 'NEXA', city: 'Dubai', country: 'United Arab Emirates', url: 'https://www.digitalnexa.com/' },
    { name: 'Digital Gravity', city: 'Dubai', country: 'United Arab Emirates', url: 'https://www.digitalgravity.ae/' },
    { name: 'Found', city: 'London', country: 'United Kingdom', url: 'https://www.found.co.uk/' },
    { name: 'First Page', city: 'Singapore', country: 'Singapore', url: 'https://www.firstpage.com.sg/' },
  ].filter((s) => s.city.toLowerCase() === city.toLowerCase() && s.country.toLowerCase() === country.toLowerCase());
  // Starter businesses were researched from their official service pages. They are not generated contacts.
  for (const seed of curated) {
    let checked = false;
    try {
      const response = await publicReader()(seed.url);
      checked = response.status === 200;
    } catch {
      /* unreachable seed: recorded as websiteReachable=false below */
    }
    records.push({ businessName: seed.name, city, country, website: seed.url, sourceUrl: seed.url, category: 'digital marketing agency', researchMethod: 'Curated official business website', websiteReachable: checked });
  }
  try {
    const agencyRecords = await new PickAnAgencyProvider().search({ country, city, businessNature: 'marketing agency', keywords: '', limit: 25 });
    records.push(...agencyRecords.map((r) => ({ ...r, researchMethod: 'Live Pick an Agency directory; CC BY 4.0' })));
  } catch (e: any) {
    warnings.push('Agency directory unavailable: ' + e.message);
  }
  try {
    records.push(...(await new OpenStreetMapProvider().search({ country, city, businessNature: 'digital agency marketing agency advertising agency', keywords: '', limit: 60 })));
  } catch (e: any) {
    warnings.push('Listing discovery unavailable: ' + e.message);
  }
  records = [...new Map(records.map((r) => [String(r.website || r.sourceUrl).replace(/\/$/, ''), r])).values()];
  const prospects = records
    .filter((r) => r.website)
    .map((r) => {
      const agency = /marketing|advertis|agency|digital/i.test(r.businessName + ' ' + r.category);
      const score = agency ? 85 : 55;
      return {
        id: r.sourceUrl,
        name: r.businessName,
        city,
        country,
        website: r.website,
        evidenceUrl: r.sourceUrl,
        fitScore: score,
        reason: agency ? 'Agency-related listing: a potential fit for a reusable lead-discovery workflow.' : 'Technology-related business: review its services before approaching.',
        status: 'UNCONTACTED',
        researchMethod: r.researchMethod || 'Live business listing',
        websiteReachable: r.websiteReachable ?? null,
        draft: `Hello ${r.businessName} team,\n\nI’m offering LeadPulse21, a WhatsApp-focused discovery web app, as a one-time software acquisition. It includes location-based scans, evidence review, contact deduplication, CSV export and PIN-protected access. It may suit your client prospecting workflow.\n\nWould you be interested in a short demonstration and a discussion of the source-code handover?\n\nPlayBeat Digital`,
      };
    })
    .sort((a, b) => b.fitScore - a.fitScore);
  const report = {
    createdAt: new Date().toISOString(),
    city,
    country,
    durationMs: Date.now() - started,
    warnings,
    prospects,
    listingCount: records.length,
    note: 'Potential buyers, not confirmed interest. No outreach has been sent. Fit scores are rule-based estimates.',
  };
  if (store) {
    await store.put('buyers:latest', JSON.stringify(report));
    await store.put('buyers:run:' + report.createdAt, JSON.stringify(report), { expirationTtl: 2592000 });
  }
  return report;
}

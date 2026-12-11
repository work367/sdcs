import { Lead, LeadType } from '../../src/types.js';

export function calculateLeadScore(lead: Partial<Lead>): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  // 1. WhatsApp status (Strict: confirmed public WhatsApp gives high score)
  if (lead.whatsAppStatus === 'CONFIRMED_PUBLIC_WHATSAPP') {
    score += 25;
    factors.push('Confirmed Public WhatsApp (+25)');
  } else if (lead.whatsAppStatus === 'POSSIBLE_WHATSAPP') {
    score += 10;
    factors.push('Possible WhatsApp Mobile (+10)');
  }

  // 2. Email status
  if (lead.emailStatus === 'CONFIRMED_DELIVERABLE' || (lead.emails && lead.emails.length > 0)) {
    score += 25;
    factors.push('Verified Domain Email (+25)');
  } else if (lead.emailStatus === 'SYNTAX_VALID') {
    score += 15;
    factors.push('Valid Email Syntax (+15)');
  }

  // 3. Website availability
  if (lead.website && lead.website.length > 8) {
    score += 20;
    factors.push('Active Public Website (+20)');
  }

  // 4. Phone availability
  if (lead.primaryPhone && lead.primaryPhone.length >= 7) {
    if (lead.phoneStatus === 'NORMALIZED_E164') {
      score += 15;
      factors.push('Normalized E.164 Phone (+15)');
    } else {
      score += 10;
      factors.push('Local Phone Available (+10)');
    }
  }

  // 5. Complete Physical Address & Coordinates
  if (lead.address && lead.address.length > 10) {
    score += 10;
    factors.push('Physical Location Address (+10)');
  }
  if (lead.coordinates && lead.coordinates.lat && lead.coordinates.lng) {
    score += 5;
    factors.push('Geocoded Coordinates (+5)');
  }

  // 6. Cross-source attribution
  if (lead.secondarySources && lead.secondarySources.length > 0) {
    score += 5;
    factors.push(`Cross-Source Verified (${lead.secondarySources.length + 1} sources) (+5)`);
  }

  const finalScore = Math.min(100, Math.max(0, score));
  return { score: finalScore, factors };
}

export function inferLeadType(nature: string, keywords: string, category: string): LeadType {
  const combined = `${nature} ${keywords} ${category}`.toLowerCase();

  if (/restaurant|cafe|catering|bakery|food|dining|bistro|pizzeria|burger|coffee|bar\b/i.test(combined)) {
    return 'RESTAURANT';
  }
  if (/hotel|resort|hostel|guesthouse|motel|inn|lodge|hospitality/i.test(combined)) {
    return 'HOTEL';
  }
  if (/real\s*estate\s*agenc|broker|realtor|property\s*consultant/i.test(combined)) {
    return 'REAL_ESTATE_AGENCY';
  }
  if (/real\s*estate\s*agent|broker\s*agent/i.test(combined)) {
    return 'REAL_ESTATE_AGENT';
  }
  if (/developer|construction|builder/i.test(combined)) {
    return 'PROPERTY_DEVELOPER';
  }
  if (/ecommerce|online\s*store|amazon\s*seller|noon\s*seller|marketplace\s*seller/i.test(combined)) {
    return 'ECOMMERCE_SELLER';
  }
  if (/brand|label/i.test(combined)) {
    return 'BRAND';
  }
  if (/wholesal|distributor|bulk\s*supplier/i.test(combined)) {
    return 'WHOLESALER';
  }
  if (/travel|tour|flight|tourism/i.test(combined)) {
    return 'TRAVEL_AGENCY';
  }
  if (/retail|shop|boutique|supermarket|grocery|store/i.test(combined)) {
    return 'RETAILER';
  }
  if (/manufactur|factory|industrial/i.test(combined)) {
    return 'MANUFACTURER';
  }
  if (/law|legal|accounting|consulting|agency|audit|financial/i.test(combined)) {
    return 'PROFESSIONAL_SERVICE';
  }
  if (/service|repair|cleaning|salon|spa|maintenance/i.test(combined)) {
    return 'SERVICE_PROVIDER';
  }

  return 'LOCAL_BUSINESS';
}

import { Lead } from '../../src/types.js';

export function cleanDomain(url: string): string {
  if (!url) return '';
  try {
    let clean = url.trim().toLowerCase();
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean;
    }
    const parsed = new URL(clean);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url
      .toLowerCase()
      .replace(/^(https?:\/\/)?(www\.)?/, '')
      .split('/')[0];
  }
}

export function cleanBusinessName(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\b(llc|ltd|limited|inc|corporation|corp|pvt|co|company|group|branch|fz-llc|restaurant|cafe|hotel)\b/gi, '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function cleanPhone(phone: string): string {
  if (!phone) return '';
  return phone.replace(/[^\d]/g, '').replace(/^0+/, '');
}

export function calculateMatchConfidence(leadA: Partial<Lead>, leadB: Partial<Lead>): number {
  let score = 0;

  // 1. Same clean domain
  const domainA = cleanDomain(leadA.website || '');
  const domainB = cleanDomain(leadB.website || '');
  if (domainA && domainB && domainA === domainB) {
    score += 85;
  }

  // 2. Same normalized phone
  const phoneA = cleanPhone(leadA.primaryPhone || (leadA.phones && leadA.phones[0]) || '');
  const phoneB = cleanPhone(leadB.primaryPhone || (leadB.phones && leadB.phones[0]) || '');
  if (phoneA && phoneB && (phoneA === phoneB || phoneA.endsWith(phoneB) || phoneB.endsWith(phoneA))) {
    score += 80;
  }

  // 3. Same clean name + same city
  const nameA = cleanBusinessName(leadA.businessName || '');
  const nameB = cleanBusinessName(leadB.businessName || '');
  const cityA = (leadA.city || '').toLowerCase().trim();
  const cityB = (leadB.city || '').toLowerCase().trim();

  if (nameA && nameB && (nameA === nameB || nameA.includes(nameB) || nameB.includes(nameA))) {
    if (cityA && cityB && cityA === cityB) {
      score += 65;
    } else {
      score += 35;
    }
  }

  // 4. Same email address
  const emailA = (leadA.primaryEmail || '').toLowerCase().trim();
  const emailB = (leadB.primaryEmail || '').toLowerCase().trim();
  if (emailA && emailB && emailA === emailB) {
    score += 90;
  }

  return score;
}

export function mergeLeads(existing: Lead, incoming: Lead): Lead {
  const mergedSources = new Set<string>([existing.primarySource, ...existing.secondarySources]);
  if (incoming.primarySource) mergedSources.add(incoming.primarySource);
  incoming.secondarySources.forEach((s) => mergedSources.add(s));
  mergedSources.delete(existing.primarySource);

  // Merge source URLs
  const urlMap = new Map<string, string>();
  existing.sourceUrls.forEach((u) => urlMap.set(u.url, u.label));
  incoming.sourceUrls.forEach((u) => {
    if (!urlMap.has(u.url)) {
      urlMap.set(u.url, u.label);
    }
  });

  const mergedSourceUrls = Array.from(urlMap.entries()).map(([url, label]) => ({ label, url }));

  // Emails merge
  const allEmails = Array.from(new Set([...existing.emails, ...incoming.emails]));
  const primaryEmail = existing.primaryEmail || incoming.primaryEmail || allEmails[0] || '';

  // Phones merge
  const allPhones = Array.from(new Set([...existing.phones, ...incoming.phones]));
  const primaryPhone = existing.primaryPhone || incoming.primaryPhone || allPhones[0] || '';

  // WhatsApp status: Keep CONFIRMED if either has confirmed
  let whatsAppStatus = existing.whatsAppStatus;
  let whatsAppNumber = existing.whatsAppNumber || incoming.whatsAppNumber;
  let whatsAppLink = existing.whatsAppLink || incoming.whatsAppLink;

  if (existing.whatsAppStatus === 'CONFIRMED_PUBLIC_WHATSAPP' || incoming.whatsAppStatus === 'CONFIRMED_PUBLIC_WHATSAPP') {
    whatsAppStatus = 'CONFIRMED_PUBLIC_WHATSAPP';
    whatsAppNumber = incoming.whatsAppStatus === 'CONFIRMED_PUBLIC_WHATSAPP' ? incoming.whatsAppNumber : existing.whatsAppNumber;
    whatsAppLink = incoming.whatsAppStatus === 'CONFIRMED_PUBLIC_WHATSAPP' ? incoming.whatsAppLink : existing.whatsAppLink;
  } else if (existing.whatsAppStatus === 'POSSIBLE_WHATSAPP' || incoming.whatsAppStatus === 'POSSIBLE_WHATSAPP') {
    whatsAppStatus = 'POSSIBLE_WHATSAPP';
  }

  return {
    ...existing,
    website: existing.website || incoming.website,
    address: existing.address || incoming.address,
    area: existing.area || incoming.area,
    coordinates: existing.coordinates || incoming.coordinates,
    emails: allEmails,
    primaryEmail,
    emailStatus: existing.emailStatus !== 'NONE' ? existing.emailStatus : incoming.emailStatus,
    phones: allPhones,
    primaryPhone,
    phoneStatus: existing.phoneStatus !== 'NONE' ? existing.phoneStatus : incoming.phoneStatus,
    whatsAppStatus,
    whatsAppNumber,
    whatsAppLink,
    secondarySources: Array.from(mergedSources),
    sourceUrls: mergedSourceUrls,
    socialLinks: Array.from(new Set([...(existing.socialLinks || []), ...(incoming.socialLinks || [])])),
    lastEnrichedAt: new Date().toISOString(),
  };
}

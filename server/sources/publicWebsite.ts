import { extractContactsFromHtml, normalizePhone, type ExtractedContacts } from '../engine/contactExtractor.js';
export type PublicPageReader = (url: string) => Promise<{ status: number; url: string; body: string; headers: Record<string, string> }>;
export class PublicWebsiteEnricher {
  constructor(
    private reader: PublicPageReader = async (url) => {
      const response = await fetch(url, { headers: { 'User-Agent': 'LeadPulseWhatsApp/2.0' }, signal: AbortSignal.timeout(6500) });
      return { status: response.status, url: response.url, body: (await response.text()).slice(0, 1500000), headers: { 'content-type': response.headers.get('content-type') || '' } };
    }
  ) {}
  async enrichBusiness(
    websiteUrl: string,
    businessName: string,
    country: string,
    city: string,
    existingPhone?: string,
    existingEmail?: string,
    whatsAppHint?: string
  ): Promise<ExtractedContacts & { evidenceUrls: string[] }> {
    let result = extractContactsFromHtml('', websiteUrl, country);
    const evidenceUrls: string[] = [];
    const numbers = new Set<string>();
    for (const hint of (whatsAppHint || '').split(/[;,|]/)) {
      if (!hint.trim()) continue;
      const linked = extractContactsFromHtml(hint, '', country);
      const n = linked.whatsAppNumber || normalizePhone(hint, country).phone;
      if (n) numbers.add(n);
    }
    if (websiteUrl) {
      const initial = new URL(/^https?:/i.test(websiteUrl) ? websiteUrl : 'https://' + websiteUrl);
      const queue = [initial.href];
      const visited = new Set<string>(),
        robots = new Map<string, string>();
      for (let i = 0; i < queue.length && i < 6; i++) {
        const target = queue[i];
        if (visited.has(target)) continue;
        visited.add(target);
        try {
          const origin = new URL(target).origin;
          if (!robots.has(origin)) {
            const policy = await this.reader(origin + '/robots.txt');
            if (policy.status === 401 || policy.status === 403 || policy.status === 429 || policy.status >= 500) continue;
            robots.set(origin, policy.status === 200 ? policy.body : '');
          }
          const policy = robots.get(origin) || '';
          let applies = false,
            blocked = false;
          for (const line of policy.split(/\r?\n/)) {
            const clean = line.split('#')[0].trim();
            if (/^user-agent:/i.test(clean)) applies = /user-agent:\s*(\*|PulseContactFinder|LeadPulseWhatsApp)/i.test(clean);
            else if (applies && /^disallow:\s*\//i.test(clean)) {
              const prefix = clean.slice(clean.indexOf(':') + 1).trim();
              if (prefix && new URL(target).pathname.startsWith(prefix)) blocked = true;
            }
          }
          if (blocked) continue;
          const page = await this.reader(target);
          if (page.status !== 200 || !/text\/(html|plain)|application\/xhtml/i.test(page.headers['content-type'] || '')) continue;
          const extracted = extractContactsFromHtml(page.body, page.url, country);
          for (const n of extracted.whatsAppNumbers || []) numbers.add(n);
          if (extracted.whatsAppNumbers?.length) evidenceUrls.push(page.url);
          result = {
            ...result,
            emails: [...new Set([...result.emails, ...extracted.emails])],
            phones: [...new Set([...result.phones, ...extracted.phones])],
            socialLinks: [...result.socialLinks, ...extracted.socialLinks],
          };
          for (const match of page.body.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
            try {
              const link = new URL(match[1].replace(/&amp;/gi, '&'), page.url);
              if (link.origin === initial.origin && /contact|about|support|team|whatsapp|اتصل|联系我们/i.test(link.pathname) && !queue.includes(link.href) && queue.length < 12) queue.push(link.href);
            } catch {
              /* skip malformed relative links */
            }
          }
          if (i === 0)
            for (const path of ['/contact', '/contact-us', '/about']) {
              const link = new URL(path, initial).href;
              if (!queue.includes(link)) queue.push(link);
            }
        } catch {
          /* A failed page must not discard contacts from other pages. */
        }
      }
    }
    const phone = normalizePhone(existingPhone || '', country).phone;
    if (phone) result.phones.push(phone);
    result.whatsAppNumbers = [...numbers];
    result.whatsAppNumber = result.whatsAppNumbers[0];
    result.whatsAppStatus = numbers.size ? 'CONFIRMED_PUBLIC_WHATSAPP' : 'PHONE_ONLY';
    result.whatsAppLink = result.whatsAppNumber ? 'https://wa.me/' + result.whatsAppNumber.slice(1) : undefined;
    result.phones = [...new Set([...numbers, ...result.phones])];
    result.primaryPhone = result.phones[0] || '';
    result.primaryEmail = result.emails[0] || '';
    result.emailStatus = result.primaryEmail ? 'SYNTAX_VALID' : 'NONE';
    result.phoneStatus = result.primaryPhone ? 'NORMALIZED_E164' : 'NONE';
    return { ...result, evidenceUrls };
  }
}

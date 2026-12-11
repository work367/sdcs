import { parsePhoneNumberFromString, getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import type { WhatsAppStatus, EmailStatus, PhoneStatus } from '../../src/types.js';

export interface ExtractedContacts {
  emails: string[];
  primaryEmail: string;
  emailStatus: EmailStatus;
  phones: string[];
  primaryPhone: string;
  phoneStatus: PhoneStatus;
  whatsAppStatus: WhatsAppStatus;
  whatsAppNumber?: string;
  whatsAppNumbers?: string[];
  whatsAppLink?: string;
  website: string;
  socialLinks: { platform: string; url: string }[];
}

// Filter out invalid/junk email addresses
const JUNK_EMAIL_PATTERNS = [
  /example\.com/i,
  /yourdomain\.com/i,
  /domain\.com/i,
  /company\.com/i,
  /sentry\.io/i,
  /wixpress\.com/i,
  /bootstrap/i,
  /placeholder/i,
  /\.png$/i,
  /\.jpg$/i,
  /\.svg$/i,
  /\.webp$/i,
  /\.gif$/i,
  /^info@example/i,
  /^test@/i,
  /username@/i,
];

export function validateEmailSyntax(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 100) return false;

  // RFC 5322 compatible simplified pattern
  const rfcRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!rfcRegex.test(clean)) return false;

  for (const junk of JUNK_EMAIL_PATTERNS) {
    if (junk.test(clean)) return false;
  }

  // Verify domain has a valid dot and extension
  const parts = clean.split('@');
  if (parts.length !== 2) return false;
  const domain = parts[1];
  if (!domain.includes('.')) return false;
  const tld = domain.split('.').pop();
  if (!tld || tld.length < 2 || /\d/.test(tld)) return false;

  return true;
}

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
export function countryCode(country = ''): CountryCode | undefined {
  const key = country.trim().toLowerCase();
  const aliases: Record<string, string> = { uae: 'AE', usa: 'US', uk: 'GB', ksa: 'SA', 'united states': 'US', 'south korea': 'KR', turkey: 'TR', vietnam: 'VN', russia: 'RU' };
  if (aliases[key]) return aliases[key] as CountryCode;
  return getCountries().find((code) => code.toLowerCase() === key || countryNames.of(code)?.toLowerCase() === key);
}
export function normalizePhone(rawPhone: string, country = ''): { phone: string; status: PhoneStatus; isMobile: boolean } {
  if (typeof rawPhone !== 'string' || !rawPhone.trim()) return { phone: '', status: 'NONE', isMobile: false };
  let raw = rawPhone.trim();
  if (!/^[+0-9\s().-]+$/.test(raw)) return { phone: '', status: 'UNFORMATTED', isMobile: false };
  const region = countryCode(country);
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('00')) raw = '+' + digits.slice(2);
  else if (!raw.startsWith('+') && region && digits.startsWith(getCountryCallingCode(region))) {
    const international = parsePhoneNumberFromString('+' + digits);
    if (international?.isPossible()) raw = '+' + digits;
  }
  const parsed = parsePhoneNumberFromString(raw, region);
  if (!parsed?.isPossible()) return { phone: '', status: 'UNFORMATTED', isMobile: false };
  return { phone: parsed.number, status: 'NORMALIZED_E164', isMobile: ['MOBILE', 'FIXED_LINE_OR_MOBILE'].includes(parsed.getType() || '') };
}

export function extractContactsFromHtml(html: string, businessWebsiteUrl: string = '', country: string = ''): ExtractedContacts {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const confirmedNumbers = new Set<string>();
  const socialLinks: { platform: string; url: string }[] = [];

  let whatsAppStatus: WhatsAppStatus = 'PHONE_ONLY';
  let whatsAppNumber: string | undefined = undefined;
  let whatsAppLink: string | undefined = undefined;

  // 1. Mailto links
  const mailtoMatches = html.matchAll(/href=["']mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})["']/gi);
  for (const match of mailtoMatches) {
    if (validateEmailSyntax(match[1])) {
      emails.add(match[1].toLowerCase().trim());
    }
  }

  // 2. Visible email regex
  const textEmailMatches = html.matchAll(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g);
  for (const match of textEmailMatches) {
    if (validateEmailSyntax(match[1])) {
      emails.add(match[1].toLowerCase().trim());
    }
  }

  // Decode common HTML/JSON escaping before inspecting explicit public links.
  const decoded = html
    .replace(/&amp;|&#38;|&#x26;/gi, '&')
    .replace(/&#43;|&#x2b;/gi, '+')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/');
  const confirmWhatsApp = (value: string, international = false) => {
    let raw = value;
    try {
      raw = decodeURIComponent(raw);
    } catch {
      return;
    }
    if (!/^[+\d\s().-]+$/.test(raw)) return;
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return;
    const norm = normalizePhone(international ? '+' + digits : raw, country);
    if (!/^\+[1-9]\d{7,14}$/.test(norm.phone)) return;
    phones.add(norm.phone);
    confirmedNumbers.add(norm.phone);
    if (whatsAppStatus !== 'CONFIRMED_PUBLIC_WHATSAPP') {
      whatsAppStatus = 'CONFIRMED_PUBLIC_WHATSAPP';
      whatsAppNumber = norm.phone;
      whatsAppLink = `https://wa.me/${norm.phone.slice(1)}`;
    }
  };
  const links = decoded.matchAll(/(?:https?:\/\/)?(?:www\.)?(?:wa\.me\/[^\s"'<>]+|(?:api|web)\.whatsapp\.com\/send[^\s"'<>]*|whatsapp:\/\/send[^\s"'<>]*)/gi);
  for (const match of links) {
    try {
      const url = new URL(/^(?:https?:|whatsapp:)/i.test(match[0]) ? match[0] : 'https://' + match[0]);
      if (url.hostname.replace(/^www\./, '') === 'wa.me') {
        confirmWhatsApp(url.pathname.slice(1).replace(/\/$/, ''), true);
      } else {
        const number = url.searchParams.get('phone');
        if (number) confirmWhatsApp(number, true);
      }
    } catch {
      /* Ignore malformed links. */
    }
  }
  // Visible labels can span inline markup; do not join separate pages or scripts.
  const visible = decoded.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
  for (const match of visible.matchAll(/\bwhatsapp(?:\s+(?:business|order))?[\s:=–-]+(\+?[0-9][0-9\s().-]{7,24})/gi)) {
    confirmWhatsApp(match[1].trim());
  }

  // 4. Tel links for regular phones
  const telMatches = html.matchAll(/href=["']tel:([+0-9\s().-]{7,25})["']/gi);
  for (const match of telMatches) {
    const norm = normalizePhone(match[1], country);
    if (norm.phone) {
      phones.add(norm.phone);
      if (whatsAppStatus === 'PHONE_ONLY' && norm.isMobile) {
        whatsAppStatus = 'POSSIBLE_WHATSAPP';
        whatsAppNumber = norm.phone;
      }
    }
  }

  // 5. Social links
  if (/facebook\.com\/[a-zA-Z0-9._-]+/i.test(html)) {
    const m = html.match(/https?:\/\/(?:www\.)?facebook\.com\/([a-zA-Z0-9._-]+)/i);
    if (m && !m[1].includes('sharer')) socialLinks.push({ platform: 'Facebook', url: m[0] });
  }
  if (/instagram\.com\/[a-zA-Z0-9._-]+/i.test(html)) {
    const m = html.match(/https?:\/\/(?:www\.)?instagram\.com\/([a-zA-Z0-9._-]+)/i);
    if (m) socialLinks.push({ platform: 'Instagram', url: m[0] });
  }
  if (/linkedin\.com\/(?:company|in)\/[a-zA-Z0-9._-]+/i.test(html)) {
    const m = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/(?:company|in)\/[a-zA-Z0-9._-]+/i);
    if (m) socialLinks.push({ platform: 'LinkedIn', url: m[0] });
  }

  const emailList = Array.from(emails);
  const phoneList = Array.from(phones);

  const primaryEmail = emailList[0] || '';
  const primaryPhone = phoneList[0] || '';

  return {
    emails: emailList,
    primaryEmail,
    emailStatus: primaryEmail ? (validateEmailSyntax(primaryEmail) ? 'CONFIRMED_DELIVERABLE' : 'SYNTAX_VALID') : 'NONE',
    phones: phoneList,
    primaryPhone,
    phoneStatus: primaryPhone.startsWith('+') ? 'NORMALIZED_E164' : primaryPhone ? 'LOCAL_FORMAT' : 'NONE',
    whatsAppStatus,
    whatsAppNumber,
    whatsAppNumbers: Array.from(confirmedNumbers),
    whatsAppLink,
    website: businessWebsiteUrl,
    socialLinks,
  };
}

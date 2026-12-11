import { normalizePhone, extractContactsFromHtml } from './contactExtractor.js';
import type { WhatsAppContact } from './whatsappCampaign.js';
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quote = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quote && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quote = !quote;
    } else if (c === ',' && !quote) {
      row.push(field);
      field = '';
    } else if ((c === '\n' || c === '\r') && !quote) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
export function importWhatsApp(text: string, { country = '', source = 'User import', kind = 'unspecified', format = 'text' }: { country?: string; source?: string; kind?: WhatsAppContact['kind']; format?: string } = {}) {
  const contacts: WhatsAppContact[] = [];
  const add = (raw: string, name: string, evidence: string) => {
    const number = normalizePhone(raw, country).phone;
    if (!number) return;
    contacts.push({
      number,
      name: name || number,
      country,
      city: '',
      kind,
      status: 'IMPORTED_WHATSAPP',
      sources: [source],
      sourceNames: ['User import'],
      evidence: [evidence],
      discoveredAt: new Date().toISOString(),
      score: 60,
    });
  };
  if (format === 'csv') {
    const rows = parseCsv(text.replace(/^\uFEFF/, ''));
    const headers = (rows.shift() || []).map((h) => h.trim().toLowerCase());
    const index = headers.findIndex((h) => /^(num|namenum|phone|phone number|number|mobile|whatsapp|whatsapp number|primary phone)$/.test(h)),
      nameIndex = headers.findIndex((h) => /^(name|business name|display name|contact name)$/.test(h));
    if (index < 0) throw Error('No phone column found. Supported: num, phone, WhatsApp Number, number, or mobile.');
    for (const row of rows) add(row[index] || '', row[nameIndex] || '', 'Phone field from supplied WhatsApp contacts CSV');
  } else if (format === 'chat') {
    // Android and iOS export headers; only explicit numeric senders are contacts.
    const header = /^(?:\u200e)?(?:\[\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+[^\]]+\]|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?\s*[-–])\s*(\+?[\d ().-]{8,25}):/i;
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(header);
      if (m) add(m[1].trim(), m[1].trim(), 'Explicit sender number in a supplied WhatsApp chat export');
    }
  } else {
    const found = extractContactsFromHtml(text, '', country);
    for (const n of found.whatsAppNumbers || []) add(n, '', 'Explicit WhatsApp link or label in supplied text');
  }
  return [...new Map(contacts.map((c) => [c.number, c])).values()];
}
export function mergeWhatsApp(existing: WhatsAppContact[], incoming: WhatsAppContact[]) {
  const map = new Map(existing.map((c) => [c.number, { ...c }]));
  let duplicates = 0;
  for (const c of incoming) {
    const prev = map.get(c.number);
    if (!prev) {
      map.set(c.number, c);
      continue;
    }
    duplicates++;
    map.set(c.number, {
      ...prev,
      name: prev.name === prev.number ? c.name : prev.name,
      sources: [...new Set([...prev.sources, ...c.sources])],
      sourceNames: [...new Set([...prev.sourceNames, ...c.sourceNames])],
      evidence: [...new Set([...prev.evidence, ...c.evidence])],
      score: Math.max(prev.score, c.score),
      status: prev.status === 'PUBLIC_WHATSAPP' || c.status === 'PUBLIC_WHATSAPP' ? 'PUBLIC_WHATSAPP' : 'IMPORTED_WHATSAPP',
    });
  }
  return { contacts: [...map.values()], duplicates };
}

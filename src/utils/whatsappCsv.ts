import type { WhatsAppContact } from '../../server/engine/whatsappCampaign';

export type ExportableContact = WhatsAppContact & { verification?: { exists: boolean; checkedAt: string; provider: string } };

const HEADER = ['WhatsApp Number', 'Name', 'Country', 'City', 'Label', 'Evidence Status', 'API Verification', 'Checked At', 'WhatsApp Link', 'Sources', 'Evidence'];

/**
 * Escapes a single CSV cell. A leading formula trigger (=, +, @, -) is
 * prefixed with a tab so spreadsheet applications do not execute exported
 * values, and embedded quotes are doubled per RFC 4180.
 */
export function escapeCsvCell(value: unknown): string {
  return (
    '"' +
    String(value ?? '')
      .replace(/^([=+@-])/, '\t$1')
      .replace(/"/g, '""') +
    '"'
  );
}

/**
 * Builds the WhatsApp contacts export as CSV text with a UTF-8 BOM so Excel
 * renders non-ASCII names correctly. Every contact becomes one row carrying
 * evidence and source attribution; verification verdicts are included when
 * present and remain 'Unchecked' otherwise.
 */
export function buildWhatsAppCsv(contacts: ExportableContact[]): string {
  const rows: unknown[][] = [
    HEADER,
    ...contacts.map((c) => [
      c.number,
      c.name,
      c.country,
      c.city,
      c.kind,
      c.status,
      c.verification?.exists === true ? 'Exists' : c.verification?.exists === false ? 'Not found' : 'Unchecked',
      c.verification?.checkedAt || '',
      'https://wa.me/' + c.number.slice(1),
      c.sources.join(' | '),
      c.evidence.join(' | '),
    ]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

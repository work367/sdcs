import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWhatsAppCsv, escapeCsvCell, type ExportableContact } from '../src/utils/whatsappCsv.js';

function contact(overrides: Partial<ExportableContact> = {}): ExportableContact {
  return {
    number: '+12025550108',
    name: 'Example Contact',
    country: 'United States',
    city: 'Washington',
    kind: 'business',
    status: 'PUBLIC_WHATSAPP',
    sources: ['https://example.com/contact'],
    sourceNames: ['Public Websites'],
    evidence: ['Explicit WhatsApp link published on the contact page'],
    discoveredAt: '2026-12-10T00:00:00.000Z',
    score: 25,
    ...overrides,
  };
}

test('CSV cells escape quotes and neutralize spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('plain'), '"plain"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell('=SUM(A1)'), '"\t=SUM(A1)"', 'formula triggers get a tab prefix');
  assert.equal(escapeCsvCell('+12025550108'), '"\t+12025550108"');
  assert.equal(escapeCsvCell('@import'), '"\t@import"');
  assert.equal(escapeCsvCell('-2'), '"\t-2"');
  assert.equal(escapeCsvCell(undefined), '""');
  assert.equal(escapeCsvCell(null), '""');
});

test('buildWhatsAppCsv emits a BOM, the documented header and one row per contact', () => {
  const csv = buildWhatsAppCsv([contact(), contact({ number: '+971501234567', name: 'Dubai "Cafe", LLC', status: 'IMPORTED_WHATSAPP' })]);
  assert.match(csv, /^\uFEFF/, 'Excel needs the UTF-8 BOM');
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^"WhatsApp Number","Name","Country"/);
  assert.match(lines[1], /"\t\+12025550108"/);
  assert.match(lines[1], /"https:\/\/wa\.me\/12025550108"/);
  assert.match(lines[2], /"Dubai ""Cafe"", LLC"/);
  assert.match(lines[2], /"IMPORTED_WHATSAPP"/);
});

test('verification verdicts render as Exists, Not found or Unchecked', () => {
  const csv = buildWhatsAppCsv([
    contact({ verification: { exists: true, checkedAt: '2026-12-10T01:02:03.000Z', provider: 'Wassenger' } }),
    contact({ verification: { exists: false, checkedAt: '', provider: 'Wassenger' } }),
    contact(),
  ]);
  const lines = csv.slice(1).split('\r\n');
  assert.match(lines[1], /"Exists","2026-12-10T01:02:03\.000Z"/);
  assert.match(lines[2], /"Not found",""/);
  assert.match(lines[3], /"Unchecked",""/);
});

test('multi-evidence contacts join their attribution with pipes inside one cell', () => {
  const csv = buildWhatsAppCsv([
    contact({
      sources: ['https://example.com/contact', 'https://example.com/about'],
      evidence: ['Link on /contact', 'Label on /about'],
    }),
  ]);
  assert.match(csv, /"https:\/\/example\.com\/contact \| https:\/\/example\.com\/about"/);
  assert.match(csv, /"Link on \/contact \| Label on \/about"/);
});

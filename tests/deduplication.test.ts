import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDomain, cleanBusinessName, cleanPhone, calculateMatchConfidence, mergeLeads } from '../server/engine/deduplication.js';
import { Lead } from '../src/types.js';

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead-test',
    businessName: 'Example Business',
    leadType: 'LOCAL_BUSINESS',
    category: 'Shop',
    country: 'United Arab Emirates',
    state: 'Dubai',
    city: 'Dubai',
    area: '',
    address: 'Somewhere 12',
    emails: [],
    primaryEmail: '',
    emailStatus: 'NONE',
    phones: [],
    primaryPhone: '',
    phoneStatus: 'NONE',
    whatsAppStatus: 'NOT_DETECTED',
    whatsAppNumber: '',
    whatsAppLink: '',
    qualityScore: 0,
    scoreFactors: [],
    primarySource: 'OpenStreetMap',
    secondarySources: [],
    sourceUrls: [],
    ...overrides,
  } as Lead;
}

test('domains, names and phones normalize to stable match keys', () => {
  assert.equal(cleanDomain('https://www.Example.com/contact?q=1'), 'example.com');
  assert.equal(cleanDomain('Example.com:443'), 'example.com');
  assert.equal(cleanDomain('not a url'), 'not a url');
  assert.equal(cleanDomain(''), '');
  assert.equal(cleanBusinessName('Zuma Restaurant LLC'), 'zuma');
  assert.equal(cleanBusinessName('  Al  Farsi -- Cafe Ltd. '), 'al farsi');
  assert.equal(cleanBusinessName(''), '');
  assert.equal(cleanPhone('+971 (50) 123-4567'), '971501234567');
  assert.equal(cleanPhone('00971501234567'), '971501234567');
  assert.equal(cleanPhone(''), '');
});

test('confidence combines domain, phone, name and email evidence', () => {
  const sameDomain = calculateMatchConfidence({ website: 'https://a.com/x' }, { website: 'http://www.a.com/' });
  assert.equal(sameDomain, 85);
  const samePhone = calculateMatchConfidence({ primaryPhone: '+971501234567' }, { primaryPhone: '971 50 123 4567' });
  assert.equal(samePhone, 80);
  const sameNameSameCity = calculateMatchConfidence({ businessName: 'Zuma Restaurant', city: 'Dubai' }, { businessName: 'Zuma LLC', city: 'Dubai' });
  assert.ok(sameNameSameCity >= 65, 'name+city match should score at least 65');
  const sameNameDifferentCity = calculateMatchConfidence({ businessName: 'Zuma', city: 'Dubai' }, { businessName: 'Zuma', city: 'Abu Dhabi' });
  assert.equal(sameNameDifferentCity, 35);
  const sameEmail = calculateMatchConfidence({ primaryEmail: 'Info@Example.com' }, { primaryEmail: 'info@example.com' });
  assert.equal(sameEmail, 90);
  assert.equal(calculateMatchConfidence({}, {}), 0);
});

test('mergeLeads unions evidence and escalates WhatsApp confirmation', () => {
  const existing = lead({
    emails: ['info@zumarestaurant.ae'],
    primaryEmail: 'info@zumarestaurant.ae',
    phones: ['+97144255660'],
    primaryPhone: '+97144255660',
    whatsAppStatus: 'POSSIBLE_WHATSAPP',
    whatsAppNumber: '+971501111111',
    whatsAppLink: 'https://wa.me/971501111111',
    secondarySources: ['Talabat'],
    sourceUrls: [{ label: 'OSM', url: 'https://osm.example/1' }],
  });
  const incoming = lead({
    businessName: 'Zuma Restaurant',
    primarySource: 'Public Websites',
    emails: ['reservations@zumarestaurant.ae'],
    primaryEmail: 'reservations@zumarestaurant.ae',
    phones: ['+971501234567'],
    primaryPhone: '+971501234567',
    whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP',
    whatsAppNumber: '+971501234567',
    whatsAppLink: 'https://wa.me/971501234567',
    website: 'https://zuma.example',
    secondarySources: ['Tripadvisor'],
    sourceUrls: [{ label: 'Website', url: 'https://zuma.example' }],
    socialLinks: [{ platform: 'instagram', url: 'https://instagram.com/zuma' }],
  });
  const merged = mergeLeads(existing, incoming);
  assert.deepEqual([...merged.emails].sort(), ['info@zumarestaurant.ae', 'reservations@zumarestaurant.ae']);
  assert.equal(merged.primaryEmail, 'info@zumarestaurant.ae', 'existing primary email wins');
  assert.deepEqual(merged.phones.sort(), ['+97144255660', '+971501234567']);
  assert.equal(merged.primaryPhone, '+97144255660');
  assert.equal(merged.whatsAppStatus, 'CONFIRMED_PUBLIC_WHATSAPP', 'confirmed evidence escalates the status');
  assert.equal(merged.whatsAppNumber, '+971501234567', 'the confirming number is kept');
  assert.ok(merged.secondarySources.includes('Talabat') && merged.secondarySources.includes('Tripadvisor'));
  assert.equal(merged.sourceUrls.length, 2, 'source urls deduplicate by url');
  assert.deepEqual(merged.socialLinks, [{ platform: 'instagram', url: 'https://instagram.com/zuma' }]);
  assert.ok(merged.lastEnrichedAt);
});

test('mergeLeads keeps the existing record when the incoming one is weaker', () => {
  const existing = lead({
    whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP',
    whatsAppNumber: '+971501111111',
    whatsAppLink: 'https://wa.me/971501111111',
    website: 'https://zuma.example',
    emailStatus: 'CONFIRMED_DELIVERABLE',
    phoneStatus: 'NORMALIZED_E164',
  });
  const incoming = lead({ whatsAppStatus: 'PHONE_ONLY', whatsAppNumber: '', whatsAppLink: '', website: '', emailStatus: 'NONE', phoneStatus: 'NONE' });
  const merged = mergeLeads(existing, incoming);
  assert.equal(merged.whatsAppStatus, 'CONFIRMED_PUBLIC_WHATSAPP');
  assert.equal(merged.whatsAppNumber, '+971501111111');
  assert.equal(merged.website, 'https://zuma.example');
  assert.equal(merged.emailStatus, 'CONFIRMED_DELIVERABLE');
  assert.equal(merged.phoneStatus, 'NORMALIZED_E164');
});

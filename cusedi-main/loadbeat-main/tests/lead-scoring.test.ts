import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateLeadScore, inferLeadType } from '../server/engine/leadScoring.js';
import { Lead } from '../src/types.js';

const FULL_LEAD: Partial<Lead> = {
  whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP',
  emailStatus: 'CONFIRMED_DELIVERABLE',
  emails: ['info@example.com'],
  website: 'https://example.com',
  primaryPhone: '+12025550108',
  phoneStatus: 'NORMALIZED_E164',
  address: '123 Market Street, Downtown',
  coordinates: { lat: 25.2, lng: 55.28 },
  secondarySources: ['Other Directory'],
};

test('lead score accumulates every documented factor', () => {
  const { score, factors } = calculateLeadScore(FULL_LEAD);
  assert.equal(score, 100); // 25+25+20+15+10+5+5 = 105, capped at 100
  for (const expected of ['Confirmed Public WhatsApp', 'Verified Domain Email', 'Active Public Website', 'Normalized E.164 Phone', 'Physical Location Address', 'Geocoded Coordinates', 'Cross-Source Verified']) {
    assert.ok(
      factors.some((f) => f.startsWith(expected)),
      'missing factor: ' + expected
    );
  }
});

test('weaker signals score lower than confirmed evidence', () => {
  const confirmed = calculateLeadScore({ whatsAppStatus: 'CONFIRMED_PUBLIC_WHATSAPP' }).score;
  const possible = calculateLeadScore({ whatsAppStatus: 'POSSIBLE_WHATSAPP' }).score;
  const none = calculateLeadScore({}).score;
  assert.equal(confirmed, 25);
  assert.equal(possible, 10);
  assert.equal(none, 0);
  assert.equal(calculateLeadScore({ emailStatus: 'SYNTAX_VALID' }).score, 15);
  assert.equal(calculateLeadScore({ emails: ['a@b.co'] }).score, 25);
  assert.equal(calculateLeadScore({ website: 'https://x.com' }).score, 20);
  assert.equal(calculateLeadScore({ primaryPhone: '1234567' }).score, 10, 'non-E.164 phone scores local tier');
  assert.equal(calculateLeadScore({ primaryPhone: '123' }).score, 0, 'short numbers earn nothing');
  assert.equal(calculateLeadScore({ address: 'short' }).score, 0);
});

test('lead type inference maps category wording onto the supported taxonomy', () => {
  assert.equal(inferLeadType('Fine dining restaurant', '', ''), 'RESTAURANT');
  assert.equal(inferLeadType('beach resort', '', ''), 'HOTEL');
  assert.equal(inferLeadType('real estate agency', '', ''), 'REAL_ESTATE_AGENCY');
  assert.equal(inferLeadType('property developer', '', ''), 'PROPERTY_DEVELOPER');
  assert.equal(inferLeadType('amazon seller storefront', '', ''), 'ECOMMERCE_SELLER');
  assert.equal(inferLeadType('clothing brand', '', ''), 'BRAND');
  assert.equal(inferLeadType('wholesale distributor', '', ''), 'WHOLESALER');
  assert.equal(inferLeadType('travel tours', '', ''), 'TRAVEL_AGENCY');
  assert.equal(inferLeadType('retail shop', '', ''), 'RETAILER');
  assert.equal(inferLeadType('textile factory', '', ''), 'MANUFACTURER');
  assert.equal(inferLeadType('law firm', '', ''), 'PROFESSIONAL_SERVICE');
  assert.equal(inferLeadType('salon and spa', '', ''), 'SERVICE_PROVIDER');
  assert.equal(inferLeadType('bespoke joinery', 'custom furniture', 'artisan studio'), 'LOCAL_BUSINESS');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leadTarget, batchIndex, MIN_LEAD_TARGET, MAX_LEAD_TARGET, DISCOVERY_BATCH_SIZE, MAX_DISCOVERY_BATCHES } from '../server/engine/campaignLimits.js';

test('campaign targets clamp into the documented 1,000 to 10,000 window', () => {
  assert.equal(leadTarget(2500), 2500);
  assert.equal(leadTarget(2500.9), 2500);
  assert.equal(leadTarget('4000'), 4000);
  assert.equal(leadTarget(0), MIN_LEAD_TARGET);
  assert.equal(leadTarget(-5), MIN_LEAD_TARGET);
  assert.equal(leadTarget('abc'), MIN_LEAD_TARGET);
  assert.equal(leadTarget(undefined), MIN_LEAD_TARGET);
  assert.equal(leadTarget(Infinity), MIN_LEAD_TARGET);
  assert.equal(leadTarget(999999), MAX_LEAD_TARGET);
});

test('discovery batch index accepts only integers inside the hard ceiling', () => {
  assert.equal(batchIndex(0), 0);
  assert.equal(batchIndex('7'), 7);
  assert.equal(batchIndex(undefined), 0);
  assert.equal(batchIndex(MAX_DISCOVERY_BATCHES - 1), MAX_DISCOVERY_BATCHES - 1);
  assert.throws(() => batchIndex(-1), /Invalid discovery batch/);
  assert.throws(() => batchIndex(MAX_DISCOVERY_BATCHES), /Invalid discovery batch/);
  assert.throws(() => batchIndex(1.5), /Invalid discovery batch/);
  assert.throws(() => batchIndex('nine'), /Invalid discovery batch/);
});

test('published batch sizing constants match the README contract', () => {
  assert.equal(MIN_LEAD_TARGET, 1000);
  assert.equal(MAX_LEAD_TARGET, 10000);
  assert.equal(DISCOVERY_BATCH_SIZE, 250);
  assert.equal(MAX_DISCOVERY_BATCHES, 65);
});

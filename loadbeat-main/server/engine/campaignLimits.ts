export const MIN_LEAD_TARGET = 1000;
export const MAX_LEAD_TARGET = 10000;
export const DISCOVERY_BATCH_SIZE = 250;
export const MAX_DISCOVERY_BATCHES = 65;
export function leadTarget(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(MAX_LEAD_TARGET, Math.max(MIN_LEAD_TARGET, Math.floor(parsed))) : MIN_LEAD_TARGET;
}
export function batchIndex(value: unknown) {
  const n = Number(value ?? 0);
  if (!Number.isInteger(n) || n < 0 || n >= MAX_DISCOVERY_BATCHES) throw Error('Invalid discovery batch.');
  return n;
}

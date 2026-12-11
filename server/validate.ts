// Typed request-body validation for the API handler. Every validator throws
// ValidationError (HTTP 400) on bad input instead of letting malformed values
// reach business logic, so routes stay thin and the scanner-visible validation
// boundary lives in exactly one place.

export class ValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function asObject(value: unknown, field = 'body'): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ValidationError(`${field} must be a JSON object.`);
  return value as Record<string, unknown>;
}

export function str(value: unknown, field: string, max = 1000, min = 0): string {
  if (typeof value !== 'string') throw new ValidationError(`${field} must be a string.`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw new ValidationError(`${field} must be at least ${min} characters.`);
  if (trimmed.length > max) throw new ValidationError(`${field} must be at most ${max} characters.`);
  return trimmed;
}

export function optStr(value: unknown, field: string, max = 1000): string {
  return value === undefined || value === null || value === '' ? '' : str(value, field, max);
}

export function url(value: unknown, field = 'url', max = 2048): string {
  const raw = str(value, field, max);
  const explicitScheme = raw.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (explicitScheme && !/^https?$/.test(explicitScheme[1].toLowerCase())) throw new ValidationError(`${field} must use http or https.`);
  let parsed: URL;
  try {
    parsed = new URL(explicitScheme ? raw : 'https://' + raw);
  } catch {
    throw new ValidationError(`${field} must be a valid website address.`);
  }
  if (parsed.username || parsed.password) throw new ValidationError(`${field} must not contain credentials.`);
  return parsed.href;
}

export function uuid(value: unknown, field = 'id'): string {
  const raw = str(value, field, 36);
  if (!/^[0-9a-f-]{36}$/i.test(raw)) throw new ValidationError(`${field} must be a UUID.`);
  return raw;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  const raw = str(value, field, 64);
  if (!allowed.includes(raw as T)) throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}.`);
  return raw as T;
}

export function strArray(value: unknown, field: string, maxItems = 500, maxItem = 200): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError(`${field} must be an array.`);
  if (value.length > maxItems) throw new ValidationError(`${field} must hold at most ${maxItems} items.`);
  return value.map((item, i) => str(item, `${field}[${i}]`, maxItem));
}

export function strRecord(value: unknown, field: string, maxKeys = 16, maxKey = 64, maxValue = 1000): Record<string, string> {
  if (value === undefined || value === null) return {};
  const obj = asObject(value, field);
  const keys = Object.keys(obj);
  if (keys.length > maxKeys) throw new ValidationError(`${field} must hold at most ${maxKeys} keys.`);
  const out: Record<string, string> = {};
  for (const key of keys) {
    str(key, `${field} key`, maxKey, 1);
    if (typeof obj[key] === 'string') out[key] = str(obj[key], `${field}.${key}`, maxValue);
  }
  return out;
}

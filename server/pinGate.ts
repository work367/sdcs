// Shared PIN/session implementation for Node.js and the deployed Worker.
import { timingSafeEqual } from 'node:crypto';
const encoder = new TextEncoder();

/** Runtime bindings the PIN gate reads (Node process env or Cloudflare Worker env). */
export interface AuthEnv {
  SESSION_SECRET?: string;
  PIN_VERIFIER?: string;
  [key: string]: unknown;
}
const security = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store' };
export function json(value: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(value), { status, headers: { ...security, 'Content-Type': 'application/json', ...extra } });
}
export async function boundedText(stream: ReadableStream<Uint8Array> | null | undefined, max: number) {
  if (!stream) return '';
  const reader = stream.getReader();
  let size = 0,
    text = '';
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw Error('Input exceeds the size limit.');
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}
const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unbase64 = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c: string) => c.charCodeAt(0));
async function keyFor(env: AuthEnv) {
  if (!env.SESSION_SECRET) throw Error('Workspace is not configured.');
  return crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function verifyPin(pin: unknown, env: AuthEnv) {
  if (typeof pin !== 'string' || !/^\d{6,7}$/.test(pin) || !env.PIN_VERIFIER) return false;
  const [salt, expectedHex = ''] = env.PIN_VERIFIER.split(':');
  if (!salt || !/^[a-f0-9]{64}$/.test(expectedHex || '')) return false;
  const material = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const derived = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000 }, material, 256));
  const expected = Uint8Array.from(expectedHex.match(/../g) ?? [], (hex) => parseInt(String(hex), 16));
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}
export async function issueSession(env: AuthEnv) {
  const payload = base64url(encoder.encode(JSON.stringify({ expires: Date.now() + 28800000, nonce: crypto.randomUUID() })));
  const sig = await crypto.subtle.sign('HMAC', await keyFor(env), encoder.encode(payload));
  return payload + '.' + base64url(sig);
}
export async function validSession(request: Request, env: AuthEnv) {
  if (!env.SESSION_SECRET) return false;
  const token = (request.headers.get('cookie') || '')
    .split(';')
    .map((s: string) => s.trim())
    .find((s: string) => s.startsWith('pulse_session='))
    ?.slice(14);
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts as [string, string];
    if (!(await crypto.subtle.verify('HMAC', await keyFor(env), unbase64(sig), encoder.encode(payload)))) return false;
    return JSON.parse(new TextDecoder().decode(unbase64(payload))).expires > Date.now();
  } catch {
    return false;
  }
}
export const cookie = (token: string, clear = false) => 'pulse_session=' + token + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + (clear ? '0' : '28800');

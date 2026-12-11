import { isIP } from 'node:net';
import { boundedText } from './pinGate.js';
function publicIP(ip: string) {
  if (isIP(ip) === 4) {
    const [a = 0, b = 0] = ip.split('.').map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || b === 2)) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0)
    );
  }
  return isIP(ip) === 6 && /^[23][0-9a-f]{0,3}:/i.test(ip) && !/^2001:db8:/i.test(ip);
}
export function publicReader() {
  const dnsCache = new Map<string, boolean>();
  let requests = 0;
  return async function read(input: string, redirects = 0): Promise<{ status: number; url: string; headers: Record<string, string>; body: string }> {
    if (redirects > 4 || ++requests > 28) throw Error('Website request limit reached.');
    const url = new URL(input),
      host = url.hostname.replace(/^\[|\]$/g, '');
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || (url.port && !['80', '443'].includes(url.port))) throw Error('Use a public HTTP or HTTPS URL on a standard port.');
    if (host === 'localhost' || (!host.includes('.') && !isIP(host)) || /\.(?:local|internal|localhost)$/i.test(host)) throw Error('Private addresses cannot be scanned.');
    if (isIP(host)) {
      if (!publicIP(host)) throw Error('Private addresses cannot be scanned.');
    } else if (!dnsCache.has(host)) {
      const addresses: string[] = [];
      interface DnsAnswer {
        type: number;
        data: string;
      }
      for (const type of ['A', 'AAAA']) {
        const res = await fetch('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(host) + '&type=' + type, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000) });
        if (!res.ok) throw Error('Unable to resolve the website.');
        const data = JSON.parse(await boundedText(res.body, 64000));
        addresses.push(...((data.Answer || []) as DnsAnswer[]).filter((answer) => answer.type === 1 || answer.type === 28).map((answer) => answer.data));
      }
      if (!addresses.length || addresses.some((ip) => !publicIP(ip))) throw Error('Website must resolve to public IP addresses.');
      dnsCache.set(host, true);
    }
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(url.href, { redirect: 'manual', headers: { 'User-Agent': 'PulseContactFinder/1.0', Accept: 'text/html,text/plain;q=0.9' }, signal: controller.signal });
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel();
        return read(new URL(location, url).href, redirects + 1);
      }
      const type = res.headers.get('content-type') || '';
      if (!/text\/(html|plain)|application\/xhtml/i.test(type) && res.status === 200) {
        await res.body?.cancel();
        return { status: res.status, url: url.href, headers: { 'content-type': type }, body: '' };
      }
      return { status: res.status, url: url.href, headers: { 'content-type': type }, body: await boundedText(res.body, 1500000) };
    } finally {
      clearTimeout(timer);
    }
  };
}

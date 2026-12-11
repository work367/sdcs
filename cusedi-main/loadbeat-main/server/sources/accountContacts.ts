import { normalizePhone } from '../engine/contactExtractor.js';
import type { WhatsAppContact } from '../engine/whatsappCampaign.js';
export async function accountContacts(input: any) {
  const provider = String(input.provider || ''),
    token = String(input.token || '');
  if (!token || token.length > 1000) throw Error('A provider API token is required.');
  let url: string,
    method = 'GET',
    body: any;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (provider === 'wasender') {
    const page = Math.min(10000, Math.max(1, Number(input.page) || 1));
    url = `https://www.wasenderapi.com/api/contacts?paginated=true&page=${page}&limit=100`;
    headers.Authorization = 'Bearer ' + token;
  } else if (provider === 'green') {
    const instance = String(input.instanceId || '');
    if (!/^\d{5,20}$/.test(instance) || !/^[-a-zA-Z0-9_]{10,1000}$/.test(token)) throw Error('Valid GREEN-API instance ID and token are required.');
    const base = new URL(input.apiUrl || 'https://api.green-api.com');
    if (base.protocol !== 'https:' || !/(^|\.)api\.green-api\.com$/.test(base.hostname) || base.username || base.password || base.port) throw Error('Use the api.green-api.com URL from your GREEN-API account.');
    const action = input.action === 'info' ? 'getContactInfo' : 'getContacts';
    url = base.origin + `/waInstance${instance}/${action}/${encodeURIComponent(token)}`;
    if (action === 'getContactInfo') {
      const phone = normalizePhone(String(input.phone || ''), String(input.country || '')).phone;
      if (!phone) throw Error('Supply a known phone number to look up.');
      method = 'POST';
      body = { chatId: phone.slice(1) + '@c.us' };
      headers['Content-Type'] = 'application/json';
    }
  } else throw Error('Unsupported contact provider.');
  const response = await fetch(url, { method, headers, redirect: 'error', ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error(`${provider === 'green' ? 'GREEN-API' : 'WasenderAPI'} returned HTTP ${response.status}. Check the token and connected session.`);
  const data = (await response.json()) as any;
  const items = provider === 'green' ? (Array.isArray(data) ? data : [data]) : Array.isArray(data.data) ? data.data : data.data?.items || [];
  const contacts: WhatsAppContact[] = [];
  for (const item of items) {
    const id = String(item.jid || item.id || item.chatId || '');
    if (/@(lid|g\.us|broadcast|newsletter)$/.test(id)) continue;
    let raw = String(item.phone || '');
    if (!raw && /^\d{8,15}(?:@(?:c\.us|s\.whatsapp\.net))?$/.test(id)) raw = '+' + id.split('@')[0];
    if (!raw && input.action === 'info') raw = String(input.phone || '');
    const number = normalizePhone(raw, input.country || '').phone;
    if (!number) continue;
    const name = item.name || item.contactName || item.notify || item.verifiedName || number;
    contacts.push({
      number,
      name,
      country: '',
      city: '',
      kind: item.isBusiness ? 'business' : 'unspecified',
      status: 'IMPORTED_WHATSAPP',
      sources: [provider === 'green' ? 'https://green-api.com/' : 'https://wasenderapi.com/'],
      sourceNames: [provider === 'green' ? 'GREEN-API' : 'WasenderAPI'],
      evidence: ['Phone returned by your authorized WhatsApp account API'],
      discoveredAt: new Date().toISOString(),
      score: 75,
    });
  }
  const pagination = data.data?.pagination || data.pagination;
  return {
    contacts,
    page: Number(input.page) || 1,
    hasMore: provider === 'wasender' && (pagination?.has_more === true || pagination?.hasMore === true || pagination?.current_page < pagination?.last_page || (!pagination && items.length === 100)),
    skipped: items.length - contacts.length,
  };
}

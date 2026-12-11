import { normalizePhone } from '../engine/contactExtractor.js';
import type { WhatsAppContact } from '../engine/whatsappCampaign.js';
export async function wassengerRequest(action: string, input: any, token: string) {
  if (!token || typeof token !== 'string' || token.length > 1000) throw Error('Add your Wassenger API key in Sources.');
  const device = String(input.deviceId || ''),
    wid = String(input.groupId || '');
  let path: string,
    method = 'GET',
    body: any;
  if (['contacts', 'groups', 'participants'].includes(action) && !/^[a-f0-9]{24}$/i.test(device)) throw Error('Select a connected Wassenger number first.');
  const page = Math.min(300, Math.max(0, Number(input.page) || 0));
  if (action === 'devices') path = '/devices?size=100';
  else if (action === 'contacts') path = `/chat/${device}/contacts?type=user&size=250&page=${page}`;
  else if (action === 'groups') path = `/devices/${device}/groups?size=100&page=${page}`;
  else if (action === 'participants') {
    if (!/^[0-9-]{8,50}@g\.us$/.test(wid)) throw Error('Select an accessible WhatsApp group.');
    path = `/chat/${device}/chats/${encodeURIComponent(wid)}/participants?size=250&page=${page}`;
  } else if (action === 'verify') {
    const phone = normalizePhone(String(input.phone || ''), String(input.country || '')).phone;
    if (!phone) throw Error('A valid supplied phone number is required.');
    path = '/numbers/exists';
    method = 'POST';
    body = { phone };
  } else throw Error('Unsupported Wassenger action.');
  const response = await fetch('https://api.wassenger.com/v1' + path, {
    method,
    headers: { Token: token, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const rawText = await response.text();
  let data: any;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = {};
  }
  if (action === 'verify' && response.status === 404 && data.exists === false) return { exists: false, phone: body.phone, checkedAt: new Date().toISOString(), provider: 'Wassenger' };
  if (!response.ok) throw Error(`Wassenger HTTP ${response.status}: check your key, connected number, permissions and quota.`);
  if (action === 'verify')
    return { exists: data.exists === true, phone: data.phone || body.phone, isBusiness: data.isBusiness === true, name: data.businessInfo?.name || '', checkedAt: new Date().toISOString(), provider: 'Wassenger' };
  const items = Array.isArray(data)
    ? data
    : Array.isArray(data.results)
      ? data.results
      : Array.isArray(data.contacts)
        ? data.contacts
        : Array.isArray(data.groups)
          ? data.groups
          : Array.isArray(data.data)
            ? data.data
            : [];
  if (action === 'devices') return { items: items.map((d: any) => ({ id: d.id, phone: d.phone, alias: d.alias, status: d.status, sessionStatus: d.session?.status || d.sessionStatus })), hasMore: items.length === 100 };
  if (action === 'groups')
    return {
      items: items.map((g: any) => ({ id: g.wid || g.id, name: g.name || g.subject || 'WhatsApp group', participantsCount: g.participantsCount || g.size || g.participants?.length || 0 })),
      hasMore: items.length === 100,
    };
  const contacts: WhatsAppContact[] = [];
  for (const item of items) {
    const raw = typeof item.phone === 'string' ? item.phone : /^\d{8,15}@c\.us$/.test(item.id || '') ? '+' + item.id.split('@')[0] : '';
    const phone = normalizePhone(raw).phone;
    if (!phone) continue;
    contacts.push({
      number: phone,
      name: [item.name, item.surname].filter(Boolean).join(' ') || phone,
      country: item.country?.name || '',
      city: '',
      kind: item.kind === 'business' ? 'business' : item.kind === 'personal' ? 'personal' : 'unspecified',
      status: 'IMPORTED_WHATSAPP',
      sources: [`https://app.wassenger.com/contacts/${device}/${phone.slice(1)}`],
      sourceNames: ['Wassenger ' + (action === 'participants' ? 'group' : 'contacts')],
      evidence: [action === 'participants' ? `Authorized group: ${wid}` : 'Imported from your connected Wassenger workspace'],
      discoveredAt: new Date().toISOString(),
      score: 75,
    });
  }
  return { contacts, hasMore: items.length === 250, page, skipped: items.length - contacts.length };
}

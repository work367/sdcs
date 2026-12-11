import { useState } from 'react';
import { Database, KeyRound, Users } from 'lucide-react';
import { field, primary, secondary, type Contact } from './styles';

type Props = {
  keys: Record<string, string>;
  changeKey: (key: string, value: string) => void;
  add: (incoming: Contact[]) => { duplicates: number };
  setStatus: (message: string) => void;
  api: (path: string, body?: any, signal?: AbortSignal) => Promise<any>;
};

/** Wassenger account integration: connect a number, import contacts and group participants. */
export function WassengerPanel(props: Props) {
  const [devices, setDevices] = useState<any[]>([]);
  const [device, setDevice] = useState('');
  const [waGroups, setWaGroups] = useState<any[]>([]);
  const [group, setGroup] = useState('');
  const [waPage, setWaPage] = useState(0);
  const [waMore, setWaMore] = useState(false);
  const [waAction, setWaAction] = useState('contacts');
  const [waBusy, setWaBusy] = useState(false);

  async function wa(action: string, page = 0) {
    if (waBusy) return;
    setWaBusy(true);
    props.setStatus('Contacting your Wassenger workspace…');
    try {
      const result = await props.api('/api/whatsapp/wassenger', { action, token: props.keys.wassenger, deviceId: device, groupId: group, page });
      if (action === 'devices') {
        setDevices(result.items);
        setDevice(result.items[0]?.id || '');
        props.setStatus(`${result.items.length} connected number(s) returned.`);
      } else if (action === 'groups') {
        setWaGroups(result.items);
        setGroup(result.items[0]?.id || '');
        props.setStatus(`${result.items.length} accessible groups returned.`);
      } else {
        const merged = props.add(result.contacts);
        setWaMore(result.hasMore);
        setWaPage(page);
        setWaAction(action);
        props.setStatus(`Imported ${result.contacts.length - merged.duplicates} new contacts; ${merged.duplicates} duplicates merged. ${result.skipped || 0} records had no public phone field.`);
      }
    } catch (e: any) {
      props.setStatus(e.message);
    } finally {
      setWaBusy(false);
    }
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 max-w-5xl">
      <div className="flex justify-between gap-4">
        <div>
          <h2 className="font-bold text-lg">Wassenger contacts & groups</h2>
          <p className="text-xs text-slate-500 leading-6 mt-2">
            Import from your connected WhatsApp number and groups available to that account. This is account-based access, separate from worldwide public-web discovery.
          </p>
        </div>
        <a href="https://wassenger.com/developers" target="_blank" rel="noreferrer" className="text-cyan-700 text-xs shrink-0">
          API docs ↗
        </a>
      </div>
      <label className="block text-xs font-semibold mt-5">
        Wassenger API key
        <input type="password" autoComplete="off" className={field + ' mt-2 max-w-xl'} value={props.keys.wassenger} onChange={(e) => props.changeKey('wassenger', e.target.value)} placeholder="Token header API key" />
      </label>
      <div className="flex flex-wrap gap-3 mt-4">
        <button className={primary} disabled={waBusy || !props.keys.wassenger} onClick={() => wa('devices')}>
          <KeyRound size={14} />
          Connect & list numbers
        </button>
        <select
          aria-label="Connected Wassenger number"
          className={field + ' !w-auto max-w-full'}
          value={device}
          onChange={(e) => {
            setDevice(e.target.value);
            setWaGroups([]);
            setGroup('');
            setWaMore(false);
          }}
        >
          <option value="">Select a connected number</option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.alias || d.phone || d.id} · {d.sessionStatus || d.status}
            </option>
          ))}
        </select>
      </div>
      <div className="border-t border-slate-100 mt-6 pt-5 flex flex-wrap gap-3">
        <button className={secondary} disabled={waBusy || !device} onClick={() => wa('contacts', 0)}>
          <Database size={14} />
          Import contacts
        </button>
        <button className={secondary} disabled={waBusy || !device} onClick={() => wa('groups')}>
          <Users size={14} />
          List my groups
        </button>
        {waMore && (
          <button className={primary} disabled={waBusy} onClick={() => wa(waAction, waPage + 1)}>
            Import next page
          </button>
        )}
      </div>
      {waGroups.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-3">
          <select
            aria-label="Accessible Wassenger group"
            className={field + ' !w-auto max-w-full'}
            value={group}
            onChange={(e) => {
              setGroup(e.target.value);
              setWaMore(false);
            }}
          >
            {waGroups.map((g) => (
              <option value={g.id} key={g.id}>
                {g.name} · {g.participantsCount} participants
              </option>
            ))}
          </select>
          <button className={primary} disabled={waBusy || !group} onClick={() => wa('participants', 0)}>
            Import group participants
          </button>
        </div>
      )}
      <div className="mt-6 p-4 bg-slate-50 rounded-xl text-xs text-slate-500 leading-6">
        Only records with phone numbers are imported. Private IDs, profile pictures and message content are excluded. Number checks run only when you click <strong>Verify</strong> on an existing contact and use your
        provider quota.
      </div>
    </section>
  );
}

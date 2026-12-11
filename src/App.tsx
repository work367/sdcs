import React, { useEffect, useState } from 'react';
import { WhatsAppWorkspace } from './components/Workspace';
import { PlayBeatLogo } from './components/PlayBeatLogo';
import { Lock, ArrowRight } from 'lucide-react';

// Single-purpose app: unlock with the workspace PIN, then generate leads and
// message them on WhatsApp. There is no public landing surface.
export default function App() {
  const [unlocked, setUnlocked] = useState<boolean | null>(null),
    [pin, setPin] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/auth/session')
      .then((r) => r.json())
      .then((d) => setUnlocked(d.unlocked === true))
      .catch(() => setUnlocked(false));
  }, []);
  const lock = async () => {
    try {
      await fetch('/api/auth/lock', { method: 'POST' });
    } finally {
      setUnlocked(false);
      setPin('');
    }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || 'Unable to unlock.');
      setUnlocked(true);
      setPin('');
    } catch (e: any) {
      setError(e.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  if (unlocked === null) return <main className="min-h-screen bg-slate-950" />;

  if (!unlocked)
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-5">
        <section className="w-full max-w-md rounded-3xl bg-slate-950 border border-cyan-600/40 p-8 shadow-[0_0_80px_#06b6d433]">
          <div className="flex justify-center mb-4">
            <PlayBeatLogo size="md" showSubline={false} />
          </div>
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center mx-auto mb-6">
            <Lock size={24} />
          </div>
          <p className="text-[10px] tracking-[.25em] text-cyan-400 font-bold uppercase text-center">PlayBeat LeadPulse21</p>
          <h1 className="font-black text-2xl mt-2 text-center">Lead generation → WhatsApp</h1>
          <p className="text-xs text-slate-400 leading-6 mt-3 mb-6 text-center">Enter your workspace PIN to generate leads worldwide and send them WhatsApp messages.</p>
          <form onSubmit={submit}>
            <label htmlFor="workspace-pin" className="text-xs font-bold text-slate-400">
              Workspace PIN
            </label>
            <input
              id="workspace-pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              pattern="[0-9]{6,7}"
              minLength={6}
              maxLength={7}
              required
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="w-full my-3 rounded-xl bg-slate-900 border border-slate-700 p-4 text-center text-2xl tracking-[.5em] text-white outline-none focus:border-cyan-400"
              placeholder="•••••••"
            />
            <button disabled={busy} className="w-full rounded-xl bg-cyan-400 text-slate-950 font-extrabold text-xs py-4 flex items-center justify-center gap-3 disabled:opacity-50">
              {busy ? 'Unlocking…' : 'Unlock workspace'}
              <ArrowRight size={15} />
            </button>
            <p role="status" className="text-xs text-rose-300 mt-4 text-center">
              {error}
            </p>
          </form>
        </section>
      </main>
    );

  return <WhatsAppWorkspace onLock={lock} />;
}

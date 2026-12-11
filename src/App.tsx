import React, { useEffect, useState } from 'react';
import { PlayBeatLandingPage } from './components/PlayBeatLandingPage';
import { WhatsAppWorkspace } from './components/WhatsAppWorkspace';
import type { AuthUser } from './types';
import { Lock, X, ArrowRight } from 'lucide-react';
export default function App() {
  const [unlocked, setUnlocked] = useState(false),
    [view, setView] = useState<'landing' | 'app'>('landing'),
    [modal, setModal] = useState(false),
    [pin, setPin] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/auth/session')
      .then((r) => r.json())
      .then((d) => setUnlocked(d.unlocked === true))
      .catch(() => {});
    try {
      localStorage.removeItem('playbeat_lead_pulse_auth');
    } catch {
      /* private browsing may block storage access */
    }
  }, []);
  const user: AuthUser | null = unlocked ? { email: 'Authorized operator', name: 'PlayBeat WhatsApp Operator', role: 'ADMIN', token: '', loginTime: '' } : null;
  const enter = () => {
    if (unlocked) setView('app');
    else {
      setModal(true);
      setError('');
    }
  };
  const lock = async () => {
    try {
      await fetch('/api/auth/lock', { method: 'POST' });
    } finally {
      setUnlocked(false);
      setView('landing');
      setPin('');
      setModal(false);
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
      setView('app');
      setModal(false);
      setPin('');
    } catch (e: any) {
      setError(e.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {view === 'app' && unlocked ? <WhatsAppWorkspace onLock={lock} onLanding={() => setView('landing')} /> : <PlayBeatLandingPage onOpenLogin={enter} onEnterApp={enter} authUser={user} onSignOut={lock} />}
      {modal && (
        <div
          className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-[100] flex items-center justify-center p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModal(false);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="pin-title" className="relative w-full max-w-md rounded-3xl bg-slate-950 text-white border border-cyan-600/40 p-8 shadow-[0_0_80px_#06b6d433]">
            <button aria-label="Close PIN dialog" onClick={() => setModal(false)} className="absolute right-5 top-5 text-slate-400">
              <X size={20} />
            </button>
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center mb-6">
              <Lock size={24} />
            </div>
            <p className="text-[10px] tracking-[.25em] text-cyan-400 font-bold uppercase">PlayBeat LeadPulse21</p>
            <h2 id="pin-title" className="font-black text-2xl mt-2">
              Unlock WhatsApp discovery
            </h2>
            <p className="text-xs text-slate-400 leading-6 mt-3 mb-6">Enter your workspace PIN to access worldwide discovery, connected APIs and your WhatsApp contact list.</p>
            <form onSubmit={submit}>
              <label htmlFor="workspace-pin" className="text-xs font-bold text-slate-400">
                6-digit workspace PIN
              </label>
              <input
                id="workspace-pin"
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                autoFocus
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                className="w-full my-3 rounded-xl bg-slate-900 border border-slate-700 p-4 text-center text-2xl tracking-[.5em] text-white outline-none focus:border-cyan-400"
                placeholder="••••••"
              />
              <button disabled={busy} className="w-full rounded-xl bg-cyan-400 text-slate-950 font-extrabold text-xs py-4 flex items-center justify-center gap-3 disabled:opacity-50">
                {busy ? 'Unlocking…' : 'Unlock workspace'}
                <ArrowRight size={15} />
              </button>
              <p role="status" className="text-xs text-rose-300 mt-4">
                {error}
              </p>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

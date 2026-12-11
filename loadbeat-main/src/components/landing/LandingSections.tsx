import { ArrowRight, BarChart3, Check, CheckCircle2, Cpu, Globe2, Lock, Share2, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { PlayBeatLogo } from '../PlayBeatLogo';
import type { AuthUser } from '../../types';

type Props = {
  authUser: AuthUser | null;
  onOpenLogin: () => void;
  onEnterApp: () => void;
  activeFeatureTab: 'capture' | 'ai' | 'analytics' | 'multichannel';
  setActiveFeatureTab: (tab: 'capture' | 'ai' | 'analytics' | 'multichannel') => void;
};

/** Marketing tail of the landing page: feature ribbon, access banner, feature
 * architecture, pricing and footer. State and auth handlers live in the shell. */
export function LandingSections({ authUser, onOpenLogin, onEnterApp, activeFeatureTab, setActiveFeatureTab }: Props) {
  return (
    <>
      {/* Feature Highlights Ribbon matching the bottom of the uploaded image */}
      <section className="relative z-20 border-y border-cyan-900/40 bg-gradient-to-r from-slate-950 via-[#070d24] to-slate-950 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-800/80">
            {/* Feature 1: Lead Capture */}
            <button
              onClick={() => setActiveFeatureTab('capture')}
              className={`p-3 rounded-xl flex items-center justify-center gap-3 transition-all cursor-pointer text-left ${
                activeFeatureTab === 'capture' ? 'bg-cyan-500/10 border border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.2)]' : 'hover:bg-slate-900/60'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-950/80 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.3)]">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white tracking-tight">Lead Capture</h4>
                <p className="text-[11px] text-slate-400 font-normal">Real-time Worldwide Extraction</p>
              </div>
            </button>

            {/* Feature 2: AI Automation */}
            <button
              onClick={() => setActiveFeatureTab('ai')}
              className={`p-3 rounded-xl flex items-center justify-center gap-3 transition-all cursor-pointer text-left ${
                activeFeatureTab === 'ai' ? 'bg-cyan-500/10 border border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.2)]' : 'hover:bg-slate-900/60'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-950/80 border border-blue-500/30 flex items-center justify-center text-blue-400 shadow-[0_0_10px_rgba(37,99,235,0.3)]">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white tracking-tight">AI Automation</h4>
                <p className="text-[11px] text-slate-400 font-normal">Smart Lead Scoring & Filtering</p>
              </div>
            </button>

            {/* Feature 3: Analytics & Reports */}
            <button
              onClick={() => setActiveFeatureTab('analytics')}
              className={`p-3 rounded-xl flex items-center justify-center gap-3 transition-all cursor-pointer text-left ${
                activeFeatureTab === 'analytics' ? 'bg-cyan-500/10 border border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.2)]' : 'hover:bg-slate-900/60'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-sky-950/80 border border-sky-500/30 flex items-center justify-center text-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.3)]">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white tracking-tight">Analytics & Reports</h4>
                <p className="text-[11px] text-slate-400 font-normal">Interactive BI Insights & CSV</p>
              </div>
            </button>

            {/* Feature 4: Multi-Channel */}
            <button
              onClick={() => setActiveFeatureTab('multichannel')}
              className={`p-3 rounded-xl flex items-center justify-center gap-3 transition-all cursor-pointer text-left ${
                activeFeatureTab === 'multichannel' ? 'bg-cyan-500/10 border border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.2)]' : 'hover:bg-slate-900/60'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.3)]">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white tracking-tight">Multi-Channel</h4>
                <p className="text-[11px] text-slate-400 font-normal">WhatsApp contacts & source evidence</p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Authorized Personnel Banner Gate Alert */}
      <section className="relative z-20 py-8 bg-slate-950 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-6 rounded-2xl bg-gradient-to-r from-cyan-950/40 via-slate-900 to-blue-950/40 border border-cyan-500/30 flex flex-col md:flex-row items-center justify-between gap-6 shadow-[0_0_30px_rgba(6,182,212,0.15)]">
            <div className="flex items-start sm:items-center gap-4">
              <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-400 shrink-0">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white tracking-tight">Restricted Access — Authorized Personnel Only</h3>
                  <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-rose-950/80 text-rose-300 border border-rose-500/30 rounded-full">Protected</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                  The internal PlayBeat Lead Pulse Waterfall Engine and Discovery console are secured for verified company administrators. Use your workspace PIN for campaigns, connected contact imports, verification and
                  CSV exports. API keys are kept in memory for the session.
                </p>
              </div>
            </div>

            <button
              id="btn-banner-authorized-login"
              onClick={authUser ? onEnterApp : onOpenLogin}
              className="px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.4)] flex items-center gap-2 transition-all shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-slate-950" />
              <span>{authUser ? 'Go To Command Console' : 'Unlock with PIN'}</span>
              <ArrowRight className="w-4 h-4 text-slate-950" />
            </button>
          </div>
        </div>
      </section>

      {/* Detailed Features & Architecture Section */}
      <section id="features" className="py-20 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center space-y-3 mb-16">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-400 bg-cyan-950/50 px-3 py-1 rounded-full border border-cyan-500/20">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>LeadPulse21 WhatsApp Edition</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Built Around WhatsApp Discovery</h2>
            <p className="text-sm text-slate-400 max-w-2xl mx-auto">Worldwide public discovery, connected WhatsApp contacts and groups, and optional provider verification — focused on WhatsApp numbers.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Card 1 */}
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-cyan-500/40 transition-all space-y-4">
              <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Globe2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">Global Waterfall Engine</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Routes searches through live OpenStreetMap listings and connected Brave, Serper, Google Places or OpenCorporates APIs, then enriches public websites.
              </p>
              <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>OpenStreetMap and website extraction without a key</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Optional authenticated search APIs</span>
                </li>
              </ul>
            </div>

            {/* Card 2 */}
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-blue-500/40 transition-all space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">Strict WhatsApp & Contact Validation</h3>
              <p className="text-xs text-slate-400 leading-relaxed">Retains explicit public WhatsApp evidence and user imports separately. Wassenger can check account availability for supplied numbers when connected.</p>
              <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Public WhatsApp link verification protocol</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Business, personal and unspecified labels</span>
                </li>
              </ul>
            </div>

            {/* Card 3 */}
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-sky-500/40 transition-all space-y-4">
              <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <BarChart3 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">Power BI Style Analytics</h3>
              <p className="text-xs text-slate-400 leading-relaxed">Executive dashboards with lead type breakdown (B2B, Enterprise, SMB), conversion probabilities, and one-click filtered CSV exports.</p>
              <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>100-point intelligent lead quality rating</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Instant CRM integration format readiness</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Solutions / Pricing Section */}
      <section id="pricing" className="py-20 bg-slate-950/80 border-t border-slate-800/80 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-12">
          <div className="space-y-3">
            <h2 className="text-3xl font-black text-white">Enterprise Tier Deployment</h2>
            <p className="text-xs text-slate-400 max-w-xl mx-auto">PlayBeat Lead Pulse is provisioned for dedicated enterprise instances with authorized admin credentials.</p>
          </div>

          <div className="max-w-md mx-auto p-8 rounded-3xl bg-gradient-to-b from-slate-900 to-black border-2 border-cyan-500/40 shadow-[0_0_40px_rgba(6,182,212,0.25)] space-y-6 text-left relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-cyan-400 text-slate-950 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-bl-xl">Active Fleet Instance</div>

            <div className="space-y-1">
              <div className="text-xs font-bold text-cyan-400 uppercase tracking-wider">PlayBeat Full Access</div>
              <div className="text-3xl font-black text-white">Authorized Plan</div>
              <div className="text-xs text-slate-400">Included with Administrator Access Key</div>
            </div>

            <div className="space-y-3 py-4 border-y border-slate-800 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Location and keyword discovery campaigns</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Full Open Data & Directory Adapter Fleet (15+ Sources)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>WhatsApp Validation & Contact Enrichment Engine</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>CRM Export & Power BI Analytics Modules</span>
              </div>
            </div>

            <button
              onClick={authUser ? onEnterApp : onOpenLogin}
              className="w-full py-3.5 rounded-xl text-xs font-black uppercase tracking-wider bg-gradient-to-r from-cyan-400 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.4)] flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Lock className="w-4 h-4 text-slate-950" />
              <span>{authUser ? 'Access Active Console' : 'Sign In As Administrator'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="py-12 border-t border-slate-900 bg-black text-xs text-slate-500 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <PlayBeatLogo size="sm" showSubline={false} />
            <span className="text-slate-400">© 2026 PlayBeat Digital • nextradepro.top</span>
          </div>

          <div className="flex items-center gap-6 text-slate-400 text-xs">
            <a href="#hero" className="hover:text-cyan-400 transition-colors">
              Home
            </a>
            <a href="#features" className="hover:text-cyan-400 transition-colors">
              Features
            </a>
            <a href="#pricing" className="hover:text-cyan-400 transition-colors">
              Pricing
            </a>
            <button onClick={onOpenLogin} className="hover:text-cyan-400 transition-colors cursor-pointer">
              Admin Portal Login
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}

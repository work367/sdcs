import React, { useState } from 'react';
import { ArrowRight, Play, Zap, TrendingUp, ShieldCheck, Target, Cpu, BarChart3, Lock, ChevronRight, Globe2, Menu, X, Users } from 'lucide-react';
import { PlayBeatLogo } from './PlayBeatLogo';
import { LandingSections } from './landing/LandingSections';
import { AuthUser } from '../types';

interface PlayBeatLandingPageProps {
  onOpenLogin: () => void;
  onEnterApp: () => void;
  authUser: AuthUser | null;
  onSignOut: () => void;
}

export const PlayBeatLandingPage: React.FC<PlayBeatLandingPageProps> = ({ onOpenLogin, onEnterApp, authUser, onSignOut }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeFeatureTab, setActiveFeatureTab] = useState<'capture' | 'ai' | 'analytics' | 'multichannel'>('capture');
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#050814] text-white selection:bg-cyan-500 selection:text-black font-sans relative overflow-x-hidden">
      {/* Background Neon Grid & Cybernetic Atmosphere */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-blue-900/30 via-[#050814] to-black pointer-events-none" />

      {/* Ambient Blue Laser Beams & Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-b from-cyan-500/15 via-blue-600/10 to-transparent blur-3xl pointer-events-none" />
      <div className="absolute top-48 left-10 w-96 h-96 bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute top-72 right-10 w-96 h-96 bg-blue-600/15 rounded-full blur-[120px] pointer-events-none" />

      {/* Top Header Navigation */}
      <header className="relative z-40 border-b border-cyan-900/30 bg-[#050814]/85 backdrop-blur-md sticky top-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <PlayBeatLogo size="sm" />
          </div>

          {/* Center Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold tracking-wide text-slate-300">
            <a href="#hero" className="text-cyan-400 relative py-1 border-b-2 border-cyan-400 font-bold transition-colors">
              Home
            </a>
            <a href="#features" className="hover:text-cyan-300 transition-colors">
              Features
            </a>
            <a href="#solutions" className="hover:text-cyan-300 transition-colors">
              Solutions
            </a>
            <a href="#pricing" className="hover:text-cyan-300 transition-colors">
              Pricing
            </a>
            <a href="#about" className="hover:text-cyan-300 transition-colors">
              About
            </a>
            <a href="#contact" className="hover:text-cyan-300 transition-colors">
              Contact
            </a>
          </nav>

          {/* Right Action: Authorized Personnel CTA */}
          <div className="hidden sm:flex items-center gap-3">
            {authUser ? (
              <div className="flex items-center gap-2">
                <button
                  id="btn-landing-enter-console"
                  onClick={onEnterApp}
                  className="px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-cyan-400 to-blue-600 text-black shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:brightness-110 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-black" />
                  <span>Enter Command Center</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button onClick={onSignOut} className="px-3 py-2 rounded-full text-xs font-semibold text-slate-400 hover:text-white border border-slate-700/80 hover:border-slate-500 transition-colors">
                  Lock Portal
                </button>
              </div>
            ) : (
              <button
                id="btn-landing-get-started"
                onClick={onOpenLogin}
                className="group px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-cyan-500/20 to-blue-600/20 hover:from-cyan-500 hover:to-blue-600 border border-cyan-400/60 hover:border-cyan-300 text-cyan-300 hover:text-black shadow-[0_0_15px_rgba(6,182,212,0.25)] transition-all duration-300 flex items-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-cyan-400 group-hover:text-black transition-colors" />
                <span>Get Started</span>
              </button>
            )}
          </div>

          {/* Mobile hamburger */}
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60">
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden px-4 pt-2 pb-6 bg-slate-950/95 border-b border-cyan-900/40 space-y-3">
            <a href="#hero" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-semibold text-cyan-400">
              Home
            </a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-semibold text-slate-300">
              Features
            </a>
            <a href="#solutions" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-semibold text-slate-300">
              Solutions
            </a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-semibold text-slate-300">
              Pricing
            </a>
            <div className="pt-3 border-t border-slate-800">
              {authUser ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onEnterApp();
                  }}
                  className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-cyan-400 text-black text-center"
                >
                  Enter Command Center
                </button>
              ) : (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenLogin();
                  }}
                  className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-cyan-400 to-blue-600 text-black text-center"
                >
                  Authorized Login (Get Started)
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="hero" className="relative z-10 pt-12 pb-20 lg:pt-16 lg:pb-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Top Big Branding Banner matching uploaded image */}
          <div className="flex flex-col items-center justify-center text-center pb-10">
            <PlayBeatLogo size="xl" />
          </div>

          {/* Two-column Hero Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Content */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              {/* Eyebrow Tagline */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/60 border border-cyan-500/30 text-cyan-400 text-xs font-extrabold tracking-widest uppercase shadow-[0_0_10px_rgba(6,182,212,0.2)]">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                <span>WHATSAPP CONTACTS • WORLDWIDE DISCOVERY</span>
              </div>

              {/* Main Display Headline */}
              <h1 className="text-4xl sm:text-5xl xl:text-6xl font-black tracking-tight leading-[1.1]">
                Discover WhatsApp{' '}
                <span
                  className="block text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-cyan-400 to-blue-500"
                  style={{
                    filter: 'drop-shadow(0 0 25px rgba(6,182,212,0.45))',
                  }}
                >
                  Contacts Worldwide
                </span>
              </h1>

              {/* Description Paragraph */}
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl mx-auto lg:mx-0">
                PlayBeat LeadPulse21 combines live source APIs, public contact pages and authorized WhatsApp imports in one focused discovery workspace.
              </p>

              {/* Call-to-Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
                <button
                  id="btn-hero-get-started"
                  onClick={authUser ? onEnterApp : onOpenLogin}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-full text-sm font-bold uppercase tracking-wider bg-gradient-to-r from-cyan-400 via-cyan-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 shadow-[0_0_25px_rgba(6,182,212,0.5)] hover:shadow-[0_0_35px_rgba(6,182,212,0.7)] flex items-center justify-center gap-2.5 transition-all duration-300 transform hover:-translate-y-0.5 cursor-pointer"
                >
                  <span>{authUser ? 'Open WhatsApp Console' : 'Get Started Now'}</span>
                  <ArrowRight className="w-4 h-4 text-slate-950" />
                </button>

                <button
                  id="btn-hero-watch-demo"
                  onClick={() => setDemoModalOpen(true)}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full text-sm font-bold tracking-wide bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/80 hover:border-cyan-400/60 shadow-xs flex items-center justify-center gap-2.5 transition-all cursor-pointer"
                >
                  <div className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400">
                    <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                  </div>
                  <span>Watch Demo</span>
                </button>
              </div>

              {/* Metric Proof Badges */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <div className="text-lg font-black text-white leading-none">Global</div>
                    <div className="text-[11px] text-slate-400 font-medium">Country & City</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <div className="text-lg font-black text-white leading-none">Source</div>
                    <div className="text-[11px] text-slate-400 font-medium">Evidence Retained</div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <div className="text-lg font-black text-white leading-none">PIN</div>
                    <div className="text-[11px] text-slate-400 font-medium">Protected Access</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:hidden text-center text-[10px] text-slate-500">Product illustration · No sample contacts are added to your results</div>
            {/* Right Visual 3D Showcase (Pedestal, Laptop & Mobile Mockup, Holographic Globe) */}
            <div className="lg:col-span-6 relative flex items-center justify-center">
              {/* Neon Circular Stage / Pedestal Rings */}
              <div className="relative w-full max-w-[540px] aspect-[4/3] flex items-center justify-center">
                {/* Concentric Glowing Stage Rings */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-[480px] h-[240px] rounded-[100%] border-2 border-cyan-500/40 bg-cyan-500/5 shadow-[0_0_60px_rgba(6,182,212,0.3)] transform -rotate-12" />
                  <div className="w-[420px] h-[200px] rounded-[100%] border border-blue-500/50 shadow-[0_0_40px_rgba(37,99,235,0.4)] transform -rotate-12" />
                  <div className="w-[360px] h-[160px] rounded-[100%] border border-cyan-300/60 shadow-[0_0_30px_rgba(103,232,249,0.5)] transform -rotate-12" />
                </div>

                {/* Holographic Background Globe */}
                <div className="absolute -top-12 right-0 w-64 h-64 bg-cyan-500/10 rounded-full border border-cyan-400/20 blur-[1px] flex items-center justify-center animate-pulse pointer-events-none">
                  <Globe2 className="w-48 h-48 text-cyan-400/20 stroke-[1]" />
                </div>

                {/* Laptop 3D Mockup */}
                <div className="relative z-10 w-[84%] bg-slate-900/90 rounded-2xl border-2 border-cyan-500/40 shadow-[0_0_45px_rgba(6,182,212,0.35)] overflow-hidden backdrop-blur-xl transform -rotate-1 hover:rotate-0 transition-transform duration-500">
                  {/* Laptop Top Bar */}
                  <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                    </div>
                    <div className="text-[10px] font-mono text-cyan-400/80 bg-slate-900 px-3 py-0.5 rounded-full border border-slate-800">nextradepro.top/pulse-stream</div>
                    <div className="w-10" />
                  </div>

                  {/* Laptop Screen Content */}
                  <div className="p-4 space-y-3 bg-gradient-to-b from-slate-950 to-slate-900">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PlayBeatLogo size="sm" showSubline={false} />
                        <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider bg-cyan-950/80 px-2 py-0.5 rounded-full border border-cyan-500/30">Live Acquisition Engine</span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />8 Sources Streaming
                      </span>
                    </div>

                    {/* Mini Data Visualizer */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                        <div className="text-[10px] text-slate-400">Total Pipeline</div>
                        <div className="text-sm font-black text-white mt-0.5">24,910 Leads</div>
                        <div className="text-[9px] text-emerald-400 font-bold">+18.4% this wk</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                        <div className="text-[10px] text-slate-400">WhatsApp Verified</div>
                        <div className="text-sm font-black text-emerald-400 mt-0.5">8,420 Active</div>
                        <div className="text-[9px] text-cyan-400 font-bold">Source Evidence</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                        <div className="text-[10px] text-slate-400">AI Scoring</div>
                        <div className="text-sm font-black text-cyan-300 mt-0.5">88.6 Score</div>
                        <div className="text-[9px] text-slate-400">High Intent</div>
                      </div>
                    </div>

                    {/* Animated Spark Wave */}
                    <div className="h-12 w-full bg-slate-950/80 rounded-lg p-2 border border-slate-800/80 flex items-end justify-between gap-1">
                      {[40, 65, 55, 80, 70, 95, 85, 90, 75, 100, 90, 85, 95, 110, 105].map((h, idx) => (
                        <div key={idx} style={{ height: `${(h / 120) * 100}%` }} className="flex-1 rounded-xs bg-gradient-to-t from-blue-600 to-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.4)]" />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Mobile Smartphone 3D Mockup matching uploaded image */}
                <div className="absolute -bottom-6 -right-2 z-20 w-[185px] sm:w-[205px] bg-slate-950 rounded-3xl border-2 border-cyan-400/80 shadow-[0_0_35px_rgba(6,182,212,0.6)] p-2.5 backdrop-blur-2xl transform rotate-3 hover:rotate-0 transition-transform duration-300">
                  {/* Phone Notch */}
                  <div className="w-16 h-3 bg-black rounded-full mx-auto mb-2 border border-slate-800 flex items-center justify-center">
                    <div className="w-2 h-2 rounded-full bg-cyan-500/40" />
                  </div>

                  {/* Phone Header */}
                  <div className="space-y-1 text-left px-1">
                    <div className="text-[9px] text-slate-400 font-medium">New Leads</div>
                    <div className="flex items-center justify-between">
                      <span className="text-base font-black text-white tracking-tight">2,847</span>
                      <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/80 px-1.5 py-0.2 rounded border border-emerald-500/30">+ 12%</span>
                    </div>

                    {/* Phone Chart Line */}
                    <div className="h-8 w-full my-1 flex items-end gap-1">
                      {[30, 45, 60, 50, 75, 65, 90, 85, 100].map((v, i) => (
                        <div key={i} style={{ height: `${v}%` }} className="flex-1 bg-cyan-400 rounded-2xs shadow-[0_0_4px_#38bdf8]" />
                      ))}
                    </div>

                    {/* Phone Menu Items matching uploaded image */}
                    <div className="space-y-1 pt-1 font-sans text-[10px] font-semibold text-slate-300">
                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between hover:border-cyan-500/40 transition-colors">
                        <div className="flex items-center gap-1.5">
                          <Users className="w-3 h-3 text-cyan-400" />
                          <span>Leads</span>
                        </div>
                        <ChevronRight className="w-3 h-3 text-slate-500" />
                      </div>

                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between hover:border-cyan-500/40 transition-colors">
                        <div className="flex items-center gap-1.5">
                          <Target className="w-3 h-3 text-blue-400" />
                          <span>Campaigns</span>
                        </div>
                        <ChevronRight className="w-3 h-3 text-slate-500" />
                      </div>

                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between hover:border-cyan-500/40 transition-colors">
                        <div className="flex items-center gap-1.5">
                          <BarChart3 className="w-3 h-3 text-sky-400" />
                          <span>Analytics</span>
                        </div>
                        <ChevronRight className="w-3 h-3 text-slate-500" />
                      </div>

                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between hover:border-cyan-500/40 transition-colors">
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3 h-3 text-emerald-400" />
                          <span>Automations</span>
                        </div>
                        <ChevronRight className="w-3 h-3 text-slate-500" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <LandingSections authUser={authUser} onOpenLogin={onOpenLogin} onEnterApp={onEnterApp} activeFeatureTab={activeFeatureTab} setActiveFeatureTab={setActiveFeatureTab} />

      {/* Interactive Feature Demo Modal */}
      {demoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
          <div className="bg-slate-950 rounded-3xl border border-cyan-500/40 p-6 sm:p-8 max-w-2xl w-full text-white shadow-[0_0_40px_rgba(6,182,212,0.3)] space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-cyan-400 animate-ping" />
                <h3 className="text-lg font-bold text-white">PlayBeat Lead Pulse Interactive Tour</h3>
              </div>
              <button onClick={() => setDemoModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-300">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider">Live Lead Engine Simulation</span>
                <p className="text-slate-300 leading-relaxed">
                  PlayBeat Lead Pulse queries OpenStreetMap, directory indexes, food delivery apps, and real estate networks to build verified corporate lead profiles with direct WhatsApp verification and AI quality
                  scoring.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30">
                  <div className="font-bold text-white">1. Discovery Campaign</div>
                  <p className="text-[11px] text-slate-400 mt-1">Specify country, city, and business niche.</p>
                </div>
                <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-500/30">
                  <div className="font-bold text-white">2. Multi-Tier Waterfall</div>
                  <p className="text-[11px] text-slate-400 mt-1">Extract WhatsApp links and numeric senders from your exports.</p>
                </div>
                <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-500/30">
                  <div className="font-bold text-white">3. WhatsApp Check</div>
                  <p className="text-[11px] text-slate-400 mt-1">Public verified WhatsApp direct click link.</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30">
                  <div className="font-bold text-white">4. Export & Conversion</div>
                  <p className="text-[11px] text-slate-400 mt-1">Clean CSV ready for CRM and cold outreach.</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
              <button onClick={() => setDemoModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white">
                Close Tour
              </button>
              <button
                onClick={() => {
                  setDemoModalOpen(false);
                  if (authUser) {
                    onEnterApp();
                  } else {
                    onOpenLogin();
                  }
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-cyan-400 text-slate-950 hover:bg-cyan-300"
              >
                {authUser ? 'Open WhatsApp Console' : 'Unlock with PIN'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

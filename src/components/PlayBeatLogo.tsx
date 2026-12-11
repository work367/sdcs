import React from 'react';

interface PlayBeatLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showSubline?: boolean;
  className?: string;
}

export const PlayBeatLogo: React.FC<PlayBeatLogoProps> = ({ size = 'md', showSubline = true, className = '' }) => {
  const isLg = size === 'lg' || size === 'xl';
  const isXl = size === 'xl';
  const isSm = size === 'sm';

  return (
    <div className={`relative inline-flex flex-col items-center select-none ${className}`}>
      {/* Glow Backdrop */}
      <div className="absolute -inset-2 bg-cyan-500/20 rounded-full blur-xl pointer-events-none" />

      {/* Outer container */}
      <div className="relative flex flex-col items-center">
        {/* Main Logo Graphic with 3D Chrome Effect and Neon Arc */}
        <div className="relative flex items-center justify-center">
          {/* Neon Arc Ring behind text */}
          <svg
            className={`absolute pointer-events-none ${isXl ? 'w-72 h-36 -top-6' : isLg ? 'w-56 h-28 -top-4' : isSm ? 'w-28 h-14 -top-2' : 'w-40 h-20 -top-3'}`}
            viewBox="0 0 200 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <ellipse cx="100" cy="52" rx="88" ry="26" stroke="url(#neonRingGradient)" strokeWidth="4" transform="rotate(-8 100 52)" className="opacity-90 filter drop-shadow-[0_0_8px_#00f0ff]" />
            <defs>
              <linearGradient id="neonRingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00d2ff" />
                <stop offset="50%" stopColor="#0066ff" />
                <stop offset="100%" stopColor="#00f2fe" />
              </linearGradient>
            </defs>
          </svg>

          {/* PLAYBEAT Chrome Typography */}
          <div
            className={`relative font-black tracking-wider uppercase font-display italic transition-transform ${isXl ? 'text-4xl sm:text-5xl' : isLg ? 'text-2xl sm:text-3xl' : isSm ? 'text-base' : 'text-xl'}`}
            style={{
              background: 'linear-gradient(180deg, #ffffff 0%, #e0f2fe 35%, #7dd3fc 55%, #0284c7 85%, #0369a1 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 0 12px rgba(14, 165, 233, 0.8)) drop-shadow(0 2px 4px rgba(0,0,0,0.8))',
              letterSpacing: '0.08em',
              textShadow: '0 0 20px rgba(56, 189, 248, 0.6)',
            }}
          >
            PLAYBEAT
          </div>
        </div>

        {/* Subline: LEAD PULSE with Heartbeat / Waveform */}
        {showSubline && (
          <div
            className={`relative flex items-center justify-center gap-1.5 font-black uppercase tracking-widest text-cyan-400 ${
              isXl ? 'text-sm sm:text-base mt-1' : isLg ? 'text-xs sm:text-sm mt-0.5' : isSm ? 'text-[9px] mt-0' : 'text-[11px] mt-0.5'
            }`}
          >
            <span
              className="tracking-[0.2em] font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-sky-200 via-cyan-300 to-blue-400"
              style={{
                filter: 'drop-shadow(0 0 6px rgba(56, 189, 248, 0.9))',
              }}
            >
              LEAD PULSE
            </span>

            {/* Neon Pulse / EKG Waveform */}
            <svg className={`inline-block ${isXl ? 'w-8 h-4' : isLg ? 'w-6 h-3' : isSm ? 'w-3.5 h-2' : 'w-5 h-2.5'}`} viewBox="0 0 40 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M1 10 H12 L15 2 L20 18 L25 4 L28 13 L31 10 H39" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="filter drop-shadow-[0_0_6px_#38bdf8]" />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};

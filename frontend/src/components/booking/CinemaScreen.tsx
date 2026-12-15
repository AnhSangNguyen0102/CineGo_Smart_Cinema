import React from 'react';

/** Curved, glowing projection screen with a soft light spill onto the seats below. */
export const CinemaScreen: React.FC = () => (
  <div className="relative w-full max-w-3xl mx-auto mt-2 mb-8 select-none" aria-hidden="true">
    {/* soft light spill onto the seats */}
    <div className="pointer-events-none absolute inset-x-[6%] top-[30%] h-40 bg-[radial-gradient(ellipse_at_top,rgba(103,232,249,0.2),transparent_70%)] blur-md" />
    <svg viewBox="0 0 600 70" className="w-full h-auto overflow-visible">
      <defs>
        <linearGradient id="screen-surface" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0faff" />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.85" />
        </linearGradient>
        <filter id="screen-glow" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      {/* glow behind the screen */}
      <path d="M10 24 Q300 -6 590 24" stroke="#67e8f9" strokeWidth="10" fill="none" filter="url(#screen-glow)" opacity="0.8" />
      {/* screen surface */}
      <path d="M10 24 Q300 -6 590 24 L586 31 Q300 2 14 31 Z" fill="url(#screen-surface)" />
    </svg>
    <p className="-mt-6 text-center text-[11px] sm:text-xs font-bold uppercase tracking-[0.35em] text-cyan-100/70">
      Màn hình chiếu
    </p>
  </div>
);

export default CinemaScreen;

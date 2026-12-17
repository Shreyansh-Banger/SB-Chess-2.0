import React, { useEffect, useState } from 'react';

interface LogoProps {
  variant?: 'main' | 'minimal' | 'app' | 'dark' | 'light' | 'loading';
  className?: string;
  size?: number;
}

export const BrandSymbol: React.FC<{ size?: number; darkBg?: boolean; className?: string }> = ({
  size = 36,
  darkBg = true,
  className = '',
}) => {
  const bg = darkBg ? '#13161c' : '#f4f1ea';
  const primary = darkBg ? '#f4f1ea' : '#13161c';
  const gold = '#d4af37';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill={bg} />
      <rect
        x="2.25"
        y="2.25"
        width="59.5"
        height="59.5"
        rx="12"
        stroke={gold}
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <path d="M32 9.5V16.5M28.2 13H35.8" stroke={gold} strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M21.5 21.5C21.5 19.2 26.2 17.5 32 17.5C37.8 17.5 42.5 19.2 42.5 21.5L39.6 31.2H24.4L21.5 21.5Z"
        fill={primary}
      />
      <path d="M23.5 34.2H40.5L43.2 43.2H20.8L23.5 34.2Z" fill={gold} />
      <rect x="17" y="46.2" width="30" height="5.5" rx="2" fill={primary} />
      <text
        x="32"
        y="27.6"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontWeight="700"
        fontSize="8.2"
        fill={bg}
        letterSpacing="0.9"
      >
        SB
      </text>
    </svg>
  );
};

export const BrandLogo: React.FC<LogoProps> = ({ variant = 'main', className = '', size = 34 }) => {
  if (variant === 'minimal' || variant === 'app') {
    return <BrandSymbol size={size} darkBg={true} className={className} />;
  }

  const isLight = variant === 'light';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <BrandSymbol size={size} darkBg={!isLight} />
      <div className="flex items-baseline gap-1 whitespace-nowrap">
        <span
          className={`text-xs font-semibold tracking-wider uppercase ${
            isLight ? 'text-amber-700' : 'text-[#d4af37]'
          }`}
        >
          SB
        </span>
        <span
          className={`font-display text-lg font-semibold tracking-tight ${
            isLight ? 'text-slate-900' : 'text-[#f4f1ea]'
          }`}
        >
          Chess
        </span>
      </div>
    </div>
  );
};

export const SplashScreen: React.FC<{
  reducedMotion: boolean;
  onComplete: () => void;
}> = ({ reducedMotion, onComplete }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeDelay = reducedMotion ? 350 : 1250;
    const doneDelay = reducedMotion ? 450 : 1650;
    const t1 = window.setTimeout(() => setFading(true), fadeDelay);
    const t2 = window.setTimeout(() => onComplete(), doneDelay);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [reducedMotion, onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c0e12] text-[#f4f1ea] transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle geometric board motif */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(45deg, #d4af37 25%, transparent 25%), linear-gradient(-45deg, #d4af37 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d4af37 75%), linear-gradient(-45deg, transparent 75%, #d4af37 75%)',
          backgroundSize: '48px 48px',
          backgroundPosition: '0 0, 0 24px, 24px -24px, -24px 0',
        }}
      />

      <div className="relative flex flex-col items-center text-center px-6 animate-sb-rise">
        <div className="relative mb-5">
          <div className="absolute -inset-4 rounded-3xl bg-[#d4af37]/10 blur-xl" />
          <BrandSymbol size={88} darkBg={true} className="relative shadow-2xl" />
        </div>

        <div className="flex items-baseline gap-2 mb-2">
          <span className="text-sm font-semibold tracking-widest uppercase text-[#d4af37]">SB</span>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#f4f1ea]">Chess</h1>
        </div>

        <p className="text-sm tracking-[0.22em] uppercase text-[#a3a8b3]">Think. Play. Master.</p>

        <button
          type="button"
          onClick={onComplete}
          className="mt-8 text-xs text-slate-400 hover:text-[#d4af37] transition-colors cursor-pointer"
        >
          Skip intro
        </button>
      </div>
    </div>
  );
};

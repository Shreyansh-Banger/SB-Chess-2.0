import React from 'react';
import { cpToWinPercent } from '../chess/gameReview';

interface EvalBarProps {
  scoreCp: number;
  scoreMate: number | null;
  orientation: 'w' | 'b';
}

export function formatEvalLabel(scoreCp: number, scoreMate: number | null): string {
  if (scoreMate !== null && scoreMate !== undefined) {
    if (scoreMate === 0) return 'Mate';
    return `${scoreMate > 0 ? 'M' : '-M'}${Math.abs(scoreMate)}`;
  }
  const pawns = scoreCp / 100;
  if (Math.abs(pawns) < 0.05) return '0.00';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export const EvalBar: React.FC<EvalBarProps> = ({ scoreCp, scoreMate, orientation }) => {
  let whitePct = 50;
  if (scoreMate !== null && scoreMate !== undefined) {
    whitePct = scoreMate > 0 ? 100 : 0;
  } else {
    whitePct = Math.max(4, Math.min(96, cpToWinPercent(scoreCp)));
  }

  const label = formatEvalLabel(scoreCp, scoreMate);
  const whiteAdvantage = scoreMate !== null ? scoreMate > 0 : scoreCp >= 0;

  return (
    <div
      className="relative w-7 sm:w-8 h-full min-h-[260px] rounded-lg overflow-hidden border border-slate-300/20 dark:border-white/15 bg-[#1b1f26] flex flex-col justify-between select-none shrink-0"
      aria-label={`Engine evaluation ${label}`}
    >
      {/* Black half / White half depending on orientation */}
      {orientation === 'w' ? (
        <>
          <div
            className="w-full bg-[#1b1f26] transition-[height] duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
          <div
            className="w-full bg-[#f4f1ea] transition-[height] duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#f4f1ea] transition-[height] duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
          <div
            className="w-full bg-[#1b1f26] transition-[height] duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
        </>
      )}

      {/* Center neutral tick */}
      <div className="absolute left-0 right-0 top-1/2 h-px bg-amber-500/50 pointer-events-none" />

      {/* Numerical readout */}
      <span
        className={`absolute left-1/2 -translate-x-1/2 text-[10px] font-mono-tabular font-bold px-0.5 pointer-events-none ${
          whiteAdvantage
            ? orientation === 'w'
              ? 'bottom-1.5 text-slate-900'
              : 'top-1.5 text-slate-900'
            : orientation === 'w'
              ? 'top-1.5 text-slate-100'
              : 'bottom-1.5 text-slate-100'
        }`}
      >
        {label}
      </span>
    </div>
  );
};

import React from 'react';
import type { MoveRecord } from '../chess/types';

interface EvalGraphProps {
  moves: MoveRecord[];
  activePly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({ moves, activePly, onSelectPly }) => {
  const evalMoves = moves.filter((m) => typeof m.evalCp === 'number');
  if (evalMoves.length === 0) {
    return (
      <div className="h-24 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Run Game Review or Engine Analysis to populate the evaluation graph.
      </div>
    );
  }

  const width = 320;
  const height = 84;
  const midY = height / 2;

  const clampCp = (cp: number) => Math.max(-800, Math.min(800, cp));
  const points = moves.map((m, i) => {
    const x = moves.length === 1 ? width / 2 : (i / (moves.length - 1)) * width;
    const cp = clampCp(m.evalCp ?? 0);
    const y = midY - (cp / 800) * (midY - 6);
    return { x, y, ply: m.ply, cp: m.evalCp ?? 0, san: m.san };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${midY} L ${points[0].x.toFixed(1)} ${midY} Z`;
  const activePoint = points.find((p) => p.ply === activePly);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-[#13161d] p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-20 overflow-visible">
        <line x1={0} y1={midY} x2={width} y2={midY} stroke="rgba(148,163,184,0.3)" strokeDasharray="3 3" />
        <path d={areaPath} fill="rgba(212, 175, 55, 0.18)" />
        <path d={linePath} fill="none" stroke="#d4af37" strokeWidth="1.75" />
        {points.map((p, idx) => (
          <circle
            key={`pt-${p.ply}-${idx}`}
            cx={p.x}
            cy={p.y}
            r={p.ply === activePly ? 4.2 : 2.5}
            fill={p.ply === activePly ? '#f59e0b' : 'transparent'}
            className="cursor-pointer hover:fill-amber-300"
            onClick={() => onSelectPly(p.ply)}
          >
            <title>{`${p.ply}. ${p.san} (${(p.cp / 100).toFixed(2)})`}</title>
          </circle>
        ))}
        {activePoint && (
          <line
            x1={activePoint.x}
            y1={0}
            x2={activePoint.x}
            y2={height}
            stroke="rgba(245, 158, 11, 0.5)"
            strokeWidth="1"
          />
        )}
      </svg>
    </div>
  );
};

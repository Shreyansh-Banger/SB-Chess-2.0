import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Compass,
  Microscope,
  Play,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Chess } from 'chess.js';
import type { AppSettings, MoveRecord, OpeningEntry } from '../chess/types';
import {
  detectOpeningFromMoves,
  getContinuationsForFen,
  OPENING_DATABASE,
} from '../chess/openings';
import { getInitialFen, tryPlayMove } from '../chess/variantEngine';
import { ChessBoard2D } from '../components/ChessBoard2D';
import { loadRepertoire, saveRepertoire, type RepertoireLine } from '../lib/storage';
import { BOT_PROFILES } from '../chess/botProfiles';
import { TIME_CONTROL_PRESETS } from '../chess/timeControls';
import type { WorkspaceConfig } from '../components/GameWorkspace';

interface OpeningExplorerViewProps {
  initialOpening?: OpeningEntry | null;
  settings: AppSettings;
  onLaunchWorkspace: (config: WorkspaceConfig) => void;
}

export const OpeningExplorerView: React.FC<OpeningExplorerViewProps> = ({
  initialOpening,
  settings,
  onLaunchWorkspace,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [repertoire, setRepertoire] = useState<RepertoireLine[]>(() => loadRepertoire());

  const loadOpeningLine = (entry: OpeningEntry) => {
    let cursor = getInitialFen('standard');
    const built: MoveRecord[] = [];
    for (let i = 0; i < entry.moves.length; i++) {
      const c = new Chess(cursor);
      let mvObj;
      try {
        mvObj = c.move(entry.moves[i]);
      } catch {
        break;
      }
      const res = tryPlayMove(cursor, 'standard', {
        from: mvObj.from,
        to: mvObj.to,
        promotion: mvObj.promotion,
      });
      if (!res) break;
      built.push({
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        color: i % 2 === 0 ? 'w' : 'b',
        san: res.san,
        uci: res.uci,
        from: res.from,
        to: res.to,
        fenBefore: cursor,
        fenAfter: res.fenAfter,
      });
      cursor = res.fenAfter;
    }
    setMoves(built);
    setOrientation(entry.recommendedFor === 'Black' ? 'b' : 'w');
  };

  useEffect(() => {
    if (initialOpening) {
      loadOpeningLine(initialOpening);
    }
  }, [initialOpening]);

  const currentFen = moves.length > 0 ? moves[moves.length - 1].fenAfter : getInitialFen('standard');
  const currentOpening = useMemo(
    () => detectOpeningFromMoves(moves.map((m) => m.san)),
    [moves],
  );
  const continuations = useMemo(() => getContinuationsForFen(currentFen), [currentFen]);

  const filteredOpenings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return OPENING_DATABASE;
    return OPENING_DATABASE.filter(
      (o) =>
        o.eco.toLowerCase().includes(q) ||
        o.name.toLowerCase().includes(q) ||
        (o.variation || '').toLowerCase().includes(q) ||
        o.moves.join(' ').toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const handlePlayContinuation = (san: string) => {
    const c = new Chess(currentFen);
    let mvObj;
    try {
      mvObj = c.move(san);
    } catch {
      return;
    }
    const played = tryPlayMove(currentFen, 'standard', {
      from: mvObj.from,
      to: mvObj.to,
      promotion: mvObj.promotion,
    });
    if (!played) return;
    setMoves((prev) => [
      ...prev,
      {
        ply: prev.length + 1,
        moveNumber: Math.floor(prev.length / 2) + 1,
        color: prev.length % 2 === 0 ? 'w' : 'b',
        san: played.san,
        uci: played.uci,
        from: played.from,
        to: played.to,
        fenBefore: currentFen,
        fenAfter: played.fenAfter,
      },
    ]);
  };

  const handleBoardMove = (mv: { from?: string; to: string; promotion?: string }) => {
    const played = tryPlayMove(currentFen, 'standard', mv);
    if (!played) return;
    setMoves((prev) => [
      ...prev,
      {
        ply: prev.length + 1,
        moveNumber: Math.floor(prev.length / 2) + 1,
        color: prev.length % 2 === 0 ? 'w' : 'b',
        san: played.san,
        uci: played.uci,
        from: played.from,
        to: played.to,
        fenBefore: currentFen,
        fenAfter: played.fenAfter,
      },
    ]);
  };

  const handleSaveToRepertoire = () => {
    if (moves.length === 0) return;
    const item: RepertoireLine = {
      id: `rep_${Date.now()}`,
      color: orientation,
      eco: currentOpening?.eco || 'A00',
      name: currentOpening
        ? currentOpening.variation
          ? `${currentOpening.name}: ${currentOpening.variation}`
          : currentOpening.name
        : `Custom Line (${moves.slice(0, 4).map((m) => m.san).join(' ')})`,
      moves: moves.map((m) => m.san),
      fen: currentFen,
      notes: currentOpening?.description || '',
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...repertoire];
    setRepertoire(next);
    saveRepertoire(next);
  };

  const handleRemoveRepertoire = (id: string) => {
    const next = repertoire.filter((r) => r.id !== id);
    setRepertoire(next);
    saveRepertoire(next);
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
            SB Chess Opening Explorer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Navigate master ECO theory trees, win/draw percentages, and build your personal repertoire.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onLaunchWorkspace({
                mode: 'analysis',
                variant: 'standard',
                initialMoves: moves,
                whiteName: 'White',
                blackName: 'Black',
                whiteTimeControl: TIME_CONTROL_PRESETS[0],
                blackTimeControl: TIME_CONTROL_PRESETS[0],
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white/10 text-white text-xs font-medium cursor-pointer"
          >
            <Microscope className="w-3.5 h-3.5 text-sky-400" />
            Analyze Line
          </button>
          <button
            type="button"
            onClick={() =>
              onLaunchWorkspace({
                mode: 'computer',
                variant: 'standard',
                initialMoves: moves,
                whiteName: orientation === 'w' ? 'You' : 'Master Bot (1800)',
                blackName: orientation === 'b' ? 'You' : 'Master Bot (1800)',
                humanColor: orientation,
                bot: BOT_PROFILES[15],
                whiteTimeControl: TIME_CONTROL_PRESETS[8],
                blackTimeControl: TIME_CONTROL_PRESETS[8],
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Practice Position vs Stockfish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Board */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#d4af37]">
                {currentOpening
                  ? `${currentOpening.eco} · ${currentOpening.variation ? `${currentOpening.name}: ${currentOpening.variation}` : currentOpening.name}`
                  : 'Starting Position'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="text-slate-500 hover:text-amber-500 cursor-pointer"
                >
                  Flip
                </button>
                <button
                  type="button"
                  onClick={() => setMoves((m) => m.slice(0, -1))}
                  disabled={moves.length === 0}
                  className="text-slate-500 hover:text-amber-500 disabled:opacity-40 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setMoves([])}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-amber-500 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
            </div>

            <ChessBoard2D
              fen={currentFen}
              variant="standard"
              orientation={orientation}
              interactive={true}
              lastMove={
                moves.length > 0
                  ? { from: moves[moves.length - 1].from, to: moves[moves.length - 1].to }
                  : null
              }
              settings={settings}
              onMove={handleBoardMove}
            />

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <p className="font-mono-tabular text-slate-600 dark:text-slate-300 truncate">
                {moves.length > 0
                  ? moves.map((m, i) => (i % 2 === 0 ? `${m.moveNumber}.${m.san}` : m.san)).join(' ')
                  : 'Play a move on the board or select a continuation.'}
              </p>
              <button
                type="button"
                disabled={moves.length === 0}
                onClick={handleSaveToRepertoire}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 disabled:opacity-40 shrink-0 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" /> Save Line
              </button>
            </div>
          </div>

          {currentOpening && (
            <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 text-xs">
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{currentOpening.description}</p>
              <p className="text-slate-500 mt-1 font-mono-tabular">
                Avg Master Rating: {currentOpening.avgRating} · {currentOpening.games.toLocaleString()} games
              </p>
            </div>
          )}
        </div>

        {/* Middle: Continuations Tree */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#d4af37]" />
            Opening Tree Continuations
          </h2>

          <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10">
            {continuations.map((c) => (
              <button
                key={c.san}
                type="button"
                onClick={() => handlePlayContinuation(c.san)}
                className="py-2.5 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] px-2 -mx-2 rounded-lg cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-mono-tabular font-bold text-slate-900 dark:text-[#f4f1ea]">
                    {c.san}{' '}
                    {c.openingName && (
                      <span className="font-sans font-normal text-slate-500 ml-1">{c.openingName}</span>
                    )}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {c.games.toLocaleString()} games
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full overflow-hidden flex text-[9px] font-mono-tabular">
                  <div
                    style={{ width: `${c.whiteWinPct}%` }}
                    className="bg-[#f4f1ea] border-r border-slate-300"
                    title={`White ${c.whiteWinPct}%`}
                  />
                  <div
                    style={{ width: `${c.drawPct}%` }}
                    className="bg-slate-500"
                    title={`Draw ${c.drawPct}%`}
                  />
                  <div
                    style={{ width: `${c.blackWinPct}%` }}
                    className="bg-[#181b22]"
                    title={`Black ${c.blackWinPct}%`}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono-tabular text-slate-500 mt-0.5">
                  <span>W {c.whiteWinPct}%</span>
                  <span>D {c.drawPct}%</span>
                  <span>B {c.blackWinPct}%</span>
                </div>
              </button>
            ))}
          </div>

          {/* Personal Repertoire */}
          <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              My Saved Repertoire ({repertoire.length})
            </h3>
            {repertoire.length === 0 ? (
              <p className="text-xs text-slate-500">Play moves and click Save Line to build your repertoire.</p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto">
                {repertoire.map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        loadOpeningLine({
                          eco: rep.eco,
                          name: rep.name,
                          moves: rep.moves,
                          fen: rep.fen,
                          games: 0,
                          whiteWinPct: 38,
                          drawPct: 32,
                          blackWinPct: 30,
                          avgRating: 2200,
                          description: rep.notes,
                          recommendedFor: rep.color === 'w' ? 'White' : 'Black',
                        })
                      }
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="font-medium text-slate-900 dark:text-[#f4f1ea] truncate">
                        {rep.color === 'w' ? 'White' : 'Black'} · {rep.name}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500 truncate">{rep.moves.join(' ')}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveRepertoire(rep.id)}
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      aria-label="Remove repertoire line"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: ECO Encyclopedia Search */}
        <div className="lg:col-span-3 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
            ECO Directory
          </h2>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ECO, Sicilian, Ruy…"
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
            />
          </div>
          <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10 max-h-[520px] overflow-y-auto">
            {filteredOpenings.map((op) => (
              <button
                key={`${op.eco}-${op.name}-${op.variation || ''}`}
                type="button"
                onClick={() => loadOpeningLine(op)}
                className="py-2.5 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] px-1.5 rounded cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-900 dark:text-[#f4f1ea] truncate">
                    <span className="font-mono-tabular text-[#d4af37] mr-1.5">{op.eco}</span>
                    {op.variation ? `${op.name}: ${op.variation}` : op.name}
                  </span>
                </div>
                <p className="text-[11px] font-mono-tabular text-slate-500 truncate">{op.moves.join(' ')}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

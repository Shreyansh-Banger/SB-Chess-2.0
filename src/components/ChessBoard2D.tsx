import React, { useMemo, useState, useRef } from 'react';
import type { AppSettings, BoardThemeId, ChessVariant } from '../chess/types';
import {
  getCrazyhouseDropSquares,
  getKingSquare,
  getLegalMovesMap,
  isPromotionMove,
  parseBoardPieces,
} from '../chess/variantEngine';
import { ChessPiece2D } from './ChessPiece2D';

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
}

interface ChessBoard2DProps {
  fen: string;
  variant?: ChessVariant;
  orientation: 'w' | 'b';
  interactive?: boolean;
  allowedColors?: ('w' | 'b')[];
  lastMove?: { from: string; to: string } | null;
  inCheckColor?: 'w' | 'b' | null;
  engineArrows?: BoardArrow[];
  settings: AppSettings;
  pockets?: {
    white: Record<'p' | 'n' | 'b' | 'r' | 'q', number>;
    black: Record<'p' | 'n' | 'b' | 'r' | 'q', number>;
  };
  onMove: (move: { from?: string; to: string; promotion?: string; dropRole?: 'p' | 'n' | 'b' | 'r' | 'q' }) => void;
  rotateBoardAnimation?: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const BOARD_PALETTES: Record<BoardThemeId, { light: string; dark: string; label: string }> = {
  wood: { light: '#e8d0aa', dark: '#9e6b43', label: 'Natural Wood' },
  green: { light: '#eeeed2', dark: '#769656', label: 'Tournament Green' },
  marble: { light: '#eaecef', dark: '#5e6b78', label: 'Carrara Marble' },
  minimal: { light: '#f4f4f5', dark: '#a1a1aa', label: 'Minimalist Slate' },
  obsidian: { light: '#474d59', dark: '#21252d', label: 'Obsidian Gold' },
  custom: { light: '#e8d0aa', dark: '#769656', label: 'Custom' },
};

function squareToCoords(sq: string, orientation: 'w' | 'b'): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

export const ChessBoard2D: React.FC<ChessBoard2DProps> = ({
  fen,
  variant = 'standard',
  orientation,
  interactive = true,
  allowedColors = ['w', 'b'],
  lastMove,
  inCheckColor,
  engineArrows = [],
  settings,
  pockets,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [selectedDropRole, setSelectedDropRole] = useState<'p' | 'n' | 'b' | 'r' | 'q' | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);
  const [userHighlights, setUserHighlights] = useState<Set<string>>(new Set());
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [rightDragStart, setRightDragStart] = useState<string | null>(null);
  const [focusedSquare, setFocusedSquare] = useState<string>('e4');
  const boardRef = useRef<HTMLDivElement>(null);

  const turn: 'w' | 'b' = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const pieces = useMemo(() => parseBoardPieces(fen, variant), [fen, variant]);
  const pieceMap = useMemo(() => {
    const m = new Map<string, (typeof pieces)[number]>();
    for (const p of pieces) m.set(p.square, p);
    return m;
  }, [pieces]);

  const legalMap = useMemo(() => (interactive ? getLegalMovesMap(fen, variant) : new Map()), [fen, variant, interactive]);

  const legalTargets = useMemo(() => {
    if (selectedDropRole && variant === 'crazyhouse') {
      return new Set(getCrazyhouseDropSquares(fen, selectedDropRole));
    }
    if (!selectedSquare) return new Set<string>();
    return new Set(legalMap.get(selectedSquare) || []);
  }, [selectedSquare, selectedDropRole, legalMap, fen, variant]);

  const checkSquare = useMemo(() => {
    if (!inCheckColor) return null;
    return getKingSquare(fen, inCheckColor, variant);
  }, [fen, inCheckColor, variant]);

  const palette = useMemo(() => {
    if (settings.highContrast) {
      return { light: '#ffffff', dark: '#1e293b' };
    }
    if (settings.boardTheme === 'custom') {
      return { light: settings.customLightSquare, dark: settings.customDarkSquare };
    }
    return BOARD_PALETTES[settings.boardTheme];
  }, [settings]);

  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();

  const animDuration =
    settings.reducedMotion
      ? '0ms'
      : settings.animationSpeed === 'fast'
        ? '110ms'
        : settings.animationSpeed === 'slow'
          ? '280ms'
          : '180ms';

  const commitMove = (from: string, to: string) => {
    if (isPromotionMove(fen, from, to, variant)) {
      const piece = pieceMap.get(from);
      setPendingPromotion({ from, to, color: piece?.color || turn });
      return;
    }
    onMove({ from, to });
    setSelectedSquare(null);
    setSelectedDropRole(null);
    setUserArrows([]);
    setUserHighlights(new Set());
  };

  const handleSquareClick = (sq: string) => {
    if (!interactive) return;
    setFocusedSquare(sq);

    if (selectedDropRole && variant === 'crazyhouse') {
      if (legalTargets.has(sq)) {
        onMove({ to: sq, dropRole: selectedDropRole });
        setSelectedDropRole(null);
        return;
      }
      setSelectedDropRole(null);
    }

    if (selectedSquare && legalTargets.has(sq)) {
      commitMove(selectedSquare, sq);
      return;
    }

    const clickedPiece = pieceMap.get(sq);
    if (clickedPiece && clickedPiece.color === turn && allowedColors.includes(clickedPiece.color)) {
      setSelectedSquare((prev) => (prev === sq ? null : sq));
      setUserHighlights(new Set());
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDropOnSquare = (e: React.DragEvent, targetSq: string) => {
    e.preventDefault();
    if (!interactive) return;
    const dropRole = e.dataTransfer.getData('text/drop-role') as 'p' | 'n' | 'b' | 'r' | 'q' | '';
    if (dropRole && variant === 'crazyhouse') {
      const allowed = new Set(getCrazyhouseDropSquares(fen, dropRole));
      if (allowed.has(targetSq)) {
        onMove({ to: targetSq, dropRole });
        setSelectedDropRole(null);
      }
      return;
    }
    const fromSq = e.dataTransfer.getData('text/plain');
    if (fromSq && fromSq !== targetSq) {
      const targets = legalMap.get(fromSq) || [];
      if (targets.includes(targetSq)) {
        commitMove(fromSq, targetSq);
      }
    }
    setSelectedSquare(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!settings.keyboardNav || !interactive) return;
    const fIdx = FILES.indexOf(focusedSquare[0]);
    const rIdx = RANKS.indexOf(focusedSquare[1]);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextF = orientation === 'w' ? Math.min(7, fIdx + 1) : Math.max(0, fIdx - 1);
      setFocusedSquare(`${FILES[nextF]}${RANKS[rIdx]}`);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextF = orientation === 'w' ? Math.max(0, fIdx - 1) : Math.min(7, fIdx + 1);
      setFocusedSquare(`${FILES[nextF]}${RANKS[rIdx]}`);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextR = orientation === 'w' ? Math.max(0, rIdx - 1) : Math.min(7, rIdx + 1);
      setFocusedSquare(`${FILES[fIdx]}${RANKS[nextR]}`);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextR = orientation === 'w' ? Math.min(7, rIdx + 1) : Math.max(0, rIdx - 1);
      setFocusedSquare(`${FILES[fIdx]}${RANKS[nextR]}`);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleSquareClick(focusedSquare);
    } else if (e.key === 'Escape') {
      setSelectedSquare(null);
      setSelectedDropRole(null);
    }
  };

  const renderPocketBar = (color: 'w' | 'b') => {
    if (variant !== 'crazyhouse' || !pockets) return null;
    const sidePocket = color === 'w' ? pockets.white : pockets.black;
    const roles: ('q' | 'r' | 'b' | 'n' | 'p')[] = ['q', 'r', 'b', 'n', 'p'];
    const canDrop = interactive && turn === color && allowedColors.includes(color);
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900/70 border border-white/10 min-h-[36px]">
        <span className="text-[11px] font-medium text-slate-400 mr-1">{color === 'w' ? 'White Pocket' : 'Black Pocket'}:</span>
        {roles.map((r) => {
          const count = sidePocket[r];
          if (count <= 0) return null;
          const active = selectedDropRole === r && canDrop;
          return (
            <button
              key={r}
              type="button"
              disabled={!canDrop}
              draggable={canDrop}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/drop-role', r);
                setSelectedDropRole(r);
              }}
              onClick={() => canDrop && setSelectedDropRole((prev) => (prev === r ? null : r))}
              className={`relative flex items-center justify-center w-8 h-8 rounded transition-colors ${
                active ? 'bg-amber-500/40 ring-1 ring-amber-400' : 'hover:bg-white/10'
              } ${!canDrop ? 'opacity-60 cursor-default' : 'cursor-pointer'}`}
            >
              <ChessPiece2D color={color} role={r} styleId={settings.pieceStyle} sizePercent={85} />
              <span className="absolute -bottom-0.5 -right-0.5 text-[10px] font-mono-tabular font-bold bg-slate-950 text-amber-300 px-1 rounded">
                {count}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const allArrows = [...engineArrows, ...userArrows];

  return (
    <div className="flex flex-col gap-2 w-full select-none">
      {variant === 'crazyhouse' && renderPocketBar(orientation === 'w' ? 'b' : 'w')}

      <div
        ref={boardRef}
        tabIndex={settings.keyboardNav ? 0 : -1}
        onKeyDown={handleKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-square w-full rounded-lg overflow-hidden shadow-2xl border border-black/30 dark:border-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        {/* 8x8 Square Grid */}
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {displayRanks.map((rank, rIdx) =>
            displayFiles.map((file, fIdx) => {
              const sq = `${file}${rank}`;
              const fileIdx = FILES.indexOf(file);
              const rankIdx = RANKS.indexOf(rank);
              const isLight = (fileIdx + rankIdx) % 2 === 0;
              const isSelected = selectedSquare === sq;
              const isLastFrom = settings.showMoveTrails && lastMove?.from === sq;
              const isLastTo = settings.showMoveTrails && lastMove?.to === sq;
              const isCheck = checkSquare === sq;
              const isLegal = legalTargets.has(sq);
              const isUserHighlighted = userHighlights.has(sq);
              const hasPiece = pieceMap.has(sq);
              const isFocused = settings.keyboardNav && focusedSquare === sq;

              return (
                <div
                  key={sq}
                  role="button"
                  aria-label={`Square ${sq}`}
                  onClick={() => handleSquareClick(sq)}
                  onMouseDown={(e) => {
                    if (e.button === 2) {
                      setRightDragStart(sq);
                    }
                  }}
                  onMouseUp={(e) => {
                    if (e.button === 2 && rightDragStart) {
                      if (rightDragStart === sq) {
                        setUserHighlights((prev) => {
                          const next = new Set(prev);
                          if (next.has(sq)) next.delete(sq);
                          else next.add(sq);
                          return next;
                        });
                      } else {
                        setUserArrows((prev) => {
                          const exists = prev.some((a) => a.from === rightDragStart && a.to === sq);
                          if (exists) {
                            return prev.filter((a) => !(a.from === rightDragStart && a.to === sq));
                          }
                          return [...prev, { from: rightDragStart, to: sq, color: 'rgba(212, 175, 55, 0.85)' }];
                        });
                      }
                      setRightDragStart(null);
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropOnSquare(e, sq)}
                  style={{ backgroundColor: isLight ? palette.light : palette.dark }}
                  className="relative flex items-center justify-center cursor-pointer"
                >
                  {/* Last Move Trail Highlight */}
                  {(isLastFrom || isLastTo) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: settings.colorblindIndicators
                          ? 'rgba(56, 189, 248, 0.42)'
                          : 'rgba(212, 175, 55, 0.36)',
                      }}
                    />
                  )}

                  {/* Selected Highlight */}
                  {isSelected && (
                    <div className="absolute inset-0 bg-amber-400/45 ring-2 ring-inset ring-amber-300 pointer-events-none" />
                  )}

                  {/* Right-click Highlight */}
                  {isUserHighlighted && (
                    <div className="absolute inset-0 bg-rose-500/45 pointer-events-none" />
                  )}

                  {/* King in Check Glow */}
                  {isCheck && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(220,38,38,0.92) 0%, rgba(220,38,38,0.5) 55%, rgba(220,38,38,0) 78%)',
                      }}
                    />
                  )}

                  {/* Keyboard Focus Ring */}
                  {isFocused && (
                    <div className="absolute inset-0.5 border-2 border-dashed border-sky-400 pointer-events-none z-20" />
                  )}

                  {/* Coordinates */}
                  {settings.showCoordinates && fIdx === 0 && (
                    <span
                      className="absolute top-0.5 left-1 text-[10px] font-mono-tabular font-semibold leading-none pointer-events-none"
                      style={{ color: isLight ? palette.dark : palette.light }}
                    >
                      {rank}
                    </span>
                  )}
                  {settings.showCoordinates && rIdx === 7 && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[10px] font-mono-tabular font-semibold leading-none pointer-events-none"
                      style={{ color: isLight ? palette.dark : palette.light }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Legal Move Indicator */}
                  {settings.showLegalMoves && isLegal && !hasPiece && (
                    settings.colorblindIndicators ? (
                      <div className="w-3.5 h-3.5 rotate-45 bg-sky-600/80 border border-white pointer-events-none z-10" />
                    ) : (
                      <div className="w-[26%] h-[26%] rounded-full bg-black/25 pointer-events-none z-10" />
                    )
                  )}
                  {settings.showLegalMoves && isLegal && hasPiece && (
                    <div
                      className={`absolute inset-1 rounded-full pointer-events-none z-10 ${
                        settings.colorblindIndicators
                          ? 'border-[4px] border-sky-400'
                          : 'border-[4px] border-black/30'
                      }`}
                    />
                  )}
                </div>
              );
            }),
          )}
        </div>

        {/* Smooth Sliding Pieces Layer */}
        <div className="absolute inset-0 pointer-events-none">
          {pieces.map((p) => {
            const fileIdx = FILES.indexOf(p.square[0]);
            const rankIdx = RANKS.indexOf(p.square[1]);
            const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
            const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
            const canDrag = interactive && p.color === turn && allowedColors.includes(p.color);

            return (
              <div
                key={`${p.color}${p.role}-${p.square}`}
                draggable={canDrag}
                onDragStart={(e) => {
                  if (!canDrag) return;
                  e.dataTransfer.setData('text/plain', p.square);
                  setSelectedSquare(p.square);
                }}
                style={{
                  width: '12.5%',
                  height: '12.5%',
                  transform: `translate3d(${col * 100}%, ${row * 100}%, 0)`,
                  transition: `transform ${animDuration} cubic-bezier(0.16, 1, 0.3, 1)`,
                }}
                className="absolute top-0 left-0 flex items-center justify-center pointer-events-none"
              >
                <div
                  className={`w-full h-full flex items-center justify-center ${
                    canDrag ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSquareClick(p.square);
                  }}
                >
                  <ChessPiece2D
                    color={p.color}
                    role={p.role}
                    styleId={settings.pieceStyle}
                    sizePercent={Math.round(84 * settings.pieceScale)}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* SVG Arrows Overlay (Engine Best Move + User Annotations) */}
        {allArrows.length > 0 && (
          <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none z-20">
            <defs>
              <marker id="sb-arrow-gold" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="rgba(212, 175, 55, 0.9)" />
              </marker>
              <marker id="sb-arrow-emerald" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="rgba(16, 185, 129, 0.9)" />
              </marker>
              <marker id="sb-arrow-sky" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <path d="M0,0 L4,2 L0,4 Z" fill="rgba(56, 189, 248, 0.85)" />
              </marker>
            </defs>
            {allArrows.map((arrow, idx) => {
              if (!arrow.from || !arrow.to || arrow.from === '@' || arrow.from.length < 2 || arrow.to.length < 2) {
                return null;
              }
              const a = squareToCoords(arrow.from, orientation);
              const b = squareToCoords(arrow.to, orientation);
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const len = Math.hypot(dx, dy) || 1;
              const endX = b.x - (dx / len) * 2.2;
              const endY = b.y - (dy / len) * 2.2;
              const marker =
                arrow.color?.includes('16, 185, 129')
                  ? 'url(#sb-arrow-emerald)'
                  : arrow.color?.includes('56, 189, 248')
                    ? 'url(#sb-arrow-sky)'
                    : 'url(#sb-arrow-gold)';
              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={a.x}
                  y1={a.y}
                  x2={endX}
                  y2={endY}
                  stroke={arrow.color || 'rgba(16, 185, 129, 0.85)'}
                  strokeWidth="1.65"
                  strokeLinecap="round"
                  markerEnd={marker}
                />
              );
            })}
          </svg>
        )}

        {/* Pawn Promotion Picker */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-30 bg-black/55 flex items-center justify-center">
            <div className="bg-[#15181e] border border-[#d4af37]/40 rounded-xl p-3 flex items-center gap-2 shadow-2xl">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    onMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: promo });
                    setPendingPromotion(null);
                    setSelectedSquare(null);
                  }}
                  className="w-14 h-14 rounded-lg bg-slate-800/80 hover:bg-[#d4af37]/25 border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label={`Promote to ${promo}`}
                >
                  <ChessPiece2D color={pendingPromotion.color} role={promo} styleId={settings.pieceStyle} sizePercent={82} />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="px-2.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {variant === 'crazyhouse' && renderPocketBar(orientation)}
    </div>
  );
};

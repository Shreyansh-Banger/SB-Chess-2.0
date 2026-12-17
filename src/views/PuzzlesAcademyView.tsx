import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  GraduationCap,
  HelpCircle,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  XCircle,
} from 'lucide-react';
import type { AppSettings, PuzzleItem, PuzzleTheme } from '../chess/types';
import { PUZZLE_BANK } from '../chess/puzzles';
import { tryPlayMove } from '../chess/variantEngine';
import { soundFX } from '../chess/soundEffects';
import { ChessBoard2D, type BoardArrow } from '../components/ChessBoard2D';
import { loadPuzzleProgress, savePuzzleProgress, type PuzzleProgress } from '../lib/storage';
import type { WorkspaceConfig } from '../components/GameWorkspace';
import { BOT_PROFILES } from '../chess/botProfiles';
import { TIME_CONTROL_PRESETS } from '../chess/timeControls';

interface PuzzlesAcademyViewProps {
  initialTab?: 'solve' | 'learn' | 'practice';
  initialPuzzle?: PuzzleItem | null;
  settings: AppSettings;
  onPuzzleSolvedCountChange?: (solvedCount: number, streak: number, newPuzzleRating: number) => void;
  onStartPracticeWorkspace: (config: WorkspaceConfig) => void;
}

const ALL_THEMES: ('All' | PuzzleTheme)[] = [
  'All',
  'Daily',
  'Mate in 1',
  'Mate in 2',
  'Mate in 3',
  'Fork',
  'Pin',
  'Skewer',
  'Discovered Attack',
  'Double Attack',
  'Deflection',
  'Decoy',
  'Defensive',
  'Endgame',
  'Opening Trap',
];

const LESSONS = [
  {
    id: 'les-center',
    title: '1. Controlling the Center & Rapid Development',
    level: 'Beginner',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    summary:
      'Occupy d4/e4 with pawns, develop knights before bishops toward central squares (Nf3, Nc3), and castle early to tuck the king away.',
    drills: 'Try castling kingside (O-O) or building d3/c3 to establish a durable pawn center.',
    practiceFen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  },
  {
    id: 'les-tactics',
    title: '2. Pins, Forks & Discovered Attacks',
    level: 'Intermediate',
    fen: 'r2qk2r/ppp2ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/R1BQK2R w KQkq - 0 6',
    summary:
      'A pinned piece cannot move without exposing a higher-value piece behind it. Stack pressure onto pinned defenders or deflect their protectors.',
    drills: 'Practice converting a tactical advantage from a middlegame pin.',
    practiceFen: 'r2qk2r/ppp2ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/R1BQK2R w KQkq - 0 6',
  },
  {
    id: 'les-lucena',
    title: '3. Lucena Bridge Endgame Technique',
    level: 'Advanced',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    summary:
      'In rook endgames with a 7th-rank pawn, cut off the enemy king along the file and build a rook "bridge" on the 4th rank to shield your king from checks.',
    drills: 'Play out the winning Lucena position against Stockfish 2000.',
    practiceFen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
  },
  {
    id: 'les-opposition',
    title: '4. King & Pawn Opposition',
    level: 'Fundamentals',
    fen: '4k3/8/8/4P3/4K3/8/8/8 w - - 0 1',
    summary:
      'Direct opposition occurs when kings face each other separated by one square. The player NOT having to move holds the opposition and controls entry squares.',
    drills: 'Promote the e5 pawn cleanly against Stockfish Master.',
    practiceFen: '4k3/8/8/4P3/4K3/8/8/8 w - - 0 1',
  },
];

const PRACTICE_DRILLS = [
  {
    id: 'pr-kq',
    title: 'King & Queen Checkmate vs Lone King',
    category: 'Basic Checkmates',
    fen: '4k3/8/8/8/8/8/8/4K2Q w - - 0 1',
    botElo: 1800,
  },
  {
    id: 'pr-kr',
    title: 'King & Rook Box Technique',
    category: 'Basic Checkmates',
    fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
    botElo: 1800,
  },
  {
    id: 'pr-kbb',
    title: 'Two Bishops Mate',
    category: 'Endgame Mastery',
    fen: '4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1',
    botElo: 2100,
  },
  {
    id: 'pr-philidor',
    title: 'Philidor Rook Endgame Defense (Draw Hold)',
    category: 'Defensive Drills',
    fen: '4k3/8/4p3/4P3/8/4K3/4r3/4R3 b - - 0 1',
    botElo: 2200,
  },
  {
    id: 'pr-sicilian',
    title: 'Sicilian Najdorf Attacking Structure',
    category: 'Opening Sparring',
    fen: 'r2qkb1r/1p1b1ppp/p1np1n2/4p3/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQkq - 0 9',
    botElo: 1600,
  },
  {
    id: 'pr-iqp',
    title: 'Isolated Queen Pawn Dynamic Play',
    category: 'Middlegame Plans',
    fen: 'r2q1rk1/pp3ppp/2n1pn2/3p4/3P4/2NB1N2/PP3PPP/R2Q1RK1 w - - 0 11',
    botElo: 1700,
  },
];

export const PuzzlesAcademyView: React.FC<PuzzlesAcademyViewProps> = ({
  initialTab = 'solve',
  initialPuzzle,
  settings,
  onPuzzleSolvedCountChange,
  onStartPracticeWorkspace,
}) => {
  const [sectionTab, setSectionTab] = useState<'solve' | 'learn' | 'practice'>(initialTab);
  useEffect(() => {
    setSectionTab(initialTab);
  }, [initialTab]);

  const [progress, setProgress] = useState<PuzzleProgress>(() => loadPuzzleProgress());
  const [mode, setMode] = useState<'rated' | 'rush' | 'streak'>('rated');
  const [themeFilter, setThemeFilter] = useState<'All' | PuzzleTheme>('All');
  const [maxRatingFilter, setMaxRatingFilter] = useState<number>(2200);

  const filteredPuzzles = useMemo(() => {
    return PUZZLE_BANK.filter(
      (p) => (themeFilter === 'All' || p.theme === themeFilter) && p.rating <= maxRatingFilter,
    );
  }, [themeFilter, maxRatingFilter]);

  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const activePuzzle: PuzzleItem = useMemo(() => {
    if (initialPuzzle && themeFilter === 'All') {
      const idx = filteredPuzzles.findIndex((p) => p.id === initialPuzzle.id);
      if (idx >= 0) return filteredPuzzles[idx];
    }
    return filteredPuzzles[puzzleIndex % Math.max(1, filteredPuzzles.length)] || PUZZLE_BANK[0];
  }, [filteredPuzzles, puzzleIndex, initialPuzzle, themeFilter]);

  const [boardFen, setBoardFen] = useState(activePuzzle.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [showHint, setShowHint] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);

  // Puzzle Rush 3-minute timer
  const [rushActive, setRushActive] = useState(false);
  const [rushSecondsLeft, setRushSecondsLeft] = useState(180);
  const [rushScore, setRushScore] = useState(0);
  const [rushStrikes, setRushStrikes] = useState(0);

  // Lesson viewer
  const [selectedLesson, setSelectedLesson] = useState(LESSONS[0]);

  useEffect(() => {
    setBoardFen(activePuzzle.fen);
    setStepIdx(0);
    setStatus('playing');
    setShowHint(false);
    setShowExplanation(false);
    setLastMove(null);
  }, [activePuzzle]);

  useEffect(() => {
    if (mode !== 'rush' || !rushActive) return;
    const timer = window.setInterval(() => {
      setRushSecondsLeft((s) => {
        if (s <= 1) {
          setRushActive(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, rushActive]);

  const startRush = () => {
    setMode('rush');
    setRushActive(true);
    setRushSecondsLeft(180);
    setRushScore(0);
    setRushStrikes(0);
    setPuzzleIndex(0);
  };

  const advanceNextPuzzle = () => {
    setPuzzleIndex((i) => (i + 1) % Math.max(1, filteredPuzzles.length));
  };

  const handlePuzzleMove = (mv: { from?: string; to: string; promotion?: string }) => {
    if (status === 'solved') return;
    if (mode === 'rush' && !rushActive && rushSecondsLeft === 0) return;

    const uci = `${mv.from || ''}${mv.to}${mv.promotion || ''}`;
    const expectedUci = activePuzzle.solutionUci[stepIdx];
    const played = tryPlayMove(boardFen, 'standard', mv);
    if (!played) return;

    // Accept exact UCI match or equivalent checkmate delivery!
    const isExactMatch = uci === expectedUci || played.san === activePuzzle.solutionSan[stepIdx];
    if (!isExactMatch && !played.isCheckmate) {
      soundFX.playLowTime();
      setStatus('wrong');

      const nextProg: PuzzleProgress = {
        ...progress,
        streak: 0,
        puzzleRating: Math.max(400, progress.puzzleRating - 12),
      };
      setProgress(nextProg);
      savePuzzleProgress(nextProg);
      onPuzzleSolvedCountChange?.(nextProg.solvedIds.length, 0, nextProg.puzzleRating);

      if (mode === 'rush') {
        const nextStrikes = rushStrikes + 1;
        setRushStrikes(nextStrikes);
        if (nextStrikes >= 3) {
          setRushActive(false);
        } else {
          window.setTimeout(advanceNextPuzzle, 650);
        }
      }
      return;
    }

    // Correct move!
    soundFX.playMove();
    setBoardFen(played.fenAfter);
    setLastMove({ from: played.from, to: played.to });

    const nextStep = stepIdx + 1;
    if (nextStep >= activePuzzle.solutionUci.length || played.isCheckmate) {
      setStatus('solved');
      setShowExplanation(true);
      soundFX.playGameEnd(true);

      const solvedSet = new Set(progress.solvedIds);
      solvedSet.add(activePuzzle.id);
      const nextStreak = progress.streak + 1;
      const nextRating = progress.puzzleRating + (activePuzzle.rating >= progress.puzzleRating ? 16 : 9);
      const nextRushScore = mode === 'rush' ? rushScore + 1 : rushScore;
      if (mode === 'rush') setRushScore(nextRushScore);

      const updated: PuzzleProgress = {
        solvedIds: Array.from(solvedSet),
        streak: nextStreak,
        bestStreak: Math.max(progress.bestStreak, nextStreak),
        bestRushScore: Math.max(progress.bestRushScore, nextRushScore),
        puzzleRating: nextRating,
      };
      setProgress(updated);
      savePuzzleProgress(updated);
      onPuzzleSolvedCountChange?.(updated.solvedIds.length, updated.streak, updated.puzzleRating);

      if (mode === 'rush' && rushActive) {
        window.setTimeout(advanceNextPuzzle, 600);
      }
      return;
    }

    // Auto-play opponent's forced reply after short pause
    setStepIdx(nextStep);
    setStatus('playing');
    const replyUci = activePuzzle.solutionUci[nextStep];
    window.setTimeout(() => {
      const reply = tryPlayMove(played.fenAfter, 'standard', {
        from: replyUci.slice(0, 2),
        to: replyUci.slice(2, 4),
        promotion: replyUci[4],
      });
      if (reply) {
        soundFX.playMove();
        setBoardFen(reply.fenAfter);
        setLastMove({ from: reply.from, to: reply.to });
        setStepIdx(nextStep + 1);
      }
    }, 380);
  };

  const hintArrows: BoardArrow[] = useMemo(() => {
    if (!showHint || !activePuzzle.solutionUci[stepIdx]) return [];
    const uci = activePuzzle.solutionUci[stepIdx];
    return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'rgba(212, 175, 55, 0.88)' }];
  }, [showHint, activePuzzle, stepIdx]);

  const sideToMove: 'w' | 'b' = boardFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const boardOrientation: 'w' | 'b' = activePuzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w';

  const launchDrill = (fen: string, title: string, elo: number) => {
    const bot = BOT_PROFILES.find((b) => b.elo >= elo) || BOT_PROFILES[14];
    onStartPracticeWorkspace({
      mode: 'practice',
      variant: 'standard',
      initialFen: fen,
      whiteName: 'Practice Student',
      blackName: `${title} (${bot.elo})`,
      humanColor: fen.split(' ')[1] === 'b' ? 'b' : 'w',
      bot,
      whiteTimeControl: TIME_CONTROL_PRESETS[0],
      blackTimeControl: TIME_CONTROL_PRESETS[0],
    });
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
            SB Chess Academy
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tactical puzzles, Puzzle Rush, guided strategy lessons, and Stockfish endgame drills.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              ['solve', 'Puzzles & Rush', Target],
              ['learn', 'Learn Chess', GraduationCap],
              ['practice', 'Practice Mode', Layers],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSectionTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                sectionTab === id
                  ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                  : 'bg-white dark:bg-[#14171f] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SOLVE TAB */}
      {sectionTab === 'solve' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Board */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-[560px] flex flex-col gap-2">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 text-xs">
                <span className="font-semibold text-slate-900 dark:text-[#f4f1ea]">
                  {activePuzzle.title} · <span className="text-[#d4af37]">{activePuzzle.theme}</span>
                </span>
                <span className="font-mono-tabular text-slate-500">
                  {sideToMove === 'w' ? 'White to move' : 'Black to move'} · Rating {activePuzzle.rating}
                </span>
              </div>

              <ChessBoard2D
                fen={boardFen}
                variant="standard"
                orientation={boardOrientation}
                interactive={status !== 'solved' && (mode !== 'rush' || rushActive)}
                allowedColors={[boardOrientation]}
                lastMove={lastMove}
                engineArrows={hintArrows}
                settings={settings}
                onMove={handlePuzzleMove}
              />

              {status === 'wrong' && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-400">
                  <span className="inline-flex items-center gap-1.5">
                    <XCircle className="w-4 h-4" /> Not the best continuation. Try again or use a hint.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBoardFen(activePuzzle.fen);
                      setStepIdx(0);
                      setStatus('playing');
                    }}
                    className="underline cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {status === 'solved' && (
                <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-400">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-4 h-4" /> Solved! ({activePuzzle.solutionSan.join(' ')})
                  </span>
                  <button
                    type="button"
                    onClick={advanceNextPuzzle}
                    className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Next Puzzle
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Controls & Filters */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            {/* KPI Bar */}
            <div className="grid grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10">
                <p className="text-[11px] text-slate-500">Puzzle Rating</p>
                <p className="font-mono-tabular text-lg font-bold text-[#d4af37]">{progress.puzzleRating}</p>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10">
                <p className="text-[11px] text-slate-500">Solved</p>
                <p className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-[#f4f1ea]">
                  {progress.solvedIds.length}/{PUZZLE_BANK.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10">
                <p className="text-[11px] text-slate-500">Current Streak</p>
                <p className="font-mono-tabular text-lg font-bold text-emerald-500">{progress.streak}</p>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10">
                <p className="text-[11px] text-slate-500">Best Rush</p>
                <p className="font-mono-tabular text-lg font-bold text-sky-400">{progress.bestRushScore}</p>
              </div>
            </div>

            {/* Training Modes */}
            <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Training Mode</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('rated');
                      setRushActive(false);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      mode === 'rated' ? 'bg-[#d4af37] text-slate-950' : 'bg-slate-100 dark:bg-white/5'
                    }`}
                  >
                    Rated Training
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('streak');
                      setRushActive(false);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      mode === 'streak' ? 'bg-[#d4af37] text-slate-950' : 'bg-slate-100 dark:bg-white/5'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" /> Puzzle Streak
                  </button>
                  <button
                    type="button"
                    onClick={startRush}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      mode === 'rush' ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-white/5'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" /> Puzzle Rush (3m)
                  </button>
                </div>
              </div>

              {mode === 'rush' && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-mono-tabular">
                  <span>
                    Time Left: {Math.floor(rushSecondsLeft / 60)}:{String(rushSecondsLeft % 60).padStart(2, '0')}
                  </span>
                  <span>Score: {rushScore}</span>
                  <span>Strikes: {rushStrikes}/3</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-500" />
                  {showHint ? 'Hide Hint' : 'Hint'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowExplanation((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                  Solution & Explanation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBoardFen(activePuzzle.fen);
                    setStepIdx(0);
                    setStatus('playing');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
                <button
                  type="button"
                  onClick={advanceNextPuzzle}
                  className="ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#d4af37] text-slate-950 cursor-pointer"
                >
                  Next Puzzle
                </button>
              </div>

              {showHint && (
                <p className="text-xs text-amber-500 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                  Hint: {activePuzzle.hint}
                </p>
              )}
              {showExplanation && (
                <div className="text-xs text-slate-700 dark:text-slate-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
                  <p className="font-mono-tabular font-semibold text-emerald-400 mb-1">
                    Solution: {activePuzzle.solutionSan.join(' ')}
                  </p>
                  <p>{activePuzzle.explanation}</p>
                </div>
              )}
            </div>

            {/* Theme & Difficulty Filters */}
            <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-slate-500">
                  Themes ({filteredPuzzles.length} puzzles)
                </span>
                <span className="font-mono-tabular text-slate-500">Max Rating: {maxRatingFilter}</span>
              </div>
              <input
                type="range"
                min={900}
                max={2400}
                step={100}
                value={maxRatingFilter}
                onChange={(e) => {
                  setMaxRatingFilter(Number(e.target.value));
                  setPuzzleIndex(0);
                }}
                className="accent-amber-500"
              />
              <div className="flex flex-wrap gap-1.5">
                {ALL_THEMES.map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => {
                      setThemeFilter(th);
                      setPuzzleIndex(0);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      themeFilter === th
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {th}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LEARN CHESS TAB */}
      {sectionTab === 'learn' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            {LESSONS.map((les) => {
              const active = selectedLesson.id === les.id;
              return (
                <button
                  key={les.id}
                  type="button"
                  onClick={() => setSelectedLesson(les)}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-amber-500/10 border-[#d4af37]'
                      : 'bg-white dark:bg-[#14171f] border-slate-200 dark:border-white/10 hover:border-amber-500/40'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#d4af37]">{les.level}</p>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea] mt-0.5">
                    {les.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{les.summary}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#d4af37] font-semibold">{selectedLesson.level}</p>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
                  {selectedLesson.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => launchDrill(selectedLesson.practiceFen, selectedLesson.title, 1600)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Practice Position vs Stockfish
              </button>
            </div>
            <div className="max-w-[400px] w-full mx-auto">
              <ChessBoard2D
                fen={selectedLesson.fen}
                variant="standard"
                orientation="w"
                interactive={false}
                settings={settings}
                onMove={() => {}}
              />
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{selectedLesson.summary}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{selectedLesson.drills}</p>
          </div>
        </div>
      )}

      {/* PRACTICE MODE TAB */}
      {sectionTab === 'practice' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PRACTICE_DRILLS.map((drill) => (
            <div
              key={drill.id}
              className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#d4af37]">
                  {drill.category} · Bot {drill.botElo}
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea] mt-0.5">
                  {drill.title}
                </h3>
              </div>
              <div className="max-w-[230px] w-full mx-auto pointer-events-none">
                <ChessBoard2D
                  fen={drill.fen}
                  variant="standard"
                  orientation={drill.fen.split(' ')[1] === 'b' ? 'b' : 'w'}
                  interactive={false}
                  settings={{ ...settings, showCoordinates: false }}
                  onMove={() => {}}
                />
              </div>
              <button
                type="button"
                onClick={() => launchDrill(drill.fen, drill.title, drill.botElo)}
                className="w-full py-2 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e5c158] cursor-pointer"
              >
                Start Drill vs Stockfish
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

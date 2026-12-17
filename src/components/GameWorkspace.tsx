import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Box,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Flag,
  FolderPlus,
  Handshake,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Send,
  Settings2,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import type {
  AnalysisConfig,
  AppSettings,
  BoardOrientationMode,
  BotProfile,
  ChessVariant,
  EngineLine,
  GameMode,
  GameReviewSummary,
  MoveClassification,
  MoveRecord,
  SavedGameRecord,
  TimeControlConfig,
} from '../chess/types';
import {
  computeMaterialBalance,
  exportPgn,
  getInitialFen,
  getVariantStatus,
  importPgnOrFen,
  tryPlayMove,
  VARIANT_INFO,
} from '../chess/variantEngine';
import { analysisEngine } from '../chess/stockfishService';
import { chooseBotMove } from '../chess/botProfiles';
import { runFullGameReview } from '../chess/gameReview';
import { detectOpeningFromMoves } from '../chess/openings';
import { formatClockMs } from '../chess/timeControls';
import { soundFX } from '../chess/soundEffects';
import { ChessBoard2D, type BoardArrow } from './ChessBoard2D';
import { ChessBoard3D } from './ChessBoard3D';
import { ChessPiece2D } from './ChessPiece2D';
import { EvalBar, formatEvalLabel } from './EvalBar';
import { EvalGraph } from './EvalGraph';
import { multiplayerClient, type OnlineRoomState } from '../lib/multiplayerClient';

export interface WorkspaceConfig {
  mode: GameMode;
  variant: ChessVariant;
  initialFen?: string;
  initialMoves?: MoveRecord[];
  whiteName: string;
  blackName: string;
  whiteAvatar?: string;
  blackAvatar?: string;
  whiteRating?: number;
  blackRating?: number;
  humanColor?: 'w' | 'b';
  bot?: BotProfile;
  whiteTimeControl: TimeControlConfig;
  blackTimeControl: TimeControlConfig;
  orientationMode?: BoardOrientationMode;
  allowUndo?: boolean;
  onlineRoom?: OnlineRoomState | null;
  onlineRole?: 'w' | 'b' | 'spectator';
}

interface GameWorkspaceProps {
  config: WorkspaceConfig;
  settings: AppSettings;
  onSaveGame: (game: Omit<SavedGameRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onGameCompleted?: (info: {
    result: '1-0' | '0-1' | '1/2-1/2';
    termination: string;
    pgn: string;
    mode: GameMode;
    timeCategory: TimeControlConfig['category'];
    humanWon: boolean | null;
    openingName: string;
    eco: string;
    accuracy?: number;
  }) => void;
  onExit?: () => void;
}

const CLASSIFICATION_STYLES: Record<MoveClassification, { badge: string; symbol: string }> = {
  Brilliant: { badge: 'text-cyan-400', symbol: '!!' },
  Great: { badge: 'text-sky-400', symbol: '!' },
  Best: { badge: 'text-emerald-400', symbol: '★' },
  Excellent: { badge: 'text-emerald-300', symbol: '✓' },
  Good: { badge: 'text-lime-400', symbol: '•' },
  Book: { badge: 'text-amber-300', symbol: '📖' },
  Inaccuracy: { badge: 'text-amber-400', symbol: '?!' },
  Mistake: { badge: 'text-orange-400', symbol: '?' },
  Blunder: { badge: 'text-rose-500', symbol: '??' },
  'Missed Win': { badge: 'text-rose-400', symbol: '✕' },
  Forced: { badge: 'text-slate-400', symbol: '□' },
};

const FIGURINE_MAP: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
};

function toFigurine(san: string): string {
  return san.replace(/^[KQRBN]/, (m) => FIGURINE_MAP[m] || m);
}

export const GameWorkspace: React.FC<GameWorkspaceProps> = ({
  config,
  settings,
  onSaveGame,
  onGameCompleted,
  onExit,
}) => {
  const isOnline = config.mode === 'online' || config.mode === 'friend';

  const [initialFen, setInitialFen] = useState<string>(
    () => config.initialFen || getInitialFen(config.variant),
  );
  const [moves, setMoves] = useState<MoveRecord[]>(() => config.initialMoves || []);
  const [redoStack, setRedoStack] = useState<MoveRecord[]>([]);
  const [viewPly, setViewPly] = useState<number>(() => (config.initialMoves ? config.initialMoves.length : 0));
  const [orientation, setOrientation] = useState<'w' | 'b'>(() =>
    isOnline ? (config.onlineRole === 'b' ? 'b' : 'w') : config.humanColor === 'b' ? 'b' : 'w',
  );
  const [orientationMode, setOrientationMode] = useState<BoardOrientationMode>(
    config.orientationMode || 'fixed',
  );
  const [is3D, setIs3D] = useState(false);

  // Result & Game Status
  const [gameOverState, setGameOverState] = useState<{
    isOver: boolean;
    result: '1-0' | '0-1' | '1/2-1/2' | '*';
    termination: string;
  }>({ isOver: false, result: '*', termination: '' });
  const [drawOfferedBy, setDrawOfferedBy] = useState<'w' | 'b' | null>(null);

  // Clocks
  const [whiteMs, setWhiteMs] = useState<number>(
    config.whiteTimeControl.unlimited ? 0 : config.whiteTimeControl.baseSeconds * 1000,
  );
  const [blackMs, setBlackMs] = useState<number>(
    config.blackTimeControl.unlimited ? 0 : config.blackTimeControl.baseSeconds * 1000,
  );
  const [clockPaused, setClockPaused] = useState<boolean>(config.mode === 'analysis');
  const turnStartClockRef = useRef<{ w: number; b: number }>({
    w: config.whiteTimeControl.baseSeconds * 1000,
    b: config.blackTimeControl.baseSeconds * 1000,
  });

  // Bot thinking
  const [botThinking, setBotThinking] = useState(false);

  // Online Room sync
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(config.onlineRoom || null);
  const [onlineRole, setOnlineRole] = useState<'w' | 'b' | 'spectator'>(config.onlineRole || 'w');
  const [chatInput, setChatInput] = useState('');

  // Sidebar & Panels
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(390);
  const [activeTab, setActiveTab] = useState<'moves' | 'analysis' | 'review' | 'chat'>(
    config.mode === 'analysis' ? 'analysis' : 'moves',
  );

  // Stockfish Live Analysis
  const [analysisEnabled, setAnalysisEnabled] = useState<boolean>(config.mode === 'analysis');
  const [analysisPaused, setAnalysisPaused] = useState(false);
  const [analysisConfig, setAnalysisConfig] = useState<AnalysisConfig>({
    multiPv: 3,
    depth: 16,
    moveTimeMs: 0,
    threads: 1,
    hashMb: 32,
    infinite: false,
    useOpeningBook: true,
    useTablebase: true,
  });
  const [engineLines, setEngineLines] = useState<EngineLine[]>([]);
  const [evalScore, setEvalScore] = useState<{ cp: number; mate: number | null }>({ cp: 0, mate: null });
  const [showBestMoveArrow, setShowBestMoveArrow] = useState<boolean>(config.mode === 'analysis');
  const [exploredLine, setExploredLine] = useState<{ fen: string; san: string } | null>(null);

  // Game Review
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [reviewSummary, setReviewSummary] = useState<GameReviewSummary | null>(null);

  // Modals & Helpers
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveTitle, setSaveTitle] = useState(`${config.whiteName} vs ${config.blackName}`);
  const [saveFolder, setSaveFolder] = useState('My Games');
  const [saveTags, setSaveTags] = useState('');
  const [saveNotes, setSaveNotes] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [editingCommentPly, setEditingCommentPly] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const reportedEndRef = useRef(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2600);
  };

  // Current FEN being displayed
  const liveFen = moves.length > 0 ? moves[moves.length - 1].fenAfter : initialFen;
  const displayedMainFen = viewPly === 0 ? initialFen : moves[viewPly - 1]?.fenAfter || liveFen;
  const currentFen = exploredLine ? exploredLine.fen : displayedMainFen;
  const isAtLatest = viewPly === moves.length && !exploredLine;

  const variantStatus = useMemo(() => getVariantStatus(currentFen, config.variant), [currentFen, config.variant]);
  const liveStatus = useMemo(() => getVariantStatus(liveFen, config.variant), [liveFen, config.variant]);
  const material = useMemo(() => computeMaterialBalance(currentFen), [currentFen]);
  const detectedOpening = useMemo(
    () => detectOpeningFromMoves(moves.slice(0, viewPly || moves.length).map((m) => m.san)),
    [moves, viewPly],
  );

  // Auto-save unfinished game to localStorage for crash/refresh protection
  useEffect(() => {
    if (moves.length === 0 || config.mode === 'analysis') return;
    try {
      const pgn = exportPgn({
        moves,
        initialFen,
        white: config.whiteName,
        black: config.blackName,
        result: gameOverState.result,
        variant: config.variant,
      });
      localStorage.setItem(
        'sb_chess_autosave',
        JSON.stringify({
          pgn,
          fen: liveFen,
          variant: config.variant,
          mode: config.mode,
          updatedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // ignore storage errors
    }
  }, [moves, liveFen, initialFen, gameOverState.result, config.whiteName, config.blackName, config.variant, config.mode]);

  // WebSocket Online Sync Listener
  useEffect(() => {
    if (!isOnline) return;
    const unsub = multiplayerClient.onEvent((ev) => {
      if (ev.type === 'room_joined') {
        setOnlineRoom(ev.room);
        setOnlineRole(ev.role);
        if (ev.role === 'b') setOrientation('b');
      } else if (ev.type === 'room_state') {
        setOnlineRoom(ev.room);
      } else if (ev.type === 'error') {
        showToast(ev.message);
      }
    });
    return unsub;
  }, [isOnline]);

  // Apply Online Room state locally when server broadcasts
  useEffect(() => {
    if (!isOnline || !onlineRoom) return;
    setInitialFen(onlineRoom.initialFen);
    setWhiteMs(onlineRoom.whiteMs);
    setBlackMs(onlineRoom.blackMs);
    setDrawOfferedBy(onlineRoom.drawOfferBy);

    // Reconstruct MoveRecord[] from uciMoves
    const rebuilt: MoveRecord[] = [];
    let cursorFen = onlineRoom.initialFen;
    for (let i = 0; i < onlineRoom.uciMoves.length; i++) {
      const uci = onlineRoom.uciMoves[i];
      const played = tryPlayMove(cursorFen, onlineRoom.variant, {
        from: uci.includes('@') ? undefined : uci.slice(0, 2),
        to: uci.includes('@') ? uci.slice(2, 4) : uci.slice(2, 4),
        promotion: uci.length > 4 && !uci.includes('@') ? uci[4] : undefined,
        dropRole: uci.includes('@') ? (uci[0].toLowerCase() as 'p' | 'n' | 'b' | 'r' | 'q') : undefined,
      });
      if (!played) break;
      rebuilt.push({
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        color: i % 2 === 0 ? 'w' : 'b',
        san: played.san,
        uci: played.uci,
        from: played.from,
        to: played.to,
        fenBefore: cursorFen,
        fenAfter: played.fenAfter,
        captured: played.captured,
        promotion: played.promotion,
        isCheck: played.isCheck,
        isCheckmate: played.isCheckmate,
      });
      cursorFen = played.fenAfter;
    }

    if (rebuilt.length > moves.length) {
      const last = rebuilt[rebuilt.length - 1];
      if (last.isCheck) soundFX.playCheck();
      else if (last.captured) soundFX.playCapture();
      else soundFX.playMove();
    }

    setMoves(rebuilt);
    setViewPly(rebuilt.length);
    setExploredLine(null);

    if (onlineRoom.status === 'finished') {
      setGameOverState({
        isOver: true,
        result: onlineRoom.result,
        termination: onlineRoom.termination,
      });
    } else {
      setGameOverState({ isOver: false, result: '*', termination: '' });
    }
  }, [isOnline, onlineRoom]);

  // Local Chess Clocks Ticker (for Computer, Pass & Play, Variant)
  useEffect(() => {
    if (isOnline || config.mode === 'analysis' || gameOverState.isOver || clockPaused || moves.length === 0) {
      return;
    }

    const activeTurn = liveStatus.turn;
    const activeTC = activeTurn === 'w' ? config.whiteTimeControl : config.blackTimeControl;
    if (activeTC.unlimited) return;

    let last = performance.now();
    let lowWarned = false;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;

      if (activeTurn === 'w') {
        setWhiteMs((prev) => {
          const next = Math.max(0, prev - dt);
          if (next <= 10000 && next > 0 && !lowWarned) {
            lowWarned = true;
            soundFX.playLowTime();
          }
          if (next <= 0 && !gameOverState.isOver) {
            setGameOverState({ isOver: true, result: '0-1', termination: 'White ran out of time' });
            soundFX.playGameEnd(false);
          }
          return next;
        });
      } else {
        setBlackMs((prev) => {
          const next = Math.max(0, prev - dt);
          if (next <= 10000 && next > 0 && !lowWarned) {
            lowWarned = true;
            soundFX.playLowTime();
          }
          if (next <= 0 && !gameOverState.isOver) {
            setGameOverState({ isOver: true, result: '1-0', termination: 'Black ran out of time' });
            soundFX.playGameEnd(true);
          }
          return next;
        });
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [isOnline, config.mode, config.whiteTimeControl, config.blackTimeControl, gameOverState.isOver, clockPaused, moves.length, liveStatus.turn]);

  // Trigger Computer Opponent Move
  useEffect(() => {
    if (config.mode !== 'computer' || !config.bot) return;
    if (gameOverState.isOver || liveStatus.isGameOver) return;
    if (!isAtLatest) return;

    const botColor = config.humanColor === 'b' ? 'w' : 'b';
    if (liveStatus.turn !== botColor) return;

    let cancelled = false;
    setBotThinking(true);

    chooseBotMove(liveFen, config.bot, config.variant)
      .then((res) => {
        if (cancelled) return;
        setBotThinking(false);
        const uci = res.uci;
        if (!uci) return;
        applyLocalMove({
          from: uci.includes('@') ? undefined : uci.slice(0, 2),
          to: uci.includes('@') ? uci.slice(2, 4) : uci.slice(2, 4),
          promotion: uci.length > 4 && !uci.includes('@') ? uci[4] : undefined,
          dropRole: uci.includes('@') ? (uci[0].toLowerCase() as 'p' | 'n' | 'b' | 'r' | 'q') : undefined,
        });
      })
      .catch(() => {
        if (!cancelled) setBotThinking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [config.mode, config.bot, config.humanColor, config.variant, liveFen, liveStatus.turn, liveStatus.isGameOver, gameOverState.isOver, isAtLatest]);

  // Live Stockfish 19 Analysis Engine Loop
  useEffect(() => {
    if (!analysisEnabled || analysisPaused) {
      analysisEngine.stop();
      return;
    }
    if (config.variant !== 'standard' && config.variant !== 'chess960') {
      return;
    }

    let cancelled = false;
    analysisEngine
      .analyzePosition({
        fen: currentFen,
        variant: config.variant,
        multiPv: analysisConfig.multiPv,
        depth: analysisConfig.infinite ? undefined : analysisConfig.depth,
        moveTimeMs: analysisConfig.infinite ? undefined : analysisConfig.moveTimeMs || undefined,
        infinite: analysisConfig.infinite,
        hashMb: analysisConfig.hashMb,
        onInfo: (lines) => {
          if (cancelled) return;
          setEngineLines(lines);
          if (lines[0]) {
            setEvalScore({ cp: lines[0].scoreCp, mate: lines[0].scoreMate });
          }
        },
      })
      .then((res) => {
        if (cancelled) return;
        if (res.lines.length > 0) {
          setEngineLines(res.lines);
          setEvalScore({ cp: res.lines[0].scoreCp, mate: res.lines[0].scoreMate });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      analysisEngine.stop();
    };
  }, [
    analysisEnabled,
    analysisPaused,
    currentFen,
    config.variant,
    analysisConfig.multiPv,
    analysisConfig.depth,
    analysisConfig.moveTimeMs,
    analysisConfig.infinite,
    analysisConfig.hashMb,
  ]);

  // Notify parent when game ends once
  useEffect(() => {
    if (!gameOverState.isOver || gameOverState.result === '*' || reportedEndRef.current) return;
    if (config.mode === 'analysis') return;
    reportedEndRef.current = true;

    const pgn = exportPgn({
      moves,
      initialFen,
      white: config.whiteName,
      black: config.blackName,
      result: gameOverState.result,
      variant: config.variant,
    });
    const opening = detectOpeningFromMoves(moves.map((m) => m.san));
    let humanWon: boolean | null = null;
    if (gameOverState.result === '1/2-1/2') humanWon = null;
    else if (config.mode === 'computer') {
      const humanWinRes = config.humanColor === 'b' ? '0-1' : '1-0';
      humanWon = gameOverState.result === humanWinRes;
    } else if (isOnline && (onlineRole === 'w' || onlineRole === 'b')) {
      humanWon = gameOverState.result === (onlineRole === 'w' ? '1-0' : '0-1');
    }

    onGameCompleted?.({
      result: gameOverState.result,
      termination: gameOverState.termination,
      pgn,
      mode: config.mode,
      timeCategory: config.whiteTimeControl.category,
      humanWon,
      openingName: opening ? (opening.variation ? `${opening.name}: ${opening.variation}` : opening.name) : 'Custom Opening',
      eco: opening?.eco || 'A00',
    });
  }, [gameOverState, moves, initialFen, config, isOnline, onlineRole, onGameCompleted]);

  const applyLocalMove = (moveInput: { from?: string; to: string; promotion?: string; dropRole?: 'p' | 'n' | 'b' | 'r' | 'q' }) => {
    if (gameOverState.isOver) return;

    // If user moves while inspecting an earlier ply in analysis mode, branch cleanly
    const baseMoves = isAtLatest ? moves : moves.slice(0, viewPly);
    const baseFen = baseMoves.length > 0 ? baseMoves[baseMoves.length - 1].fenAfter : initialFen;
    const turn: 'w' | 'b' = baseFen.split(' ')[1] === 'b' ? 'b' : 'w';

    const played = tryPlayMove(baseFen, config.variant, moveInput);
    if (!played) return;

    // Sound effects
    if (played.isCheck) soundFX.playCheck();
    else if (played.san.startsWith('O-O')) soundFX.playCastle();
    else if (played.promotion) soundFX.playPromotion();
    else if (played.captured) soundFX.playCapture();
    else soundFX.playMove();

    // Update clocks for Fischer increment / Bronstein delay
    if (config.mode !== 'analysis') {
      const tc = turn === 'w' ? config.whiteTimeControl : config.blackTimeControl;
      if (!tc.unlimited) {
        if (turn === 'w') {
          setWhiteMs((cur) => {
            const next =
              tc.delayType === 'bronstein'
                ? cur + Math.min(Math.max(0, turnStartClockRef.current.w - cur), tc.delaySeconds * 1000)
                : cur + tc.incrementSeconds * 1000;
            turnStartClockRef.current.w = next;
            return next;
          });
        } else {
          setBlackMs((cur) => {
            const next =
              tc.delayType === 'bronstein'
                ? cur + Math.min(Math.max(0, turnStartClockRef.current.b - cur), tc.delaySeconds * 1000)
                : cur + tc.incrementSeconds * 1000;
            turnStartClockRef.current.b = next;
            return next;
          });
        }
      }
    }

    const newMove: MoveRecord = {
      ply: baseMoves.length + 1,
      moveNumber: Math.floor(baseMoves.length / 2) + 1,
      color: turn,
      san: played.san,
      uci: played.uci,
      from: played.from,
      to: played.to,
      fenBefore: baseFen,
      fenAfter: played.fenAfter,
      captured: played.captured,
      promotion: played.promotion,
      isCheck: played.isCheck,
      isCheckmate: played.isCheckmate,
    };

    const nextMoves = [...baseMoves, newMove];
    setMoves(nextMoves);
    setRedoStack([]);
    setViewPly(nextMoves.length);
    setExploredLine(null);
    setDrawOfferedBy(null);

    if (config.mode === 'pass_and_play' && orientationMode === 'auto') {
      setOrientation(turn === 'w' ? 'b' : 'w');
    }

    const afterStatus = getVariantStatus(played.fenAfter, config.variant);
    if (afterStatus.isGameOver && config.mode !== 'analysis') {
      setGameOverState({
        isOver: true,
        result: afterStatus.result,
        termination: afterStatus.termination,
      });
      const winSound =
        config.mode === 'computer'
          ? afterStatus.result === (config.humanColor === 'b' ? '0-1' : '1-0')
          : afterStatus.result !== '1/2-1/2';
      soundFX.playGameEnd(winSound);
    }
  };

  const handleBoardMove = (moveInput: { from?: string; to: string; promotion?: string; dropRole?: 'p' | 'n' | 'b' | 'r' | 'q' }) => {
    if (exploredLine) {
      setExploredLine(null);
    }
    if (isOnline && onlineRoom) {
      if (onlineRole === 'spectator' || onlineRoom.status !== 'playing' || onlineRoom.turn !== onlineRole) return;
      const uci = moveInput.dropRole
        ? `${moveInput.dropRole.toUpperCase()}@${moveInput.to}`
        : `${moveInput.from}${moveInput.to}${moveInput.promotion || ''}`;
      multiplayerClient.send({ type: 'make_move', roomId: onlineRoom.roomId, uci });
      return;
    }

    if (!isAtLatest && config.mode !== 'analysis') return;
    applyLocalMove(moveInput);
  };

  const handleUndo = () => {
    if (isOnline || moves.length === 0) return;
    if (config.mode === 'computer') {
      const steps = moves.length >= 2 && liveStatus.turn === (config.humanColor || 'w') ? 2 : 1;
      const popped = moves.slice(moves.length - steps);
      setMoves(moves.slice(0, moves.length - steps));
      setRedoStack((r) => [...popped, ...r]);
      setViewPly(Math.max(0, moves.length - steps));
      setGameOverState({ isOver: false, result: '*', termination: '' });
      reportedEndRef.current = false;
      return;
    }
    const last = moves[moves.length - 1];
    const next = moves.slice(0, -1);
    setMoves(next);
    setRedoStack((r) => [last, ...r]);
    setViewPly(next.length);
    setGameOverState({ isOver: false, result: '*', termination: '' });
    reportedEndRef.current = false;
    if (config.mode === 'pass_and_play' && orientationMode === 'auto') {
      setOrientation(last.color);
    }
  };

  const handleRedo = () => {
    if (isOnline || redoStack.length === 0) return;
    const [first, ...rest] = redoStack;
    const next = [...moves, first];
    setMoves(next);
    setRedoStack(rest);
    setViewPly(next.length);
  };

  const handleRestart = () => {
    if (isOnline) return;
    const freshFen = config.variant === 'chess960' ? getInitialFen('chess960') : initialFen;
    setInitialFen(freshFen);
    setMoves([]);
    setRedoStack([]);
    setViewPly(0);
    setExploredLine(null);
    setReviewSummary(null);
    setDrawOfferedBy(null);
    setGameOverState({ isOver: false, result: '*', termination: '' });
    reportedEndRef.current = false;
    setWhiteMs(config.whiteTimeControl.unlimited ? 0 : config.whiteTimeControl.baseSeconds * 1000);
    setBlackMs(config.blackTimeControl.unlimited ? 0 : config.blackTimeControl.baseSeconds * 1000);
    soundFX.playGameStart();
  };

  const handleRunGameReview = async () => {
    if (moves.length === 0 || reviewLoading) return;
    setReviewLoading(true);
    setActiveTab('review');
    try {
      const { reviewedMoves, summary } = await runFullGameReview(
        moves,
        (done, total) => setReviewProgress({ done, total }),
        10,
      );
      setMoves(reviewedMoves);
      setReviewSummary(summary);
      showToast('Stockfish Game Review complete.');
    } catch {
      showToast('Game review interrupted.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleExploreLineStep = (line: EngineLine, stepIdx: number) => {
    let cursorFen = displayedMainFen;
    let lastSan = '';
    for (let i = 0; i <= stepIdx; i++) {
      const uci = line.pvUci[i];
      if (!uci) break;
      const res = tryPlayMove(cursorFen, config.variant, {
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4],
      });
      if (!res) break;
      cursorFen = res.fenAfter;
      lastSan = res.san;
    }
    setExploredLine({ fen: cursorFen, san: lastSan });
  };

  const handleCopyPgn = () => {
    const pgn = exportPgn({
      moves,
      initialFen,
      white: onlineRoom?.white?.name || config.whiteName,
      black: onlineRoom?.black?.name || config.blackName,
      result: gameOverState.result,
      variant: config.variant,
    });
    navigator.clipboard.writeText(pgn).then(() => showToast('PGN copied to clipboard.'));
  };

  const handleDownloadPgn = () => {
    const pgn = exportPgn({
      moves,
      initialFen,
      white: onlineRoom?.white?.name || config.whiteName,
      black: onlineRoom?.black?.name || config.blackName,
      result: gameOverState.result,
      variant: config.variant,
    });
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sb-chess-${Date.now()}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyFen = () => {
    navigator.clipboard.writeText(currentFen).then(() => showToast('FEN copied to clipboard.'));
  };

  const handleImportSubmit = () => {
    const res = importPgnOrFen(importText);
    if (!res.ok) {
      setImportError(res.error || 'Could not parse PGN or FEN');
      return;
    }
    setInitialFen(res.initialFen);
    setMoves(res.moves);
    setViewPly(res.moves.length);
    setRedoStack([]);
    setExploredLine(null);
    setReviewSummary(null);
    setImportError('');
    setShowImportModal(false);
    setImportText('');
    showToast(`Imported ${res.moves.length} half-moves.`);
  };

  const handleConfirmSave = async () => {
    const pgn = exportPgn({
      moves,
      initialFen,
      white: onlineRoom?.white?.name || config.whiteName,
      black: onlineRoom?.black?.name || config.blackName,
      result: gameOverState.result,
      variant: config.variant,
    });
    const opening = detectOpeningFromMoves(moves.map((m) => m.san));
    await onSaveGame({
      title: saveTitle.trim() || `${config.whiteName} vs ${config.blackName}`,
      whitePlayer: onlineRoom?.white?.name || config.whiteName,
      blackPlayer: onlineRoom?.black?.name || config.blackName,
      result: gameOverState.result,
      pgn,
      fen: liveFen,
      eco: opening?.eco || 'A00',
      openingName: opening ? (opening.variation ? `${opening.name}: ${opening.variation}` : opening.name) : 'Custom Game',
      timeControl: config.whiteTimeControl.label,
      variant: config.variant,
      folder: saveFolder.trim() || 'My Games',
      tags: saveTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
      notes: saveNotes.trim().slice(0, 2000),
      whiteAccuracy: reviewSummary?.whiteAccuracy,
      blackAccuracy: reviewSummary?.blackAccuracy,
    });
    setShowSaveModal(false);
    showToast('Game saved to SB Chess Game Library.');
  };

  // Board permissions & arrows
  const allowedColors: ('w' | 'b')[] = useMemo(() => {
    if (isOnline) {
      if (onlineRole === 'spectator') return [];
      return [onlineRole];
    }
    if (config.mode === 'computer') {
      return [config.humanColor || 'w'];
    }
    return ['w', 'b'];
  }, [isOnline, onlineRole, config.mode, config.humanColor]);

  const activeLastMove =
    viewPly > 0 && moves[viewPly - 1]
      ? { from: moves[viewPly - 1].from, to: moves[viewPly - 1].to }
      : null;

  const engineArrows: BoardArrow[] = useMemo(() => {
    if (!showBestMoveArrow || !engineLines[0]?.pvUci[0]) return [];
    const best = engineLines[0].pvUci[0];
    const arrows: BoardArrow[] = [{ from: best.slice(0, 2), to: best.slice(2, 4), color: 'rgba(16, 185, 129, 0.88)' }];
    if (engineLines[1]?.pvUci[0]) {
      const alt = engineLines[1].pvUci[0];
      arrows.push({ from: alt.slice(0, 2), to: alt.slice(2, 4), color: 'rgba(56, 189, 248, 0.65)' });
    }
    return arrows;
  }, [showBestMoveArrow, engineLines]);

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation;

  const topPlayer = {
    name: topColor === 'w' ? onlineRoom?.white?.name || config.whiteName : onlineRoom?.black?.name || config.blackName,
    rating: topColor === 'w' ? onlineRoom?.white?.rating || config.whiteRating : onlineRoom?.black?.rating || config.blackRating,
    avatar: topColor === 'w' ? onlineRoom?.white?.avatar || config.whiteAvatar : onlineRoom?.black?.avatar || config.blackAvatar,
    ms: topColor === 'w' ? whiteMs : blackMs,
    tc: topColor === 'w' ? config.whiteTimeControl : config.blackTimeControl,
    captured: topColor === 'w' ? material.capturedByWhite : material.capturedByBlack,
    adv: topColor === 'w' ? material.diff : -material.diff,
    connected: isOnline ? (topColor === 'w' ? onlineRoom?.white?.connected : onlineRoom?.black?.connected) : true,
  };

  const bottomPlayer = {
    name: bottomColor === 'w' ? onlineRoom?.white?.name || config.whiteName : onlineRoom?.black?.name || config.blackName,
    rating: bottomColor === 'w' ? onlineRoom?.white?.rating || config.whiteRating : onlineRoom?.black?.rating || config.blackRating,
    avatar: bottomColor === 'w' ? onlineRoom?.white?.avatar || config.whiteAvatar : onlineRoom?.black?.avatar || config.blackAvatar,
    ms: bottomColor === 'w' ? whiteMs : blackMs,
    tc: bottomColor === 'w' ? config.whiteTimeControl : config.blackTimeControl,
    captured: bottomColor === 'w' ? material.capturedByWhite : material.capturedByBlack,
    adv: bottomColor === 'w' ? material.diff : -material.diff,
    connected: isOnline ? (bottomColor === 'w' ? onlineRoom?.white?.connected : onlineRoom?.black?.connected) : true,
  };

  const boardSizeClass =
    settings.boardSize === 'compact'
      ? 'max-w-[460px]'
      : settings.boardSize === 'large'
        ? 'max-w-[680px]'
        : 'max-w-[580px]';

  // Piece count for Syzygy 7-piece endgame tablebase awareness
  const totalPieceCount = useMemo(() => {
    const boardPart = currentFen.split(' ')[0];
    return boardPart.replace(/[^a-zA-Z]/g, '').length;
  }, [currentFen]);

  const renderPlayerBar = (player: typeof topPlayer, side: 'w' | 'b') => {
    const isTurn = liveStatus.turn === side && !gameOverState.isOver;
    const isLowTime = !player.tc.unlimited && player.ms > 0 && player.ms <= 15000;
    const checksLeft = variantStatus.remainingChecks
      ? side === 'w'
        ? variantStatus.remainingChecks.white
        : variantStatus.remainingChecks.black
      : null;

    return (
      <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white dark:bg-[#151820] border border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          {player.avatar ? (
            <img
              src={player.avatar}
              alt={player.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-white/10 shrink-0"
            />
          ) : (
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center font-display font-semibold text-sm shrink-0 ${
                side === 'w' ? 'bg-[#f4f1ea] text-slate-900' : 'bg-[#20242c] text-white border border-white/15'
              }`}
            >
              {player.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-medium text-sm text-slate-900 dark:text-[#f4f1ea] truncate">{player.name}</span>
              {player.rating && (
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">({player.rating})</span>
              )}
              {isOnline && (
                <span className={`text-[11px] font-medium ${player.connected === false ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {player.connected === false ? 'Disconnected' : 'Live'}
                </span>
              )}
              {config.mode === 'computer' && botThinking && side !== (config.humanColor || 'w') && (
                <span className="text-xs text-amber-400 font-medium">Calculating…</span>
              )}
            </div>
            <div className="flex items-center gap-1 min-h-[16px]">
              {player.captured.slice(0, 8).map((r, i) => (
                <div key={i} className="w-3.5 h-3.5">
                  <ChessPiece2D color={side === 'w' ? 'b' : 'w'} role={r} styleId={settings.pieceStyle} sizePercent={100} />
                </div>
              ))}
              {player.adv > 0 && (
                <span className="text-[11px] font-mono-tabular font-semibold text-amber-500 ml-1">+{player.adv}</span>
              )}
              {checksLeft !== null && (
                <span className="text-[11px] font-mono-tabular text-sky-400 ml-2">Checks left: {checksLeft}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!player.tc.unlimited ? (
            <div
              className={`px-3 py-1.5 rounded-lg font-mono-tabular text-base font-bold border transition-colors ${
                isLowTime && isTurn
                  ? 'bg-rose-600/20 border-rose-500 text-rose-400'
                  : isTurn
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-600 dark:text-amber-300'
                    : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
              }`}
            >
              {formatClockMs(player.ms)}
            </div>
          ) : (
            <span className="text-xs font-medium text-slate-400 px-2">Unlimited</span>
          )}
        </div>
      </div>
    );
  };

  // Group moves into White/Black pairs for notation table
  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; w?: MoveRecord; b?: MoveRecord }[] = [];
    for (const m of moves) {
      const last = pairs[pairs.length - 1];
      if (!last || last.moveNumber !== m.moveNumber) {
        pairs.push({ moveNumber: m.moveNumber, [m.color]: m });
      } else {
        last[m.color] = m;
      }
    }
    return pairs;
  }, [moves]);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 flex flex-col gap-3">
      {/* Workspace Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200/70 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Back
            </button>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] truncate">
              {config.mode === 'analysis'
                ? 'SB Chess Analysis'
                : is3D
                  ? 'SB Chess 3D'
                  : 'SB Chess'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {VARIANT_INFO[config.variant].name}
              {detectedOpening && (
                <>
                  {' · '}
                  <span className="text-amber-600 dark:text-amber-400">
                    {detectedOpening.eco} {detectedOpening.variation ? `${detectedOpening.name}: ${detectedOpening.variation}` : detectedOpening.name}
                  </span>
                </>
              )}
              {isOnline && onlineRoom && (
                <>
                  {' · '}
                  <span>Room {onlineRoom.roomId}</span>
                  {onlineRoom.spectatorCount > 0 && ` · ${onlineRoom.spectatorCount} watching`}
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOnline && onlineRoom && (
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}?room=${onlineRoom.roomId}`;
                navigator.clipboard.writeText(url).then(() => showToast(`Invite link copied (${onlineRoom.roomId})`));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Invite {onlineRoom.roomId}
            </button>
          )}

          {/* 2D / 3D Toggle */}
          <button
            type="button"
            onClick={() => setIs3D((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              is3D
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10 hover:border-amber-500/50'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            {is3D ? '3D Mode' : '2D Mode'}
          </button>

          {/* Orientation Controls */}
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-amber-500/40 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Flip
          </button>

          {config.mode === 'pass_and_play' && (
            <select
              value={orientationMode}
              onChange={(e) => setOrientationMode(e.target.value as BoardOrientationMode)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#151820] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
              aria-label="Board rotation mode"
            >
              <option value="auto">Auto Rotate</option>
              <option value="fixed">Fixed Board</option>
              <option value="manual">Manual Rotate</option>
            </select>
          )}

          {/* Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setSidebarOpen((s) => !s)}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-amber-500/40 cursor-pointer whitespace-nowrap"
          >
            {sidebarOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
            {sidebarOpen ? 'Hide Panel' : 'Show Panel'}
          </button>
        </div>
      </div>

      {/* Main Split: Left/Center Board + Right Collapsible Sidebar */}
      <div className="flex flex-col lg:flex-row items-start gap-5">
        {/* LEFT / CENTER: Evaluation Bar + Board + Player Cards */}
        <div className="flex-1 w-full flex flex-col items-center">
          <div className={`w-full ${boardSizeClass} flex items-stretch gap-2.5`}>
            {(analysisEnabled || config.mode === 'analysis' || reviewSummary) && (
              <EvalBar scoreCp={evalScore.cp} scoreMate={evalScore.mate} orientation={orientation} />
            )}

            <div className="flex-1 flex flex-col gap-2 min-w-0">
              {renderPlayerBar(topPlayer, topColor)}

              {/* Draw Offer / Game Over Banner */}
              {drawOfferedBy && drawOfferedBy !== onlineRole && !gameOverState.isOver && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-xs">
                  <span className="text-amber-300 font-medium">Opponent offered a draw.</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isOnline && onlineRoom) {
                          multiplayerClient.send({ type: 'respond_draw', roomId: onlineRoom.roomId, accept: true });
                        } else {
                          setGameOverState({ isOver: true, result: '1/2-1/2', termination: 'Draw by agreement' });
                          setDrawOfferedBy(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isOnline && onlineRoom) {
                          multiplayerClient.send({ type: 'respond_draw', roomId: onlineRoom.roomId, accept: false });
                        } else {
                          setDrawOfferedBy(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-slate-700 text-slate-200 cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {gameOverState.isOver && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#161a22] border border-[#d4af37]/45 text-slate-100">
                  <div>
                    <span className="text-sm font-semibold text-[#d4af37] mr-2">{gameOverState.result}</span>
                    <span className="text-xs text-slate-300">{gameOverState.termination}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRunGameReview}
                      className="px-3 py-1 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e5c158] cursor-pointer whitespace-nowrap"
                    >
                      Analyze Game
                    </button>
                    {isOnline && onlineRoom && onlineRole !== 'spectator' && (
                      <button
                        type="button"
                        onClick={() => multiplayerClient.send({ type: 'request_rematch', roomId: onlineRoom.roomId })}
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer whitespace-nowrap"
                      >
                        Rematch ({onlineRoom.rematchCount}/2)
                      </button>
                    )}
                    {!isOnline && (
                      <button
                        type="button"
                        onClick={handleRestart}
                        className="px-3 py-1 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-white/20 cursor-pointer whitespace-nowrap"
                      >
                        Play Again
                      </button>
                    )}
                  </div>
                </div>
              )}

              {exploredLine && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/35 text-xs text-sky-300">
                  <span>Exploring engine variation ({exploredLine.san})</span>
                  <button
                    type="button"
                    onClick={() => setExploredLine(null)}
                    className="underline hover:text-white cursor-pointer"
                  >
                    Return to main line
                  </button>
                </div>
              )}

              {/* 2D or 3D Board */}
              {is3D ? (
                <ChessBoard3D
                  fen={currentFen}
                  variant={config.variant}
                  orientation={orientation}
                  interactive={!gameOverState.isOver && !botThinking && (isAtLatest || config.mode === 'analysis')}
                  allowedColors={allowedColors}
                  lastMove={activeLastMove}
                  inCheckColor={variantStatus.inCheck ? variantStatus.turn : null}
                  settings={settings}
                  onMove={handleBoardMove}
                />
              ) : (
                <ChessBoard2D
                  fen={currentFen}
                  variant={config.variant}
                  orientation={orientation}
                  interactive={!gameOverState.isOver && !botThinking && (isAtLatest || config.mode === 'analysis')}
                  allowedColors={allowedColors}
                  lastMove={activeLastMove}
                  inCheckColor={variantStatus.inCheck ? variantStatus.turn : null}
                  engineArrows={engineArrows}
                  settings={settings}
                  pockets={variantStatus.pockets}
                  onMove={handleBoardMove}
                />
              )}

              {renderPlayerBar(bottomPlayer, bottomColor)}
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR: Notation, Analysis, Review, Chat, Controls */}
        {sidebarOpen && (
          <aside
            style={{ width: typeof window !== 'undefined' && window.innerWidth >= 1024 ? `${sidebarWidth}px` : '100%' }}
            className="shrink-0 w-full rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 shadow-xl flex flex-col overflow-hidden"
          >
            {/* Sidebar Width Control + Tab Bar */}
            <div className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b border-slate-200 dark:border-white/10 gap-2">
              <div className="flex items-center gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('moves')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'moves'
                      ? 'bg-[#d4af37]/20 text-amber-700 dark:text-[#d4af37]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Moves ({moves.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('analysis');
                    setAnalysisEnabled(true);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'analysis'
                      ? 'bg-[#d4af37]/20 text-amber-700 dark:text-[#d4af37]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Analysis
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('review')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === 'review'
                      ? 'bg-[#d4af37]/20 text-amber-700 dark:text-[#d4af37]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Review
                </button>
                {isOnline && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('chat')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      activeTab === 'chat'
                        ? 'bg-[#d4af37]/20 text-amber-700 dark:text-[#d4af37]'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Chat
                  </button>
                )}
              </div>

              <div className="hidden lg:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSidebarWidth((w) => (w === 390 ? 460 : 390))}
                  className="text-[11px] text-slate-400 hover:text-slate-200 px-1.5 py-1 rounded cursor-pointer"
                  title="Resize panel"
                >
                  {sidebarWidth === 390 ? 'Wide' : 'Compact'}
                </button>
              </div>
            </div>

            {/* TAB 1: MOVE NOTATION & PGN/FEN */}
            {activeTab === 'moves' && (
              <div className="flex flex-col">
                <div className="h-[300px] overflow-y-auto p-3 space-y-1">
                  {movePairs.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 px-4">
                      <BookOpen className="w-6 h-6 mb-2 opacity-50" />
                      Make a move on the board or import a PGN/FEN position.
                    </div>
                  ) : (
                    movePairs.map((pair, pairIdx) => (
                      <div key={`pair-${pair.moveNumber}-${pairIdx}`} className="grid grid-cols-[36px_1fr_1fr] items-center gap-1 text-xs">
                        <span className="font-mono-tabular text-slate-400 pl-1">{pair.moveNumber}.</span>
                        {[pair.w, pair.b].map((mv, idx) =>
                          mv ? (
                            <button
                              key={`ply-${mv.ply}-${idx}`}
                              type="button"
                              onClick={() => {
                                setViewPly(mv.ply);
                                setExploredLine(null);
                              }}
                              onDoubleClick={() => {
                                setEditingCommentPly(mv.ply);
                                setCommentDraft(mv.comment || '');
                              }}
                              className={`flex items-center justify-between px-2 py-1 rounded text-left font-mono-tabular transition-colors cursor-pointer ${
                                viewPly === mv.ply && !exploredLine
                                  ? 'bg-[#d4af37]/25 text-amber-800 dark:text-[#f4f1ea] font-semibold'
                                  : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <span>
                                {settings.notationStyle === 'figurine' ? toFigurine(mv.san) : mv.san}
                                {mv.nag || ''}
                              </span>
                              {mv.classification && (
                                <span className={`text-[10px] font-bold ${CLASSIFICATION_STYLES[mv.classification].badge}`}>
                                  {CLASSIFICATION_STYLES[mv.classification].symbol}
                                </span>
                              )}
                            </button>
                          ) : (
                            <span key={`empty-${pairIdx}-${idx}`} />
                          ),
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Selected Move Comment / Annotation Editor */}
                {viewPly > 0 && moves[viewPly - 1] && (
                  <div className="px-3 py-2 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Move {moves[viewPly - 1].moveNumber}
                        {moves[viewPly - 1].color === 'w' ? '.' : '...'} {moves[viewPly - 1].san}
                      </span>
                      <div className="flex items-center gap-1">
                        {['!', '!!', '?', '??', '!?'].map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => {
                              setMoves((prev) =>
                                prev.map((m) =>
                                  m.ply === viewPly ? { ...m, nag: m.nag === sym ? '' : sym } : m,
                                ),
                              );
                            }}
                            className={`px-1.5 py-0.5 rounded font-mono-tabular cursor-pointer ${
                              moves[viewPly - 1].nag === sym
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                    </div>
                    {editingCommentPly === viewPly ? (
                      <div className="flex gap-1.5">
                        <input
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder="Add annotation comment..."
                          className="flex-1 px-2 py-1 rounded bg-white dark:bg-[#0e1116] border border-slate-300 dark:border-white/15 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setMoves((prev) =>
                              prev.map((m) => (m.ply === viewPly ? { ...m, comment: commentDraft } : m)),
                            );
                            setEditingCommentPly(null);
                          }}
                          className="px-2 py-1 rounded bg-[#d4af37] text-slate-950 font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {moves[viewPly - 1].comment || moves[viewPly - 1].explanation || 'Double-click a move or add a note.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentPly(viewPly);
                            setCommentDraft(moves[viewPly - 1].comment || '');
                          }}
                          className="text-amber-600 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Note
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Navigation Controls */}
                <div className="flex items-center justify-between px-3 py-2 border-t border-slate-200 dark:border-white/10">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setViewPly(0);
                        setExploredLine(null);
                      }}
                      disabled={viewPly === 0}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                      aria-label="Jump to start"
                    >
                      <ChevronFirst className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewPly((p) => Math.max(0, p - 1));
                        setExploredLine(null);
                      }}
                      disabled={viewPly === 0}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                      aria-label="Previous move"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewPly((p) => Math.min(moves.length, p + 1));
                        setExploredLine(null);
                      }}
                      disabled={viewPly >= moves.length}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                      aria-label="Next move"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewPly(moves.length);
                        setExploredLine(null);
                      }}
                      disabled={viewPly >= moves.length}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                      aria-label="Jump to end"
                    >
                      <ChevronLast className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleCopyPgn}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title="Copy PGN"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPgn}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title="Download PGN"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowImportModal(true)}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title="Import PGN or FEN"
                    >
                      <Upload className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSaveModal(true)}
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-amber-500 cursor-pointer"
                      title="Save Game"
                    >
                      <FolderPlus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: STOCKFISH 19 WASM LIVE ANALYSIS */}
            {activeTab === 'analysis' && (
              <div className="p-3 space-y-3 max-h-[460px] overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-[#f4f1ea]">
                      Stockfish 19 WASM
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      {engineLines[0]
                        ? `Depth ${engineLines[0].depth} · ${(engineLines[0].nodes / 1000).toFixed(1)}k nodes · ${(engineLines[0].timeMs / 1000).toFixed(2)}s`
                        : analysisPaused
                          ? 'Analysis paused'
                          : 'Waiting for engine…'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAnalysisEnabled(true);
                        setAnalysisPaused((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 cursor-pointer"
                    >
                      {analysisPaused || !analysisEnabled ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      {analysisPaused || !analysisEnabled ? 'Resume' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBestMoveArrow((a) => !a)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                        showBestMoveArrow
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-400'
                      }`}
                    >
                      Arrows
                    </button>
                  </div>
                </div>

                {/* Multi-PV Candidate Lines */}
                <div className="space-y-1.5">
                  {engineLines.map((line) => {
                    const label = formatEvalLabel(line.scoreCp, line.scoreMate);
                    const whiteAdv = line.scoreMate !== null ? line.scoreMate > 0 : line.scoreCp >= 0;
                    return (
                      <div
                        key={`pv-${line.multipv}`}
                        className="p-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono-tabular font-bold text-[11px] ${
                              whiteAdv ? 'bg-[#f4f1ea] text-slate-900' : 'bg-[#20242c] text-white border border-white/15'
                            }`}
                          >
                            {label}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono-tabular">
                            #{line.multipv} · d{line.depth}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {line.pvSan.map((san, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleExploreLineStep(line, idx)}
                              className="px-1.5 py-0.5 rounded font-mono-tabular text-[11px] hover:bg-amber-500/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              {san}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Endgame Tablebase / Opening Book Indicator */}
                {analysisConfig.useTablebase && totalPieceCount <= 7 && (
                  <div className="px-2.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
                    Endgame Tablebase Zone ({totalPieceCount} pieces): Exact Stockfish endgame search active.
                  </div>
                )}

                {/* Engine Configuration Controls */}
                <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                      <Settings2 className="w-3.5 h-3.5" /> Engine Settings
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={analysisConfig.infinite}
                        onChange={(e) => setAnalysisConfig((c) => ({ ...c, infinite: e.target.checked }))}
                      />
                      <span>Infinite</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400">Lines (Multi-PV): {analysisConfig.multiPv}</span>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={analysisConfig.multiPv}
                        onChange={(e) => setAnalysisConfig((c) => ({ ...c, multiPv: Number(e.target.value) }))}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400">Depth: {analysisConfig.depth}</span>
                      <input
                        type="range"
                        min={8}
                        max={22}
                        disabled={analysisConfig.infinite}
                        value={analysisConfig.depth}
                        onChange={(e) => setAnalysisConfig((c) => ({ ...c, depth: Number(e.target.value) }))}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400">Hash Memory: {analysisConfig.hashMb} MB</span>
                      <select
                        value={analysisConfig.hashMb}
                        onChange={(e) => setAnalysisConfig((c) => ({ ...c, hashMb: Number(e.target.value) }))}
                        className="px-2 py-1 rounded bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/10"
                      >
                        <option value={16}>16 MB</option>
                        <option value={32}>32 MB</option>
                        <option value={64}>64 MB</option>
                        <option value={128}>128 MB</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-400">Think Time Limit</span>
                      <select
                        value={analysisConfig.moveTimeMs}
                        onChange={(e) => setAnalysisConfig((c) => ({ ...c, moveTimeMs: Number(e.target.value) }))}
                        className="px-2 py-1 rounded bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/10"
                      >
                        <option value={0}>Depth-based</option>
                        <option value={1000}>1.0s</option>
                        <option value={2500}>2.5s</option>
                        <option value={5000}>5.0s</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCopyFen}
                      className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-xs font-medium cursor-pointer"
                    >
                      Copy FEN
                    </button>
                    <button
                      type="button"
                      onClick={handleRunGameReview}
                      disabled={moves.length === 0 || reviewLoading}
                      className="flex-1 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e5c158] disabled:opacity-45 cursor-pointer"
                    >
                      {reviewLoading ? `Reviewing ${reviewProgress.done}/${reviewProgress.total}` : 'Full Game Review'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: FULL GAME REVIEW */}
            {activeTab === 'review' && (
              <div className="p-3 space-y-3 max-h-[460px] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-[#d4af37]" />
                    Stockfish Game Review
                  </span>
                  <button
                    type="button"
                    onClick={handleRunGameReview}
                    disabled={moves.length === 0 || reviewLoading}
                    className="px-2.5 py-1 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e5c158] disabled:opacity-45 cursor-pointer"
                  >
                    {reviewLoading ? `${reviewProgress.done}/${reviewProgress.total}` : reviewSummary ? 'Re-Run' : 'Start Review'}
                  </button>
                </div>

                <EvalGraph moves={moves} activePly={viewPly} onSelectPly={(ply) => setViewPly(ply)} />

                {reviewSummary ? (
                  <div className="space-y-3 text-xs">
                    {/* Accuracy & ACPL Comparison */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                        <div className="text-[11px] text-slate-400">White Accuracy</div>
                        <div className="text-xl font-mono-tabular font-bold text-slate-900 dark:text-white">
                          {reviewSummary.whiteAccuracy}%
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-tabular">
                          {reviewSummary.whiteAcpl} ACPL
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                        <div className="text-[11px] text-slate-400">Black Accuracy</div>
                        <div className="text-xl font-mono-tabular font-bold text-slate-900 dark:text-white">
                          {reviewSummary.blackAccuracy}%
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-tabular">
                          {reviewSummary.blackAcpl} ACPL
                        </div>
                      </div>
                    </div>

                    {/* Phase Accuracies */}
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-1.5">
                      <div className="font-medium text-slate-700 dark:text-slate-300">Phase Breakdown</div>
                      {(['opening', 'middlegame', 'endgame'] as const).map((phase) => (
                        <div key={phase} className="flex items-center justify-between font-mono-tabular">
                          <span className="capitalize text-slate-400">{phase}</span>
                          <span>
                            W {reviewSummary.phaseAccuracy[phase].white}% · B {reviewSummary.phaseAccuracy[phase].black}%
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Key Classification Counts */}
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {(['Brilliant', 'Great', 'Best', 'Inaccuracy', 'Mistake', 'Blunder', 'Missed Win'] as MoveClassification[]).map(
                        (cls) => (
                          <div
                            key={cls}
                            className="flex items-center justify-between px-2 py-1 rounded bg-slate-100/70 dark:bg-white/[0.03]"
                          >
                            <span className={CLASSIFICATION_STYLES[cls].badge}>
                              {CLASSIFICATION_STYLES[cls].symbol} {cls}
                            </span>
                            <span className="font-mono-tabular">
                              {reviewSummary.whiteCounts[cls]} / {reviewSummary.blackCounts[cls]}
                            </span>
                          </div>
                        ),
                      )}
                    </div>

                    {/* Critical Moments */}
                    {reviewSummary.criticalMoments.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-medium text-slate-700 dark:text-slate-300">Critical Moments</div>
                        {reviewSummary.criticalMoments.map((cm, idx) => (
                          <button
                            key={`cm-${cm.ply}-${idx}`}
                            type="button"
                            onClick={() => setViewPly(cm.ply)}
                            className="w-full text-left p-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] hover:bg-amber-500/10 border border-slate-200 dark:border-white/10 cursor-pointer"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono-tabular font-semibold">
                                {Math.ceil(cm.ply / 2)}
                                {cm.color === 'w' ? '.' : '...'} {cm.san} ({cm.classification})
                              </span>
                              <span className="text-[11px] text-emerald-400 font-mono-tabular">Best: {cm.bestSan}</span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">{cm.reason}</p>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Improvement Suggestions */}
                    <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 space-y-1">
                      <div className="font-semibold text-amber-400 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> Improvement Focus
                      </div>
                      {reviewSummary.improvementAreas.map((tip, i) => (
                        <p key={i} className="text-[11px] text-slate-300">
                          • {tip}
                        </p>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click Start Review to evaluate every move with Stockfish 19 WASM and calculate objective accuracy, centipawn loss, and critical moments.
                  </p>
                )}
              </div>
            )}

            {/* TAB 4: ONLINE LIVE CHAT & REACTIONS */}
            {activeTab === 'chat' && isOnline && onlineRoom && (
              <div className="flex flex-col h-[400px]">
                <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                  {onlineRoom.chat.map((c) => (
                    <div
                      key={c.id}
                      className={
                        c.type === 'system'
                          ? 'text-center text-[11px] text-amber-400 py-0.5'
                          : c.type === 'emoji'
                            ? 'flex items-center gap-2'
                            : 'flex flex-col'
                      }
                    >
                      {c.type === 'system' ? (
                        <span>{c.text}</span>
                      ) : (
                        <>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{c.senderName}</span>
                          <span className={c.type === 'emoji' ? 'text-xl' : 'text-slate-600 dark:text-slate-200'}>
                            {c.text}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>
                <div className="px-3 py-1.5 border-t border-slate-200 dark:border-white/10 flex items-center gap-1.5">
                  {['👏', '🔥', '🤔', '👑', '🤝'].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() =>
                        multiplayerClient.send({
                          type: 'send_chat',
                          roomId: onlineRoom.roomId,
                          text: emoji,
                          emoji: true,
                        })
                      }
                      className="px-2 py-1 rounded hover:bg-white/10 text-sm cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    multiplayerClient.send({
                      type: 'send_chat',
                      roomId: onlineRoom.roomId,
                      text: chatInput.trim(),
                    });
                    setChatInput('');
                  }}
                  className="p-2.5 border-t border-slate-200 dark:border-white/10 flex gap-2"
                >
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Message opponent..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/10 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}

            {/* Bottom Match Controls */}
            <div className="p-2.5 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-1.5">
              {!isOnline && config.mode !== 'analysis' && (
                <>
                  {(config.allowUndo ?? true) && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleUndo}
                        disabled={moves.length === 0 || botThinking}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Undo
                      </button>
                      <button
                        type="button"
                        onClick={handleRedo}
                        disabled={redoStack.length === 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" /> Redo
                      </button>
                    </div>
                  )}

                  {!config.whiteTimeControl.unlimited && (
                    <button
                      type="button"
                      onClick={() => setClockPaused((p) => !p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 cursor-pointer"
                    >
                      {clockPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      {clockPaused ? 'Resume Clock' : 'Pause'}
                    </button>
                  )}

                  <div className="flex items-center gap-1 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        if (gameOverState.isOver) return;
                        if (config.mode === 'pass_and_play') {
                          setDrawOfferedBy(liveStatus.turn);
                        } else {
                          setGameOverState({ isOver: true, result: '1/2-1/2', termination: 'Draw by agreement' });
                        }
                      }}
                      disabled={gameOverState.isOver}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                    >
                      <Handshake className="w-3.5 h-3.5" /> Draw
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (gameOverState.isOver) return;
                        const resigner = config.mode === 'computer' ? config.humanColor || 'w' : liveStatus.turn;
                        setGameOverState({
                          isOver: true,
                          result: resigner === 'w' ? '0-1' : '1-0',
                          termination: `${resigner === 'w' ? 'White' : 'Black'} resigned`,
                        });
                        soundFX.playGameEnd(false);
                      }}
                      disabled={gameOverState.isOver}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-500/10 text-rose-500 border border-rose-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" /> Resign
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Restart
                    </button>
                  </div>
                </>
              )}

              {isOnline && onlineRoom && onlineRole !== 'spectator' && (
                <div className="flex items-center justify-between w-full gap-2">
                  <button
                    type="button"
                    disabled={onlineRoom.status !== 'playing'}
                    onClick={() => multiplayerClient.send({ type: 'offer_draw', roomId: onlineRoom.roomId })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <Handshake className="w-3.5 h-3.5" /> Offer Draw
                  </button>
                  <button
                    type="button"
                    disabled={onlineRoom.status !== 'playing'}
                    onClick={() => multiplayerClient.send({ type: 'resign', roomId: onlineRoom.roomId })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/15 text-rose-400 border border-rose-500/25 disabled:opacity-40 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" /> Resign
                  </button>
                </div>
              )}

              {config.mode === 'analysis' && (
                <div className="flex items-center justify-between w-full gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImportModal(true)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200/70 dark:bg-white/5 cursor-pointer"
                  >
                    Import PGN / FEN
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200/70 dark:bg-white/5 cursor-pointer"
                  >
                    Reset Board
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#161a22] border border-[#d4af37]/40 text-xs font-medium text-[#f4f1ea] shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* Import PGN / FEN Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#151820] border border-slate-200 dark:border-white/15 p-5 space-y-4 shadow-2xl">
            <h3 className="font-display text-lg font-semibold">Import PGN or FEN</h3>
            <textarea
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste standard PGN notation or a FEN string here..."
              className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/15 font-mono-tabular text-xs"
            />
            {importError && <p className="text-xs text-rose-500">{importError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError('');
                }}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-200 dark:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#d4af37] text-slate-950 cursor-pointer"
              >
                Load Position
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Game Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151820] border border-slate-200 dark:border-white/15 p-5 space-y-3 shadow-2xl">
            <h3 className="font-display text-lg font-semibold">Save to SB Chess Game Library</h3>
            <div className="space-y-2.5 text-xs">
              <label className="block">
                <span className="text-slate-400">Game Title</span>
                <input
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/15"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-slate-400">Folder</span>
                  <input
                    value={saveFolder}
                    onChange={(e) => setSaveFolder(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/15"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400">Tags (comma-separated)</span>
                  <input
                    value={saveTags}
                    onChange={(e) => setSaveTags(e.target.value)}
                    placeholder="tactics, rapid"
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/15"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-slate-400">Notes</span>
                <textarea
                  rows={3}
                  value={saveNotes}
                  onChange={(e) => setSaveNotes(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0e1116] border border-slate-300 dark:border-white/15"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-200 dark:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSave}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#d4af37] text-slate-950 cursor-pointer"
              >
                Save Game
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

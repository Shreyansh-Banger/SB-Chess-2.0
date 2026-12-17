export type ChessVariant =
  | 'standard'
  | 'chess960'
  | 'kingofthehill'
  | 'threecheck'
  | 'atomic'
  | 'crazyhouse'
  | 'horde'
  | 'antichess';

export type GameMode =
  | 'computer'
  | 'pass_and_play'
  | 'online'
  | 'friend'
  | 'analysis'
  | 'variant'
  | 'practice';

export type BoardOrientationMode = 'auto' | 'fixed' | 'manual';

export type BoardThemeId = 'wood' | 'green' | 'marble' | 'minimal' | 'obsidian' | 'custom';
export type PieceStyleId = 'staunton' | 'modern' | 'glass' | 'metallic';
export type AppThemeId = 'dark' | 'light' | 'emerald' | 'blue' | 'gold';

export type MoveClassification =
  | 'Brilliant'
  | 'Great'
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Book'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Blunder'
  | 'Missed Win'
  | 'Forced';

export interface TimeControlConfig {
  id: string;
  label: string;
  category: 'unlimited' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'custom';
  baseSeconds: number;
  incrementSeconds: number;
  delayType: 'none' | 'fischer' | 'bronstein' | 'simple';
  delaySeconds: number;
  unlimited: boolean;
}

export interface MoveRecord {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  captured?: string;
  promotion?: string;
  isCheck?: boolean;
  isCheckmate?: boolean;
  comment?: string;
  nag?: string;
  evalCp?: number;
  evalMate?: number | null;
  bestMoveUci?: string;
  bestMoveSan?: string;
  classification?: MoveClassification;
  evalLossCp?: number;
  explanation?: string;
  variations?: string[][];
}

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  scoreCp: number;
  scoreMate: number | null;
  nodes: number;
  nps: number;
  timeMs: number;
  pvUci: string[];
  pvSan: string[];
}

export interface AnalysisConfig {
  multiPv: number;
  depth: number;
  moveTimeMs: number;
  threads: number;
  hashMb: number;
  infinite: boolean;
  useOpeningBook: boolean;
  useTablebase: boolean;
}

export interface GameReviewSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  whiteCounts: Record<MoveClassification, number>;
  blackCounts: Record<MoveClassification, number>;
  phaseAccuracy: {
    opening: { white: number; black: number };
    middlegame: { white: number; black: number };
    endgame: { white: number; black: number };
  };
  criticalMoments: {
    ply: number;
    san: string;
    color: 'w' | 'b';
    classification: MoveClassification;
    bestSan: string;
    swingCp: number;
    reason: string;
  }[];
  summaryText: string;
  improvementAreas: string[];
}

export interface BotProfile {
  id: string;
  elo: number;
  name: string;
  title: string;
  tagline: string;
  style: 'Balanced' | 'Aggressive' | 'Tactical' | 'Positional' | 'Defensive' | 'Chaotic' | 'Engine';
  avatar: string;
  skillLevel: number; // UCI 0..20
  depth: number;
  thinkTimeMs: number;
  aggressiveness: number; // 0..100
  tacticalPreference: number; // 0..100
  defensivePreference: number; // 0..100
  randomMoveRate: number; // 0..1
  mistakeRate: number; // 0..1
  blunderRate: number; // 0..1
  openingStyle: 'all' | 'open' | 'semi-open' | 'closed' | 'gambit';
}

export interface SavedGameRecord {
  id: string;
  title: string;
  whitePlayer: string;
  blackPlayer: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  pgn: string;
  fen: string;
  eco: string;
  openingName: string;
  timeControl: string;
  variant: ChessVariant;
  folder: string;
  tags: string[];
  notes: string;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  createdAt: string;
  updatedAt: string;
  syncedToCloud?: boolean;
}

export interface PlayerStatsProfile {
  uid: string;
  username: string;
  avatar: string;
  isGuest: boolean;
  email?: string | null;
  ratings: {
    overall: number;
    bullet: number;
    blitz: number;
    rapid: number;
    classical: number;
    puzzle: number;
  };
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  bestRating: number;
  currentStreak: number;
  averageAccuracy: number;
  ratingHistory: { date: string; rating: number }[];
  favoriteOpenings: { name: string; eco: string; games: number; winRate: number }[];
  achievements: { id: string; title: string; description: string; unlocked: boolean }[];
}

export interface OpeningEntry {
  eco: string;
  name: string;
  variation?: string;
  moves: string[];
  fen: string;
  games: number;
  whiteWinPct: number;
  drawPct: number;
  blackWinPct: number;
  avgRating: number;
  description: string;
  recommendedFor: 'White' | 'Black' | 'Both';
}

export type PuzzleTheme =
  | 'Daily'
  | 'Mate in 1'
  | 'Mate in 2'
  | 'Mate in 3'
  | 'Fork'
  | 'Pin'
  | 'Skewer'
  | 'Discovered Attack'
  | 'Double Attack'
  | 'Deflection'
  | 'Decoy'
  | 'Defensive'
  | 'Endgame'
  | 'Opening Trap';

export interface PuzzleItem {
  id: string;
  title: string;
  theme: PuzzleTheme;
  rating: number;
  fen: string;
  solutionUci: string[];
  solutionSan: string[];
  hint: string;
  explanation: string;
}

export interface AppSettings {
  theme: AppThemeId;
  boardTheme: BoardThemeId;
  customLightSquare: string;
  customDarkSquare: string;
  pieceStyle: PieceStyleId;
  showCoordinates: boolean;
  highContrast: boolean;
  colorblindIndicators: boolean;
  showLegalMoves: boolean;
  showMoveTrails: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  animationSpeed: 'fast' | 'normal' | 'slow';
  reducedMotion: boolean;
  boardSize: 'compact' | 'standard' | 'large';
  pieceScale: number; // 0.8 .. 1.15
  language: 'en' | 'es' | 'fr' | 'de' | 'hi';
  notationStyle: 'san' | 'figurine';
  keyboardNav: boolean;
}

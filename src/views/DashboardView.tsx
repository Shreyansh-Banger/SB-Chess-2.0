import React, { useMemo } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Compass,
  Cpu,
  FolderArchive,
  Globe,
  GraduationCap,
  History,
  Layers,
  Microscope,
  Play,
  RotateCcw,
  Settings,
  Shuffle,
  Sparkles,
  Target,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import type { AppSettings, OpeningEntry, PlayerStatsProfile, PuzzleItem, SavedGameRecord } from '../chess/types';
import type { AutosavedGame } from '../lib/storage';
import { t } from '../lib/i18n';
import { OPENING_DATABASE } from '../chess/openings';
import { PUZZLE_BANK } from '../chess/puzzles';
import { ChessBoard2D } from '../components/ChessBoard2D';

export type AppSection =
  | 'dashboard'
  | 'play'
  | 'workspace'
  | 'puzzles'
  | 'openings'
  | 'library'
  | 'profile'
  | 'settings';

export type PlayTab = 'computer' | 'pass_and_play' | 'online' | 'friend' | 'tournament' | 'variants';

interface DashboardViewProps {
  profile: PlayerStatsProfile;
  settings: AppSettings;
  savedGames: SavedGameRecord[];
  autosave: AutosavedGame | null;
  onResumeAutosave: () => void;
  onDismissAutosave: () => void;
  onQuickPlay: () => void;
  onOpenPlayTab: (tab: PlayTab) => void;
  onNavigate: (section: AppSection, subTab?: string) => void;
  onOpenAnalysis: () => void;
  onOpenOpening: (opening: OpeningEntry) => void;
  onOpenPuzzle: (puzzle: PuzzleItem) => void;
  onReplaySavedGame: (game: SavedGameRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  settings,
  savedGames,
  autosave,
  onResumeAutosave,
  onDismissAutosave,
  onQuickPlay,
  onOpenPlayTab,
  onNavigate,
  onOpenAnalysis,
  onOpenOpening,
  onOpenPuzzle,
  onReplaySavedGame,
}) => {
  const labels = t(settings.language);
  const dailyPuzzle = useMemo(() => PUZZLE_BANK[0], []);
  const recommendedOpenings = useMemo(
    () => [OPENING_DATABASE[2], OPENING_DATABASE[5], OPENING_DATABASE[13], OPENING_DATABASE[21]].filter(Boolean),
    [],
  );

  const recentGames = useMemo(() => savedGames.slice(0, 4), [savedGames]);

  const recentOpponents = useMemo(() => {
    const seen = new Map<string, { name: string; lastResult: string; lastDate: string }>();
    for (const g of savedGames) {
      const opp = g.whitePlayer === profile.username ? g.blackPlayer : g.whitePlayer;
      if (opp && !seen.has(opp)) {
        seen.set(opp, {
          name: opp,
          lastResult: g.result,
          lastDate: g.updatedAt.slice(0, 10),
        });
      }
      if (seen.size >= 4) break;
    }
    return Array.from(seen.values());
  }, [savedGames, profile.username]);

  const winRate =
    profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  const modeTiles = [
    {
      title: labels.playComputer,
      subtitle: 'Stockfish 19 · 300–3000 Elo · 28 Profiles',
      icon: Cpu,
      action: () => onOpenPlayTab('computer'),
      accent: 'text-amber-500',
    },
    {
      title: labels.passAndPlay,
      subtitle: 'Local 2-Player · Auto-Rotate · Clocks',
      icon: Users,
      action: () => onOpenPlayTab('pass_and_play'),
      accent: 'text-emerald-500',
    },
    {
      title: labels.playOnline,
      subtitle: 'Live WebSocket Matchmaking · Clocks',
      icon: Globe,
      action: () => onOpenPlayTab('online'),
      accent: 'text-sky-500',
    },
    {
      title: labels.playFriend,
      subtitle: 'Private Invite Code · Live Chat & Spectators',
      icon: Sparkles,
      action: () => onOpenPlayTab('friend'),
      accent: 'text-amber-400',
    },
    {
      title: labels.tournaments,
      subtitle: 'SB Chess Arena · Swiss, Round Robin & Arena',
      icon: Trophy,
      action: () => onOpenPlayTab('tournament'),
      accent: 'text-amber-500',
    },
    {
      title: labels.puzzles,
      subtitle: 'SB Chess Academy · Daily, Rush & Streak',
      icon: Target,
      action: () => onNavigate('puzzles', 'solve'),
      accent: 'text-rose-400',
    },
    {
      title: labels.openingExplorer,
      subtitle: 'ECO Database · Win/Draw Stats · Repertoire',
      icon: Compass,
      action: () => onNavigate('openings'),
      accent: 'text-emerald-400',
    },
    {
      title: labels.analysisStudio,
      subtitle: 'SB Chess Analysis · Multi-PV & Game Review',
      icon: Microscope,
      action: onOpenAnalysis,
      accent: 'text-sky-400',
    },
    {
      title: labels.savedGames,
      subtitle: 'SB Chess Game Library · Folders, PGN & Cloud',
      icon: FolderArchive,
      action: () => onNavigate('library'),
      accent: 'text-amber-300',
    },
    {
      title: labels.learnChess,
      subtitle: 'Guided Lessons & Interactive Tactics',
      icon: GraduationCap,
      action: () => onNavigate('puzzles', 'learn'),
      accent: 'text-emerald-400',
    },
    {
      title: labels.variants960,
      subtitle: 'Chess960, Atomic, Crazyhouse, Three-Check & More',
      icon: Shuffle,
      action: () => onOpenPlayTab('variants'),
      accent: 'text-purple-400',
    },
    {
      title: labels.practiceMode,
      subtitle: 'Endgames & Thematic Drills vs Stockfish',
      icon: Layers,
      action: () => onNavigate('puzzles', 'practice'),
      accent: 'text-sky-400',
    },
    {
      title: labels.profile,
      subtitle: 'Ratings, Progression Graph & Achievements',
      icon: User,
      action: () => onNavigate('profile'),
      accent: 'text-amber-400',
    },
    {
      title: labels.settings,
      subtitle: 'Themes, Board 2D/3D, Accessibility & Audio',
      icon: Settings,
      action: () => onNavigate('settings'),
      accent: 'text-slate-400',
    },
  ];

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-8">
      {/* Unfinished game recovery banner */}
      {autosave && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/35">
          <div className="flex items-center gap-3">
            <RotateCcw className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-[#f4f1ea]">
                Unfinished game recovered ({autosave.variant})
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Last saved {new Date(autosave.updatedAt).toLocaleString()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResumeAutosave}
              className="px-3.5 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e2be47] cursor-pointer"
            >
              Resume Game
            </button>
            <button
              type="button"
              onClick={onDismissAutosave}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Hero Editorial Salon Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-[#11141b] text-[#f4f1ea]">
        <img
          src="/src/assets/images/sb_chess_salon_hero_1797520299530.jpg"
          alt="SB Chess Grandmaster Salon"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0c0e12] via-[#0c0e12]/85 to-transparent" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8 lg:p-10 items-center">
          <div className="lg:col-span-7 flex flex-col gap-4">
            <p className="text-xs uppercase tracking-[0.22em] text-[#d4af37] font-semibold">
              SB Chess · {labels.tagline}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-tight text-[#f4f1ea]">
              Precision Chess, Engineered for Study and Competition.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
              Play Stockfish 19 from 300 to 3000 Elo, compete live with synchronized clocks, explore 2D and 3D boards, and review every move with multi-line engine insight.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onQuickPlay}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-sm hover:bg-[#e5c158] transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {labels.quickPlay}
              </button>
              <button
                type="button"
                onClick={() => onOpenPlayTab('online')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-[#f4f1ea] border border-white/15 font-medium text-sm hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Globe className="w-4 h-4 text-sky-400" />
                {labels.playOnline}
              </button>
              <button
                type="button"
                onClick={onOpenAnalysis}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 text-slate-200 border border-white/10 font-medium text-sm hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Microscope className="w-4 h-4 text-emerald-400" />
                {labels.analysisStudio}
              </button>
            </div>
          </div>

          {/* Player Snapshot Card */}
          <div className="lg:col-span-5 bg-[#14171f]/90 border border-white/10 rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={profile.avatar}
                  alt={profile.username}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover border border-[#d4af37]/40 shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold text-[#f4f1ea] truncate">{profile.username}</p>
                  <p className="text-xs text-slate-400">
                    {profile.isGuest ? 'Guest Profile' : 'Cloud Verified'} · Best {profile.bestRating}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="text-xs text-[#d4af37] hover:underline cursor-pointer shrink-0"
              >
                Full Profile
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-white/10">
              <div>
                <p className="text-[11px] text-slate-400">Rapid</p>
                <p className="font-mono-tabular text-base font-bold text-[#f4f1ea]">{profile.ratings.rapid}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Blitz</p>
                <p className="font-mono-tabular text-base font-bold text-[#f4f1ea]">{profile.ratings.blitz}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Bullet</p>
                <p className="font-mono-tabular text-base font-bold text-[#f4f1ea]">{profile.ratings.bullet}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Puzzle</p>
                <p className="font-mono-tabular text-base font-bold text-[#d4af37]">{profile.ratings.puzzle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pt-2 border-t border-white/10 font-mono-tabular">
              <span>{profile.gamesPlayed} Games</span>
              <span>·</span>
              <span className="text-emerald-400">{profile.wins}W</span>
              <span className="text-rose-400">{profile.losses}L</span>
              <span className="text-slate-400">{profile.draws}D</span>
              <span>·</span>
              <span>{winRate}% Win</span>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Mode Launcher Grid */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
            Play, Study & Compete
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">14 Integrated Modules</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {modeTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.title}
                type="button"
                onClick={tile.action}
                className="group text-left p-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 hover:border-[#d4af37]/60 transition-all flex items-start gap-3.5 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-white/5 flex items-center justify-center shrink-0 group-hover:bg-[#d4af37]/15 transition-colors">
                  <Icon className={`w-5 h-5 ${tile.accent}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f4f1ea] truncate">
                      {tile.title}
                    </h3>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {tile.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Puzzle + Recommended Openings + Recent Games / Opponents */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Puzzle */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
                {labels.dailyPuzzle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dailyPuzzle.title} · Rating {dailyPuzzle.rating}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPuzzle(dailyPuzzle)}
              className="px-3 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e5c158] cursor-pointer"
            >
              Solve
            </button>
          </div>
          <div className="max-w-[260px] w-full mx-auto pointer-events-none">
            <ChessBoard2D
              fen={dailyPuzzle.fen}
              variant="standard"
              orientation="w"
              interactive={false}
              settings={{ ...settings, showCoordinates: false }}
              onMove={() => {}}
            />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 text-center">
            White to move · Find the decisive tactical finish
          </p>
        </div>

        {/* Recommended Openings */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
              {labels.recommendedOpenings}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('openings')}
              className="text-xs text-[#d4af37] hover:underline cursor-pointer"
            >
              Explore All
            </button>
          </div>
          <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10">
            {recommendedOpenings.map((op) => (
              <button
                key={`${op.eco}-${op.name}-${op.variation || ''}`}
                type="button"
                onClick={() => onOpenOpening(op)}
                className="py-2.5 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-[#f4f1ea] truncate">
                    <span className="font-mono-tabular text-xs text-amber-500 mr-1.5">{op.eco}</span>
                    {op.variation ? `${op.name}: ${op.variation}` : op.name}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                    {op.whiteWinPct}% / {op.drawPct}% / {op.blackWinPct}%
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                  {op.moves.join(' ')} · {op.recommendedFor}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Games & Recently Played Opponents */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-1.5">
                <History className="w-4 h-4 text-amber-500" />
                {labels.recentGames}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="text-xs text-[#d4af37] hover:underline cursor-pointer"
              >
                Game History
              </button>
            </div>
            {recentGames.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                Completed and saved games will appear here for instant replay and Stockfish analysis.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10">
                {recentGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onReplaySavedGame(g)}
                    className="py-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] px-2 -mx-2 rounded-lg cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900 dark:text-[#f4f1ea] truncate">
                        {g.whitePlayer} vs {g.blackPlayer}
                      </span>
                      <span className="font-mono-tabular font-semibold text-amber-500 shrink-0">{g.result}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {g.eco} · {g.openingName} · {g.timeControl}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-col gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-emerald-500" />
              {labels.recentOpponents}
            </h4>
            {recentOpponents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No opponents played yet. Start a match vs Stockfish or online.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {recentOpponents.map((opp) => (
                  <div
                    key={opp.name}
                    className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-xs"
                  >
                    <p className="font-medium text-slate-900 dark:text-[#f4f1ea] truncate">{opp.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {opp.lastResult} · {opp.lastDate}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

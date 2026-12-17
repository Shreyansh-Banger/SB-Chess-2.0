import React, { useMemo } from 'react';
import { Award, Flame, ShieldCheck, TrendingUp, Trophy } from 'lucide-react';
import type { PlayerStatsProfile, SavedGameRecord } from '../chess/types';

interface ProfileViewProps {
  profile: PlayerStatsProfile;
  savedGames: SavedGameRecord[];
  onReplayGame: (game: SavedGameRecord) => void;
  onOpenAuth: () => void;
  onUpdateProfileNameAndAvatar: (username: string, avatar: string) => void;
}

const AVATAR_OPTIONS = [
  '/src/assets/images/bot_club_portrait_1797520300054.jpg',
  '/src/assets/images/bot_tactician_portrait_1797520298649.jpg',
  '/src/assets/images/bot_grandmaster_portrait_1797520294810.jpg',
  '/src/assets/images/bot_automaton_crest_1797520297950.jpg',
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  savedGames,
  onReplayGame,
  onOpenAuth,
  onUpdateProfileNameAndAvatar,
}) => {
  const [editing, setEditing] = React.useState(false);
  const [nameDraft, setNameDraft] = React.useState(profile.username);
  const [avatarDraft, setAvatarDraft] = React.useState(profile.avatar);

  const ratingSeries = useMemo(() => {
    const pts = profile.ratingHistory.length >= 2
      ? profile.ratingHistory
      : [
          { date: 'Start', rating: 1200 },
          { date: 'Current', rating: profile.ratings.overall },
        ];
    const vals = pts.map((p) => p.rating);
    const min = Math.min(...vals) - 40;
    const max = Math.max(...vals) + 40;
    const span = Math.max(40, max - min);
    const w = 640;
    const h = 160;
    const coords = pts.map((p, idx) => {
      const x = (idx / Math.max(1, pts.length - 1)) * (w - 32) + 16;
      const y = h - 18 - ((p.rating - min) / span) * (h - 36);
      return { x, y, rating: p.rating, date: p.date };
    });
    const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    return { coords, path, min, max };
  }, [profile.ratingHistory, profile.ratings.overall]);

  const winPct =
    profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      {/* Header Profile Card */}
      <div className="rounded-2xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-6 flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <img
            src={profile.avatar}
            alt={profile.username}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-2xl object-cover border-2 border-[#d4af37]/60"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
                {profile.username}
              </h1>
              {!profile.isGuest && <ShieldCheck className="w-4 h-4 text-emerald-500" />}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {profile.isGuest ? 'Local Guest Profile' : profile.email || 'Verified Cloud Account'} · Overall{' '}
              <span className="font-mono-tabular font-semibold text-[#d4af37]">{profile.ratings.overall}</span>
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
              <span>{profile.gamesPlayed} Played</span>
              <span className="text-emerald-500">{profile.wins} Wins</span>
              <span className="text-rose-400">{profile.losses} Losses</span>
              <span>{profile.draws} Draws</span>
              <span>· {winPct}% Win Rate</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNameDraft(profile.username);
              setAvatarDraft(profile.avatar);
              setEditing((e) => !e);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-medium cursor-pointer"
          >
            {editing ? 'Close Editor' : 'Customize Profile'}
          </button>
          {profile.isGuest && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Sign In for Cloud Sync
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-wrap items-end gap-4">
          <label className="text-xs flex flex-col gap-1 flex-1 min-w-[200px]">
            Display Name
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={40}
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
            />
          </label>
          <div className="flex items-center gap-2">
            {AVATAR_OPTIONS.map((av) => (
              <button
                key={av}
                type="button"
                onClick={() => setAvatarDraft(av)}
                className={`w-10 h-10 rounded-lg overflow-hidden border-2 cursor-pointer ${
                  avatarDraft === av ? 'border-[#d4af37]' : 'border-transparent opacity-60'
                }`}
              >
                <img src={av} alt="Avatar" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onUpdateProfileNameAndAvatar(nameDraft.trim() || profile.username, avatarDraft);
              setEditing(false);
            }}
            className="px-4 py-2 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
          >
            Save Profile
          </button>
        </div>
      )}

      {/* Rating Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {(
          [
            ['Overall', profile.ratings.overall],
            ['Bullet', profile.ratings.bullet],
            ['Blitz', profile.ratings.blitz],
            ['Rapid', profile.ratings.rapid],
            ['Classical', profile.ratings.classical],
            ['Puzzles', profile.ratings.puzzle],
          ] as const
        ).map(([label, val]) => (
          <div
            key={label}
            className="p-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-[#f4f1ea] mt-1">{val}</p>
          </div>
        ))}
      </div>

      {/* Rating Graph + Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#d4af37]" />
              Rating Progression
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500">
              Peak Rating: {profile.bestRating}
            </span>
          </div>

          <svg viewBox="0 0 640 160" className="w-full h-44 bg-slate-50 dark:bg-[#0d1016] rounded-xl border border-slate-200 dark:border-white/10">
            <line x1="16" y1="80" x2="624" y2="80" stroke="rgba(148,163,184,0.18)" strokeDasharray="4 4" />
            <path d={ratingSeries.path} fill="none" stroke="#d4af37" strokeWidth="2.5" strokeLinecap="round" />
            {ratingSeries.coords.map((c, idx) => (
              <g key={idx}>
                <circle cx={c.x} cy={c.y} r="4" fill="#d4af37" />
                <title>
                  {c.date}: {c.rating}
                </title>
              </g>
            ))}
          </svg>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
            Performance Highlights
          </h2>
          <div className="flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-white/10">
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Trophy className="w-3.5 h-3.5 text-[#d4af37]" /> Best Rating
              </span>
              <span className="font-mono-tabular font-bold text-slate-900 dark:text-[#f4f1ea]">
                {profile.bestRating}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-white/10">
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Flame className="w-3.5 h-3.5 text-emerald-500" /> Current Win Streak
              </span>
              <span className="font-mono-tabular font-bold text-emerald-500">{profile.currentStreak}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-white/10">
              <span className="text-slate-500">Average Review Accuracy</span>
              <span className="font-mono-tabular font-bold text-sky-400">
                {profile.averageAccuracy ? `${profile.averageAccuracy.toFixed(1)}%` : '—'}
              </span>
            </div>
          </div>

          <div className="pt-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Favorite Openings
            </p>
            {profile.favoriteOpenings.length === 0 ? (
              <p className="text-xs text-slate-500">Play rated or casual games to track your opening repertoire.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {profile.favoriteOpenings.slice(0, 4).map((op) => (
                  <div key={`${op.eco}-${op.name}`} className="flex items-center justify-between text-xs">
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      <span className="font-mono-tabular text-[#d4af37] mr-1">{op.eco}</span>
                      {op.name}
                    </span>
                    <span className="font-mono-tabular text-slate-500 shrink-0">
                      {op.games}g · {op.winRate}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Achievements & Recent Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#d4af37]" />
            Achievements
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {profile.achievements.map((ach) => (
              <div
                key={ach.id}
                className={`p-3 rounded-xl border text-xs ${
                  ach.unlocked
                    ? 'bg-amber-500/10 border-[#d4af37]/50'
                    : 'bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 opacity-65'
                }`}
              >
                <p className="font-semibold text-slate-900 dark:text-[#f4f1ea]">
                  {ach.unlocked ? '★ ' : ''}
                  {ach.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{ach.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
            Recent Matches
          </h2>
          {savedGames.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No matches recorded yet.</p>
          ) : (
            <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10">
              {savedGames.slice(0, 6).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onReplayGame(g)}
                  className="py-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-white/[0.03] px-2 -mx-2 rounded-lg cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-[#f4f1ea] truncate">
                      {g.whitePlayer} vs {g.blackPlayer}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {g.eco} · {g.openingName} · {g.timeControl}
                    </p>
                  </div>
                  <span className="font-mono-tabular font-semibold text-[#d4af37] shrink-0">{g.result}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

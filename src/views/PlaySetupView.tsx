import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Eye,
  Globe,
  Link2,
  Plus,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  BoardOrientationMode,
  BotProfile,
  ChessVariant,
  PlayerStatsProfile,
  TimeControlConfig,
} from '../chess/types';
import { BOT_PROFILES } from '../chess/botProfiles';
import { TIME_CONTROL_PRESETS } from '../chess/timeControls';
import { generateChess960Fen, getInitialFen, VARIANT_INFO } from '../chess/variantEngine';
import type { WorkspaceConfig } from '../components/GameWorkspace';
import {
  multiplayerClient,
  type OnlinePlayerSummary,
  type OnlineRoomSummary,
} from '../lib/multiplayerClient';
import {
  createCloudTournament,
  joinCloudTournament,
  listCloudTournaments,
  listTournamentParticipants,
  type CloudTournament,
  type CloudTournamentParticipant,
} from '../lib/storage';
import { auth } from '../lib/firebase';
import type { PlayTab } from './DashboardView';

interface PlaySetupViewProps {
  initialTab: PlayTab;
  profile: PlayerStatsProfile;
  onStartWorkspace: (config: WorkspaceConfig) => void;
}

const AVATAR_CHOICES = [
  '/src/assets/images/bot_club_portrait_1797520300054.jpg',
  '/src/assets/images/bot_tactician_portrait_1797520298649.jpg',
  '/src/assets/images/bot_grandmaster_portrait_1797520294810.jpg',
  '/src/assets/images/bot_automaton_crest_1797520297950.jpg',
];

export const PlaySetupView: React.FC<PlaySetupViewProps> = ({
  initialTab,
  profile,
  onStartWorkspace,
}) => {
  const [tab, setTab] = useState<PlayTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Shared Time Control Builder
  const [selectedTcId, setSelectedTcId] = useState<string>('10+0');
  const [customMinutes, setCustomMinutes] = useState<number>(10);
  const [customIncrement, setCustomIncrement] = useState<number>(5);
  const [customDelayType, setCustomDelayType] = useState<'none' | 'fischer' | 'bronstein' | 'simple'>('fischer');

  const activeTimeControl = useMemo<TimeControlConfig>(() => {
    if (selectedTcId !== 'custom') {
      return TIME_CONTROL_PRESETS.find((t) => t.id === selectedTcId) || TIME_CONTROL_PRESETS[8];
    }
    const baseSec = Math.max(15, customMinutes * 60);
    const cat =
      baseSec < 180 ? 'bullet' : baseSec < 600 ? 'blitz' : baseSec < 1800 ? 'rapid' : 'classical';
    return {
      id: 'custom',
      label: `${customMinutes}+${customIncrement} Custom`,
      category: cat,
      baseSeconds: baseSec,
      incrementSeconds: customDelayType === 'fischer' ? customIncrement : 0,
      delayType: customDelayType,
      delaySeconds: customDelayType === 'bronstein' || customDelayType === 'simple' ? customIncrement : 0,
      unlimited: false,
    };
  }, [selectedTcId, customMinutes, customIncrement, customDelayType]);

  // ---- Computer Opponent State ----
  const [botSearch, setBotSearch] = useState('');
  const [selectedBot, setSelectedBot] = useState<BotProfile>(BOT_PROFILES[9]); // 1200 Club Beginner
  const [humanColor, setHumanColor] = useState<'w' | 'b' | 'random'>('w');
  const [customBotOpen, setCustomBotOpen] = useState(false);
  const [customBot, setCustomBot] = useState<BotProfile>({
    id: 'custom-bot',
    elo: 1650,
    name: 'SB Custom Engine',
    title: 'Personalized Sparring Partner',
    tagline: 'Tailored depth, aggression, and tactical variance.',
    style: 'Tactical',
    avatar: AVATAR_CHOICES[3],
    skillLevel: 10,
    depth: 10,
    thinkTimeMs: 900,
    aggressiveness: 65,
    tacticalPreference: 70,
    defensivePreference: 45,
    randomMoveRate: 0.04,
    mistakeRate: 0.05,
    blunderRate: 0.01,
    openingStyle: 'all',
  });

  const filteredBots = useMemo(() => {
    const q = botSearch.trim().toLowerCase();
    if (!q) return BOT_PROFILES;
    return BOT_PROFILES.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        String(b.elo).includes(q) ||
        b.style.toLowerCase().includes(q),
    );
  }, [botSearch]);

  // ---- Pass & Play State ----
  const [ppWhiteName, setPpWhiteName] = useState(profile.username || 'Player 1');
  const [ppBlackName, setPpBlackName] = useState('Player 2');
  const [ppWhiteAvatar, setPpWhiteAvatar] = useState(AVATAR_CHOICES[0]);
  const [ppBlackAvatar, setPpBlackAvatar] = useState(AVATAR_CHOICES[1]);
  const [ppWhiteTcId, setPpWhiteTcId] = useState('10+0');
  const [ppBlackTcId, setPpBlackTcId] = useState('10+0');
  const [ppOrientationMode, setPpOrientationMode] = useState<BoardOrientationMode>('auto');
  const [ppAllowUndo, setPpAllowUndo] = useState(true);

  // ---- Online / Friend WebSocket State ----
  const [wsConnected, setWsConnected] = useState(multiplayerClient.isConnected);
  const [rooms, setRooms] = useState<OnlineRoomSummary[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerSummary[]>([]);
  const [queueSize, setQueueSize] = useState(0);
  const [isQueued, setIsQueued] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [createdRoomId, setCreatedRoomId] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    multiplayerClient.connect();
    multiplayerClient.identify({
      playerId: profile.uid,
      name: profile.username,
      rating: profile.ratings.rapid,
      avatar: profile.avatar,
    });
    const unsubConn = multiplayerClient.onConnectionChange(setWsConnected);
    const unsubEv = multiplayerClient.onEvent((ev) => {
      if (ev.type === 'lobby_update') {
        setRooms(ev.rooms);
        setOnlinePlayers(ev.onlinePlayers);
        setQueueSize(ev.queueSize);
      } else if (ev.type === 'queue_status') {
        setIsQueued(ev.queued);
      } else if (ev.type === 'room_joined') {
        setIsQueued(false);
        setCreatedRoomId(ev.room.roomId);
        onStartWorkspace({
          mode: ev.room.isPublic ? 'online' : 'friend',
          variant: ev.room.variant,
          whiteName: ev.room.white?.name || 'Waiting for White…',
          blackName: ev.room.black?.name || 'Waiting for Black…',
          whiteAvatar: ev.room.white?.avatar,
          blackAvatar: ev.room.black?.avatar,
          whiteRating: ev.room.white?.rating,
          blackRating: ev.room.black?.rating,
          whiteTimeControl: ev.room.timeControl,
          blackTimeControl: ev.room.timeControl,
          onlineRoom: ev.room,
          onlineRole: ev.role,
        });
      } else if (ev.type === 'error') {
        setOnlineError(ev.message);
      }
    });
    multiplayerClient.send({ type: 'get_lobby' });
    return () => {
      unsubConn();
      unsubEv();
    };
  }, [profile.uid, profile.username, profile.ratings.rapid, profile.avatar, onStartWorkspace]);

  const filteredOnlinePlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return onlinePlayers.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [onlinePlayers, playerSearch]);

  // ---- Variants State ----
  const [selectedVariant, setSelectedVariant] = useState<ChessVariant>('chess960');
  const [chess960Index, setChess960Index] = useState<number>(() => Math.floor(Math.random() * 960));
  const [variantMode, setVariantMode] = useState<'computer' | 'pass_and_play' | 'analysis'>('computer');

  // ---- Tournament Arena State ----
  const [tournaments, setTournaments] = useState<CloudTournament[]>([]);
  const [tTitle, setTTitle] = useState('SB Grand Prix Blitz');
  const [tFormat, setTFormat] = useState<'Swiss' | 'Round Robin' | 'Arena'>('Arena');
  const [tMaxPlayers, setTMaxPlayers] = useState(16);
  const [selectedTournament, setSelectedTournament] = useState<CloudTournament | null>(null);
  const [participants, setParticipants] = useState<CloudTournamentParticipant[]>([]);
  const [tError, setTError] = useState<string | null>(null);
  const [tBusy, setTBusy] = useState(false);

  const refreshTournaments = async () => {
    if (!auth.currentUser) return;
    try {
      const list = await listCloudTournaments();
      setTournaments(list);
    } catch {
      // ignore if offline or unauthenticated
    }
  };

  useEffect(() => {
    if (tab === 'tournament') {
      refreshTournaments();
    }
  }, [tab]);

  const handleOpenTournamentStandings = async (tourney: CloudTournament) => {
    setSelectedTournament(tourney);
    try {
      const list = await listTournamentParticipants(tourney.id);
      setParticipants(list);
    } catch {
      setParticipants([]);
    }
  };

  const handleCreateTournament = async () => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      setTError('Sign in with a verified Google account to host cloud tournaments.');
      return;
    }
    setTBusy(true);
    setTError(null);
    try {
      const id = await createCloudTournament({
        title: tTitle,
        format: tFormat,
        timeControl: activeTimeControl.label,
        maxPlayers: tMaxPlayers,
      });
      if (id) {
        await joinCloudTournament(id, profile.username, profile.ratings.rapid);
        await refreshTournaments();
      }
    } catch (err) {
      setTError(err instanceof Error ? err.message : 'Could not create tournament.');
    } finally {
      setTBusy(false);
    }
  };

  const handleJoinTournament = async (tourney: CloudTournament) => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      setTError('Sign in with Google to register for cloud tournaments.');
      return;
    }
    setTBusy(true);
    setTError(null);
    try {
      await joinCloudTournament(tourney.id, profile.username, profile.ratings.rapid);
      await refreshTournaments();
      await handleOpenTournamentStandings(tourney);
    } catch (err) {
      setTError(err instanceof Error ? err.message : 'Could not join tournament.');
    } finally {
      setTBusy(false);
    }
  };

  const launchBotGame = (bot: BotProfile) => {
    const color: 'w' | 'b' =
      humanColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : humanColor;
    onStartWorkspace({
      mode: 'computer',
      variant: 'standard',
      whiteName: color === 'w' ? profile.username : `${bot.name} (${bot.elo})`,
      blackName: color === 'b' ? profile.username : `${bot.name} (${bot.elo})`,
      whiteAvatar: color === 'w' ? profile.avatar : bot.avatar,
      blackAvatar: color === 'b' ? profile.avatar : bot.avatar,
      whiteRating: color === 'w' ? profile.ratings.rapid : bot.elo,
      blackRating: color === 'b' ? profile.ratings.rapid : bot.elo,
      humanColor: color,
      bot,
      whiteTimeControl: activeTimeControl,
      blackTimeControl: activeTimeControl,
    });
  };

  const launchPassAndPlay = () => {
    const wTc = TIME_CONTROL_PRESETS.find((t) => t.id === ppWhiteTcId) || activeTimeControl;
    const bTc = TIME_CONTROL_PRESETS.find((t) => t.id === ppBlackTcId) || activeTimeControl;
    onStartWorkspace({
      mode: 'pass_and_play',
      variant: 'standard',
      whiteName: ppWhiteName.trim() || 'Player 1',
      blackName: ppBlackName.trim() || 'Player 2',
      whiteAvatar: ppWhiteAvatar,
      blackAvatar: ppBlackAvatar,
      whiteTimeControl: wTc,
      blackTimeControl: bTc,
      orientationMode: ppOrientationMode,
      allowUndo: ppAllowUndo,
    });
  };

  const launchVariantGame = () => {
    const startFen =
      selectedVariant === 'chess960' ? generateChess960Fen(chess960Index) : getInitialFen(selectedVariant);
    if (variantMode === 'analysis') {
      onStartWorkspace({
        mode: 'analysis',
        variant: selectedVariant,
        initialFen: startFen,
        whiteName: 'White',
        blackName: 'Black',
        whiteTimeControl: TIME_CONTROL_PRESETS[0],
        blackTimeControl: TIME_CONTROL_PRESETS[0],
      });
      return;
    }
    if (variantMode === 'pass_and_play') {
      onStartWorkspace({
        mode: 'pass_and_play',
        variant: selectedVariant,
        initialFen: startFen,
        whiteName: ppWhiteName || 'Player 1',
        blackName: ppBlackName || 'Player 2',
        whiteTimeControl: activeTimeControl,
        blackTimeControl: activeTimeControl,
        orientationMode: ppOrientationMode,
        allowUndo: true,
      });
      return;
    }
    onStartWorkspace({
      mode: 'computer',
      variant: selectedVariant,
      initialFen: startFen,
      whiteName: profile.username,
      blackName: `${selectedBot.name} (${selectedBot.elo})`,
      whiteAvatar: profile.avatar,
      blackAvatar: selectedBot.avatar,
      humanColor: 'w',
      bot: selectedBot,
      whiteTimeControl: activeTimeControl,
      blackTimeControl: activeTimeControl,
    });
  };

  const TABS: { id: PlayTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'computer', label: 'SB Chess Engine Lab', icon: Cpu },
    { id: 'pass_and_play', label: 'Pass & Play', icon: Users },
    { id: 'online', label: 'Play Online', icon: Globe },
    { id: 'friend', label: 'Play with Friend', icon: Link2 },
    { id: 'tournament', label: 'SB Chess Arena', icon: Trophy },
    { id: 'variants', label: 'Chess960 & Variants', icon: Shuffle },
  ];

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
            {tab === 'computer'
              ? 'SB Chess Engine Lab'
              : tab === 'tournament'
                ? 'SB Chess Arena'
                : 'Play SB Chess'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure time controls, engine personalities, local multiplayer, or real-time WebSocket rooms.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TABS.map((tItem) => {
            const Icon = tItem.icon;
            const active = tab === tItem.id;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                    : 'bg-white dark:bg-[#14171f] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-[#d4af37]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tItem.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Time Control Selector (for Computer, Online, Friend, Tournament, Variants) */}
      {tab !== 'pass_and_play' && (
        <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Time Control · {activeTimeControl.label}
            </span>
            <button
              type="button"
              onClick={() => setSelectedTcId(selectedTcId === 'custom' ? '10+0' : 'custom')}
              className="text-xs text-[#d4af37] hover:underline cursor-pointer"
            >
              {selectedTcId === 'custom' ? 'Use Standard Presets' : 'Custom Clock & Delay'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TIME_CONTROL_PRESETS.map((tc) => (
              <button
                key={tc.id}
                type="button"
                onClick={() => setSelectedTcId(tc.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium font-mono-tabular border cursor-pointer ${
                  selectedTcId === tc.id
                    ? 'bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-amber-500/40'
                }`}
              >
                {tc.label}
              </button>
            ))}
          </div>

          {selectedTcId === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Minutes per side: <span className="font-mono-tabular font-semibold">{customMinutes} min</span>
                <input
                  type="range"
                  min={1}
                  max={90}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value))}
                  className="accent-amber-500"
                />
              </label>
              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Increment / Delay: <span className="font-mono-tabular font-semibold">{customIncrement} sec</span>
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={customIncrement}
                  onChange={(e) => setCustomIncrement(Number(e.target.value))}
                  className="accent-amber-500"
                />
              </label>
              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Delay Mode
                <select
                  value={customDelayType}
                  onChange={(e) => setCustomDelayType(e.target.value as 'none' | 'fischer' | 'bronstein' | 'simple')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="fischer">Fischer Increment</option>
                  <option value="bronstein">Bronstein Delay</option>
                  <option value="simple">Simple Delay</option>
                  <option value="none">No Increment</option>
                </select>
              </label>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: COMPUTER OPPONENTS (300 - 3000 ELO + CUSTOM) */}
      {tab === 'computer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={botSearch}
                  onChange={(e) => setBotSearch(e.target.value)}
                  placeholder="Search 28 Stockfish opponents (300–3000 Elo, Martin, Tactical…)"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={() => setCustomBotOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 hover:border-[#d4af37]/50 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[#d4af37]" />
                {customBotOpen ? 'Browse Preset Bots' : 'Custom Bot Studio'}
              </button>
            </div>

            {customBotOpen ? (
              <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
                  Create Custom Stockfish Personality
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Bot Name
                    <input
                      type="text"
                      value={customBot.name}
                      onChange={(e) => setCustomBot({ ...customBot, name: e.target.value })}
                      className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Target Elo Rating: <span className="font-mono-tabular font-semibold">{customBot.elo}</span>
                    <input
                      type="range"
                      min={300}
                      max={3000}
                      step={50}
                      value={customBot.elo}
                      onChange={(e) => {
                        const elo = Number(e.target.value);
                        setCustomBot({
                          ...customBot,
                          elo,
                          skillLevel: Math.min(20, Math.max(0, Math.round(((elo - 300) / 2700) * 20))),
                        });
                      }}
                      className="accent-amber-500"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Search Depth: <span className="font-mono-tabular font-semibold">{customBot.depth}</span>
                    <input
                      type="range"
                      min={1}
                      max={18}
                      value={customBot.depth}
                      onChange={(e) => setCustomBot({ ...customBot, depth: Number(e.target.value) })}
                      className="accent-amber-500"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Think Time: <span className="font-mono-tabular font-semibold">{customBot.thinkTimeMs} ms</span>
                    <input
                      type="range"
                      min={200}
                      max={3500}
                      step={100}
                      value={customBot.thinkTimeMs}
                      onChange={(e) => setCustomBot({ ...customBot, thinkTimeMs: Number(e.target.value) })}
                      className="accent-amber-500"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Aggressiveness: <span className="font-mono-tabular">{customBot.aggressiveness}%</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={customBot.aggressiveness}
                      onChange={(e) => setCustomBot({ ...customBot, aggressiveness: Number(e.target.value) })}
                      className="accent-amber-500"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Tactical Preference: <span className="font-mono-tabular">{customBot.tacticalPreference}%</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={customBot.tacticalPreference}
                      onChange={(e) => setCustomBot({ ...customBot, tacticalPreference: Number(e.target.value) })}
                      className="accent-amber-500"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Defensive Preference: <span className="font-mono-tabular">{customBot.defensivePreference}%</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={customBot.defensivePreference}
                      onChange={(e) => setCustomBot({ ...customBot, defensivePreference: Number(e.target.value) })}
                      className="accent-amber-500"
                    />
                  </label>
                  <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                    Random Move / Blunder Rate: <span className="font-mono-tabular">{Math.round(customBot.randomMoveRate * 100)}% / {Math.round(customBot.blunderRate * 100)}%</span>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      value={Math.round(customBot.randomMoveRate * 100)}
                      onChange={(e) => {
                        const r = Number(e.target.value) / 100;
                        setCustomBot({
                          ...customBot,
                          randomMoveRate: r,
                          mistakeRate: r * 0.7,
                          blunderRate: r * 0.35,
                        });
                      }}
                      className="accent-amber-500"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Avatar:</span>
                    {AVATAR_CHOICES.map((av) => (
                      <button
                        key={av}
                        type="button"
                        onClick={() => setCustomBot({ ...customBot, avatar: av })}
                        className={`w-9 h-9 rounded-lg overflow-hidden border-2 cursor-pointer ${
                          customBot.avatar === av ? 'border-[#d4af37]' : 'border-transparent opacity-65'
                        }`}
                      >
                        <img src={av} alt="Avatar choice" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => launchBotGame(customBot)}
                    className="px-5 py-2 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-xs hover:bg-[#e5c158] cursor-pointer"
                  >
                    Play Custom Bot
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
                {filteredBots.map((bot) => {
                  const active = selectedBot.id === bot.id;
                  return (
                    <button
                      key={bot.id}
                      type="button"
                      onClick={() => setSelectedBot(bot)}
                      className={`text-left p-3 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
                        active
                          ? 'bg-amber-500/10 border-[#d4af37]'
                          : 'bg-white dark:bg-[#14171f] border-slate-200 dark:border-white/10 hover:border-amber-500/40'
                      }`}
                    >
                      <img
                        src={bot.avatar}
                        alt={bot.name}
                        className="w-11 h-11 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-semibold text-slate-900 dark:text-[#f4f1ea] truncate">
                            {bot.name}
                          </span>
                          <span className="font-mono-tabular text-xs font-bold text-[#d4af37]">{bot.elo}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {bot.title} · {bot.style}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Opponent Summary & Launch */}
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4 h-fit">
            <div className="flex items-center gap-3.5">
              <img
                src={selectedBot.avatar}
                alt={selectedBot.name}
                className="w-16 h-16 rounded-xl object-cover border border-[#d4af37]/50"
              />
              <div>
                <p className="font-mono-tabular text-xs font-bold text-[#d4af37]">
                  {selectedBot.elo} Elo (Approx.)
                </p>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
                  {selectedBot.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{selectedBot.title}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedBot.tagline}
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-white/[0.03] p-3 rounded-lg border border-slate-200 dark:border-white/10">
              <div>
                <span className="text-slate-500">Style</span>
                <p className="font-medium text-slate-900 dark:text-slate-100">{selectedBot.style}</p>
              </div>
              <div>
                <span className="text-slate-500">Search Depth</span>
                <p className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                  Depth {selectedBot.depth} · Skill {selectedBot.skillLevel}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Aggression</span>
                <p className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                  {selectedBot.aggressiveness}%
                </p>
              </div>
              <div>
                <span className="text-slate-500">Think Time</span>
                <p className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                  {selectedBot.thinkTimeMs} ms
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Play As</span>
              <div className="grid grid-cols-3 gap-2">
                {(['w', 'random', 'b'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setHumanColor(side)}
                    className={`py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                      humanColor === side
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {side === 'w' ? 'White' : side === 'b' ? 'Black' : 'Random'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => launchBotGame(selectedBot)}
              className="w-full py-3 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-sm hover:bg-[#e5c158] transition-colors cursor-pointer"
            >
              Start Match vs {selectedBot.name}
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Rating labels are approximate calibrated Stockfish WASM difficulty presets, not official FIDE/human ratings.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: PASS & PLAY */}
      {tab === 'pass_and_play' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
              White Player
            </h2>
            <input
              type="text"
              value={ppWhiteName}
              onChange={(e) => setPpWhiteName(e.target.value)}
              placeholder="White player name"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-sm"
            />
            <div className="flex items-center gap-2">
              {AVATAR_CHOICES.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setPpWhiteAvatar(av)}
                  className={`w-10 h-10 rounded-lg overflow-hidden border-2 cursor-pointer ${
                    ppWhiteAvatar === av ? 'border-[#d4af37]' : 'border-transparent opacity-60'
                  }`}
                >
                  <img src={av} alt="White avatar" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
            <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
              White Time Control (Independent)
              <select
                value={ppWhiteTcId}
                onChange={(e) => setPpWhiteTcId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
              >
                {TIME_CONTROL_PRESETS.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
              Black Player
            </h2>
            <input
              type="text"
              value={ppBlackName}
              onChange={(e) => setPpBlackName(e.target.value)}
              placeholder="Black player name"
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-sm"
            />
            <div className="flex items-center gap-2">
              {AVATAR_CHOICES.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setPpBlackAvatar(av)}
                  className={`w-10 h-10 rounded-lg overflow-hidden border-2 cursor-pointer ${
                    ppBlackAvatar === av ? 'border-[#d4af37]' : 'border-transparent opacity-60'
                  }`}
                >
                  <img src={av} alt="Black avatar" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
            <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
              Black Time Control (Independent)
              <select
                value={ppBlackTcId}
                onChange={(e) => setPpBlackTcId(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
              >
                {TIME_CONTROL_PRESETS.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="lg:col-span-12 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Board Orientation:</span>
                {(['auto', 'fixed', 'manual'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPpOrientationMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      ppOrientationMode === m
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {m === 'auto' ? 'Auto Rotate' : m === 'fixed' ? 'Fixed Board' : 'Manual Rotate'}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ppAllowUndo}
                  onChange={(e) => setPpAllowUndo(e.target.checked)}
                  className="accent-amber-500"
                />
                Allow Undo / Redo moves
              </label>
            </div>

            <button
              type="button"
              onClick={launchPassAndPlay}
              className="px-6 py-2.5 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-sm hover:bg-[#e5c158] cursor-pointer"
            >
              Launch Pass & Play Match
            </button>
          </div>
        </div>
      )}

      {/* TAB 3 & 4: ONLINE & FRIEND MULTIPLAYER */}
      {(tab === 'online' || tab === 'friend') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Connection & Matchmaking */}
            <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {wsConnected ? (
                    <Wifi className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-rose-500" />
                  )}
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
                    {tab === 'friend' ? 'Play with a Friend' : 'Real-Time Multiplayer Lobby'}
                  </h2>
                </div>
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  {onlinePlayers.length} online · {queueSize} queued
                </span>
              </div>

              {onlineError && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs text-rose-400">
                  {onlineError}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                {tab === 'online' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineError(null);
                      if (isQueued) {
                        multiplayerClient.send({ type: 'leave_queue' });
                      } else {
                        multiplayerClient.send({
                          type: 'join_queue',
                          variant: 'standard',
                          timeControl: activeTimeControl,
                        });
                      }
                    }}
                    className={`px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      isQueued
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#d4af37] text-slate-950 hover:bg-[#e5c158]'
                    }`}
                  >
                    {isQueued ? 'Searching… Click to Cancel' : `Find Match (${activeTimeControl.label})`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOnlineError(null);
                    multiplayerClient.send({
                      type: 'create_room',
                      isPublic: tab === 'online',
                      variant: 'standard',
                      timeControl: activeTimeControl,
                      colorPref: 'random',
                      rated: tab === 'online',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white/10 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white/15 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tab === 'friend' ? 'Create Private Invite Room' : 'Host Public Match'}
                </button>
              </div>

              {createdRoomId && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs">
                  <span>
                    Room Code: <strong className="font-mono-tabular text-amber-500">{createdRoomId}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}?room=${createdRoomId}`);
                      setCopiedInvite(true);
                      window.setTimeout(() => setCopiedInvite(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-amber-500 hover:underline cursor-pointer"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedInvite ? 'Copied Link' : 'Copy Invite Link'}
                  </button>
                </div>
              )}

              {/* Join by Room Code */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter 6-character invite code (e.g. A7K92B)"
                  maxLength={8}
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs font-mono-tabular uppercase"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!joinCodeInput.trim()) return;
                    setOnlineError(null);
                    multiplayerClient.send({ type: 'join_room', roomId: joinCodeInput.trim() });
                  }}
                  className="px-4 py-2 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Join Room
                </button>
              </div>
            </div>

            {/* Public Rooms List */}
            <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
                  Open Public Tables & Live Games
                </h3>
                <button
                  type="button"
                  onClick={() => multiplayerClient.send({ type: 'get_lobby' })}
                  className="text-xs text-[#d4af37] hover:underline cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              {rooms.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No open public tables right now. Host a public match or share a private invite link with a friend.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10">
                  {rooms.map((rm) => (
                    <div key={rm.roomId} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-[#f4f1ea] truncate">
                          {rm.whiteName || 'Open Seat'} vs {rm.blackName || 'Open Seat'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {rm.roomId} · {rm.timeControl.label} · {rm.status} · {rm.spectatorCount} spectators
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rm.status === 'waiting' ? (
                          <button
                            type="button"
                            onClick={() => multiplayerClient.send({ type: 'join_room', roomId: rm.roomId })}
                            className="px-3 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
                          >
                            Join Game
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              multiplayerClient.send({ type: 'join_room', roomId: rm.roomId, asSpectator: true })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Spectate
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Connected Players Directory */}
          <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-3 h-fit">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
              Online Players Directory
            </h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Search connected players…"
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
              />
            </div>
            <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10 max-h-[360px] overflow-y-auto">
              {filteredOnlinePlayers.map((p) => (
                <div key={p.playerId} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <img src={p.avatar} alt={p.name} className="w-7 h-7 rounded-md object-cover shrink-0" />
                    <span className="font-medium text-slate-900 dark:text-[#f4f1ea] truncate">{p.name}</span>
                  </div>
                  <span className="font-mono-tabular text-slate-500 shrink-0">
                    {p.rating} · {p.inRoom ? 'In Game' : 'Lobby'}
                  </span>
                </div>
              ))}
              {filteredOnlinePlayers.length === 0 && (
                <p className="text-xs text-slate-500 py-3">No matching players online right now.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: TOURNAMENT ARENA */}
      {tab === 'tournament' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
              Host SB Chess Arena Event
            </h2>
            {tError && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                {tError}
              </p>
            )}
            <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
              Tournament Title
              <input
                type="text"
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Format
                <select
                  value={tFormat}
                  onChange={(e) => setTFormat(e.target.value as 'Swiss' | 'Round Robin' | 'Arena')}
                  className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="Arena">Arena</option>
                  <option value="Swiss">Swiss</option>
                  <option value="Round Robin">Round Robin</option>
                </select>
              </label>
              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Max Players
                <input
                  type="number"
                  min={2}
                  max={128}
                  value={tMaxPlayers}
                  onChange={(e) => setTMaxPlayers(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs font-mono-tabular"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={tBusy}
              onClick={handleCreateTournament}
              className="py-2.5 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-xs hover:bg-[#e5c158] disabled:opacity-50 cursor-pointer"
            >
              {tBusy ? 'Creating…' : `Create Tournament (${activeTimeControl.label})`}
            </button>
          </div>

          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
                Active & Upcoming Tournaments
              </h2>
              <button
                type="button"
                onClick={refreshTournaments}
                className="text-xs text-[#d4af37] hover:underline cursor-pointer"
              >
                Refresh
              </button>
            </div>

            {!auth.currentUser ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sign in with Google to browse, join, and create cloud-synced community tournaments, or challenge a live Arena match room immediately.
              </p>
            ) : tournaments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No tournaments created yet. Create the first SB Chess Arena event on the left.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-slate-200 dark:divide-white/10">
                {tournaments.map((tr) => (
                  <div key={tr.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#f4f1ea]">{tr.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {tr.format} · {tr.timeControl} · {tr.playerCount}/{tr.maxPlayers} players · {tr.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenTournamentStandings(tr)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 text-xs font-medium cursor-pointer"
                      >
                        Standings
                      </button>
                      {tr.status === 'open' && (
                        <button
                          type="button"
                          disabled={tBusy}
                          onClick={() => handleJoinTournament(tr)}
                          className="px-3 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
                        >
                          Join
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedTournament && (
              <div className="pt-3 border-t border-slate-200 dark:border-white/10">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Standings — {selectedTournament.title}
                </h3>
                {participants.length === 0 ? (
                  <p className="text-xs text-slate-500">No participants registered yet.</p>
                ) : (
                  <div className="flex flex-col gap-1">
                    {participants.map((pt, idx) => (
                      <div key={pt.uid} className="flex items-center justify-between text-xs py-1">
                        <span>
                          {idx + 1}. {pt.username} ({pt.rating})
                        </span>
                        <span className="font-mono-tabular font-semibold text-[#d4af37]">{pt.score} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: CHESS960 & VARIANTS */}
      {tab === 'variants' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(Object.keys(VARIANT_INFO) as ChessVariant[]).map((vKey) => {
              const info = VARIANT_INFO[vKey];
              const active = selectedVariant === vKey;
              return (
                <button
                  key={vKey}
                  type="button"
                  onClick={() => setSelectedVariant(vKey)}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-amber-500/10 border-[#d4af37]'
                      : 'bg-white dark:bg-[#14171f] border-slate-200 dark:border-white/10 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
                      {info.name}
                    </h3>
                    {active && <Sparkles className="w-4 h-4 text-[#d4af37]" />}
                  </div>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-1">{info.summary}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {info.rules}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4 h-fit">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
              {VARIANT_INFO[selectedVariant].name}
            </h3>

            {selectedVariant === 'chess960' && (
              <div className="flex flex-col gap-2 p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between text-xs">
                  <span>Position ID (0–959)</span>
                  <button
                    type="button"
                    onClick={() => setChess960Index(Math.floor(Math.random() * 960))}
                    className="text-[#d4af37] hover:underline cursor-pointer"
                  >
                    Randomize
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  max={959}
                  value={chess960Index}
                  onChange={(e) => setChess960Index(Math.max(0, Math.min(959, Number(e.target.value) || 0)))}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 font-mono-tabular text-xs"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Match Format</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['computer', 'vs Computer'],
                    ['pass_and_play', 'Pass & Play'],
                    ['analysis', 'Analysis'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setVariantMode(m)}
                    className={`py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                      variantMode === m
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={launchVariantGame}
              className="w-full py-3 rounded-xl bg-[#d4af37] text-slate-950 font-semibold text-sm hover:bg-[#e5c158] cursor-pointer"
            >
              Launch {VARIANT_INFO[selectedVariant].shortName}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

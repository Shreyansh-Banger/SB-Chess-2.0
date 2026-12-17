import React, { Component, useCallback, useEffect, useState } from 'react';
import { Settings as SettingsIcon, User as UserIcon } from 'lucide-react';
import type {
  AppSettings,
  OpeningEntry,
  PlayerStatsProfile,
  PuzzleItem,
  SavedGameRecord,
} from './chess/types';
import { BOT_PROFILES } from './chess/botProfiles';
import { TIME_CONTROL_PRESETS } from './chess/timeControls';
import { importPgnOrFen } from './chess/variantEngine';
import { soundFX } from './chess/soundEffects';
import { t } from './lib/i18n';
import {
  clearAutosavedGame,
  createDefaultProfile,
  DEFAULT_SETTINGS,
  deleteCloudSavedGame,
  ensureCloudUserDocs,
  loadAutosavedGame,
  loadCloudPublicProfile,
  loadCloudSavedGames,
  loadLocalProfile,
  loadLocalSavedGames,
  loadSettings,
  recordMatchToCloud,
  saveLocalProfile,
  saveLocalSavedGames,
  saveSettings,
  syncSavedGameToCloud,
  type AutosavedGame,
} from './lib/storage';
import { auth, onAuthStateChanged, testFirestoreConnection } from './lib/firebase';
import { multiplayerClient } from './lib/multiplayerClient';
import { BrandLogo, SplashScreen } from './components/BrandLogo';
import { GameWorkspace, type WorkspaceConfig } from './components/GameWorkspace';
import { AuthModal } from './components/AuthModal';
import { DashboardView, type AppSection, type PlayTab } from './views/DashboardView';
import { PlaySetupView } from './views/PlaySetupView';
import { PuzzlesAcademyView } from './views/PuzzlesAcademyView';
import { OpeningExplorerView } from './views/OpeningExplorerView';
import { GameLibraryView } from './views/GameLibraryView';
import { ProfileView } from './views/ProfileView';
import { SettingsView } from './views/SettingsView';

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0c0e12] text-[#f4f1ea] flex flex-col items-center justify-center p-6 text-center gap-3">
          <BrandLogo variant="main" size={44} />
          <h1 className="font-display text-2xl font-semibold">SB Chess recovered from a display error</h1>
          <p className="text-xs text-slate-400 max-w-md">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
          >
            Reload SB Chess
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [showSplash, setShowSplash] = useState(true);
  const [profile, setProfile] = useState<PlayerStatsProfile>(() => loadLocalProfile());
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(() => loadLocalSavedGames());
  const [autosave, setAutosave] = useState<AutosavedGame | null>(() => loadAutosavedGame());

  const [section, setSection] = useState<AppSection>('dashboard');
  const [playTab, setPlayTab] = useState<PlayTab>('computer');
  const [academyTab, setAcademyTab] = useState<'solve' | 'learn' | 'practice'>('solve');
  const [selectedPuzzle, setSelectedPuzzle] = useState<PuzzleItem | null>(null);
  const [selectedOpening, setSelectedOpening] = useState<OpeningEntry | null>(null);
  const [workspaceConfig, setWorkspaceConfig] = useState<WorkspaceConfig | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const labels = t(settings.language);

  // Sync theme classes, reduced motion, and sound engine
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('dark', 'theme-emerald', 'theme-blue', 'theme-gold', 'reduced-motion');
    if (settings.theme !== 'light') {
      html.classList.add('dark');
    }
    if (settings.theme === 'emerald') html.classList.add('theme-emerald');
    if (settings.theme === 'blue') html.classList.add('theme-blue');
    if (settings.theme === 'gold') html.classList.add('theme-gold');
    if (settings.reducedMotion) html.classList.add('reduced-motion');

    soundFX.enabled = settings.soundEnabled;
    soundFX.volume = settings.soundVolume;
    saveSettings(settings);
  }, [settings]);

  // Dynamic browser title per section
  useEffect(() => {
    const titleMap: Record<AppSection, string> = {
      dashboard: 'SB Chess',
      play:
        playTab === 'computer'
          ? 'SB Chess Engine Lab'
          : playTab === 'tournament'
            ? 'SB Chess Arena'
            : 'SB Chess',
      workspace: workspaceConfig?.mode === 'analysis' ? 'SB Chess Analysis' : 'SB Chess',
      puzzles: 'SB Chess Academy',
      openings: 'SB Chess Opening Explorer',
      library: 'SB Chess Game Library',
      profile: 'SB Chess Profile',
      settings: 'SB Chess Settings',
    };
    document.title = titleMap[section] || 'SB Chess';
  }, [section, playTab, workspaceConfig]);

  // Test Firestore connectivity & sync Firebase Auth state
  useEffect(() => {
    testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      const base = loadLocalProfile();
      const merged: PlayerStatsProfile = {
        ...base,
        uid: user.uid,
        username: user.displayName || base.username || 'Chess Player',
        avatar: user.photoURL || base.avatar,
        email: user.email,
        isGuest: false,
      };
      setProfile(merged);
      saveLocalProfile(merged);

      try {
        if (user.emailVerified) {
          await ensureCloudUserDocs(merged, settings.theme);
          const cloudPub = await loadCloudPublicProfile(user.uid);
          if (cloudPub) {
            const updated: PlayerStatsProfile = {
              ...merged,
              ...cloudPub,
              ratings: { ...merged.ratings, ...(cloudPub.ratings || {}) },
            };
            setProfile(updated);
            saveLocalProfile(updated);
          }
          const cloudGames = await loadCloudSavedGames();
          if (cloudGames.length > 0) {
            setSavedGames((prev) => {
              const byId = new Map<string, SavedGameRecord>();
              for (const g of prev) byId.set(g.id, g);
              for (const cg of cloudGames) byId.set(cg.id, cg);
              const next = Array.from(byId.values()).sort(
                (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
              );
              saveLocalSavedGames(next);
              return next;
            });
          }
        }
      } catch {
        // Firestore errors are already logged via handleFirestoreError
      }
    });

    return unsub;
  }, [settings.theme]);

  // Deep-link ?room=CODE handler for friend invites
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomCode = params.get('room')?.trim().toUpperCase();
    if (!roomCode) return;

    multiplayerClient.connect();
    multiplayerClient.identify({
      playerId: profile.uid,
      name: profile.username,
      rating: profile.ratings.rapid,
      avatar: profile.avatar,
    });

    const unsub = multiplayerClient.onEvent((ev) => {
      if (ev.type === 'connected') {
        multiplayerClient.send({ type: 'join_room', roomId: roomCode });
      } else if (ev.type === 'room_joined') {
        setWorkspaceConfig({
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
        setSection('workspace');
        window.history.replaceState({}, '', window.location.pathname);
      }
    });

    const timer = window.setTimeout(() => {
      if (multiplayerClient.isConnected) {
        multiplayerClient.send({ type: 'join_room', roomId: roomCode });
      }
    }, 600);

    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, [profile.uid, profile.username, profile.ratings.rapid, profile.avatar]);

  const handleSaveGame = useCallback(
    async (input: Omit<SavedGameRecord, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const record: SavedGameRecord = {
        ...input,
        id: `game_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      try {
        const synced = await syncSavedGameToCloud(record, profile, settings.theme);
        if (synced) record.syncedToCloud = true;
      } catch {
        // local save still succeeds
      }
      setSavedGames((prev) => {
        const next = [record, ...prev];
        saveLocalSavedGames(next);
        return next;
      });
    },
    [profile, settings.theme],
  );

  const handleDeleteGame = useCallback(async (id: string) => {
    setSavedGames((prev) => {
      const next = prev.filter((g) => g.id !== id);
      saveLocalSavedGames(next);
      return next;
    });
    try {
      await deleteCloudSavedGame(id);
    } catch {
      // ignore
    }
  }, []);

  const handleGameCompleted = useCallback(
    (info: {
      result: '1-0' | '0-1' | '1/2-1/2';
      termination: string;
      pgn: string;
      mode: WorkspaceConfig['mode'];
      timeCategory: 'unlimited' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'custom';
      humanWon: boolean | null;
      openingName: string;
      eco: string;
      accuracy?: number;
    }) => {
      clearAutosavedGame();
      setAutosave(null);

      setProfile((prev) => {
        const cat =
          info.timeCategory === 'bullet' ||
          info.timeCategory === 'blitz' ||
          info.timeCategory === 'rapid' ||
          info.timeCategory === 'classical'
            ? info.timeCategory
            : 'rapid';

        const delta = info.humanWon === true ? 14 : info.humanWon === false ? -11 : 1;
        const newCatRating = Math.max(200, Math.min(3500, prev.ratings[cat] + delta));
        const nextRatings = {
          ...prev.ratings,
          [cat]: newCatRating,
        };
        nextRatings.overall = Math.round(
          (nextRatings.bullet + nextRatings.blitz + nextRatings.rapid + nextRatings.classical) / 4,
        );

        const nextStreak = info.humanWon === true ? prev.currentStreak + 1 : 0;
        const nextBest = Math.max(prev.bestRating, nextRatings.overall, newCatRating);

        // Update favorite openings
        const favs = [...prev.favoriteOpenings];
        const idx = favs.findIndex((f) => f.eco === info.eco && f.name === info.openingName);
        if (idx >= 0) {
          const cur = favs[idx];
          const gCount = cur.games + 1;
          const wins = Math.round((cur.winRate / 100) * cur.games) + (info.humanWon === true ? 1 : 0);
          favs[idx] = { ...cur, games: gCount, winRate: Math.round((wins / gCount) * 100) };
        } else if (info.openingName) {
          favs.unshift({
            eco: info.eco,
            name: info.openingName,
            games: 1,
            winRate: info.humanWon === true ? 100 : 0,
          });
        }

        const nextAchievements = prev.achievements.map((a) => {
          if (a.id === 'first-game') return { ...a, unlocked: true };
          if (a.id === 'first-win' && info.humanWon === true) return { ...a, unlocked: true };
          if (a.id === 'streak-5' && nextStreak >= 3) return { ...a, unlocked: true };
          if (a.id === 'variant-master' && workspaceConfig && workspaceConfig.variant !== 'standard') {
            return { ...a, unlocked: true };
          }
          return a;
        });

        const updated: PlayerStatsProfile = {
          ...prev,
          ratings: nextRatings,
          gamesPlayed: prev.gamesPlayed + 1,
          wins: prev.wins + (info.humanWon === true ? 1 : 0),
          losses: prev.losses + (info.humanWon === false ? 1 : 0),
          draws: prev.draws + (info.humanWon === null ? 1 : 0),
          bestRating: nextBest,
          currentStreak: nextStreak,
          ratingHistory: [
            ...prev.ratingHistory.slice(-29),
            { date: new Date().toISOString().slice(0, 10), rating: nextRatings.overall },
          ],
          favoriteOpenings: favs.slice(0, 8),
          achievements: nextAchievements,
        };
        saveLocalProfile(updated);
        ensureCloudUserDocs(updated, settings.theme).catch(() => {});
        return updated;
      });

      if (auth.currentUser?.emailVerified && workspaceConfig) {
        recordMatchToCloud({
          whiteUid: workspaceConfig.humanColor === 'b' ? 'opponent' : profile.uid,
          blackUid: workspaceConfig.humanColor === 'b' ? profile.uid : 'opponent',
          whiteName: workspaceConfig.whiteName,
          blackName: workspaceConfig.blackName,
          result: info.result,
          termination: info.termination,
          pgn: info.pgn,
          timeControl: workspaceConfig.whiteTimeControl.label,
          variant: workspaceConfig.variant,
          rated: info.mode === 'online',
        }).catch(() => {});
      }
    },
    [profile.uid, settings.theme, workspaceConfig],
  );

  const openAnalysisStudio = useCallback(() => {
    setWorkspaceConfig({
      mode: 'analysis',
      variant: 'standard',
      whiteName: 'White',
      blackName: 'Black',
      whiteTimeControl: TIME_CONTROL_PRESETS[0],
      blackTimeControl: TIME_CONTROL_PRESETS[0],
    });
    setSection('workspace');
  }, []);

  const handleQuickPlay = useCallback(() => {
    const bot = BOT_PROFILES[9]; // 1200 Elo Club Beginner
    setWorkspaceConfig({
      mode: 'computer',
      variant: 'standard',
      whiteName: profile.username,
      blackName: `${bot.name} (${bot.elo})`,
      whiteAvatar: profile.avatar,
      blackAvatar: bot.avatar,
      whiteRating: profile.ratings.rapid,
      blackRating: bot.elo,
      humanColor: 'w',
      bot,
      whiteTimeControl: TIME_CONTROL_PRESETS[8], // 10+0 Rapid
      blackTimeControl: TIME_CONTROL_PRESETS[8],
    });
    setSection('workspace');
  }, [profile]);

  const handleReplaySavedGame = useCallback((g: SavedGameRecord, asAnalysis = true) => {
    const parsed = importPgnOrFen(g.pgn || g.fen);
    setWorkspaceConfig({
      mode: asAnalysis ? 'analysis' : 'pass_and_play',
      variant: g.variant || 'standard',
      initialFen: parsed.initialFen,
      initialMoves: parsed.moves,
      whiteName: g.whitePlayer,
      blackName: g.blackPlayer,
      whiteTimeControl: TIME_CONTROL_PRESETS[0],
      blackTimeControl: TIME_CONTROL_PRESETS[0],
    });
    setSection('workspace');
  }, []);

  const handleResumeAutosave = useCallback(() => {
    if (!autosave) return;
    const parsed = importPgnOrFen(autosave.pgn || autosave.fen);
    setWorkspaceConfig({
      mode: 'pass_and_play',
      variant: (autosave.variant as WorkspaceConfig['variant']) || 'standard',
      initialFen: parsed.initialFen,
      initialMoves: parsed.moves,
      whiteName: profile.username,
      blackName: 'Opponent',
      whiteTimeControl: TIME_CONTROL_PRESETS[0],
      blackTimeControl: TIME_CONTROL_PRESETS[0],
      allowUndo: true,
    });
    setSection('workspace');
  }, [autosave, profile.username]);

  const isLightTheme = settings.theme === 'light';

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isLightTheme ? 'bg-[#f6f4ef] text-slate-900' : 'bg-[#0c0e12] text-[#f4f1ea]'
      }`}
    >
      {showSplash && (
        <SplashScreen reducedMotion={settings.reducedMotion} onComplete={() => setShowSplash(false)} />
      )}

      {/* 3-Zone Top Bar Contract: [BrandLogo] — [5 concise nav links] — [Settings & Primary Profile/Sign In CTA] */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isLightTheme
            ? 'bg-[#f6f4ef]/90 border-slate-200'
            : 'bg-[#0c0e12]/90 border-white/10'
        }`}
      >
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Left Zone: Brand */}
          <button
            type="button"
            onClick={() => setSection('dashboard')}
            className="cursor-pointer shrink-0"
            aria-label="SB Chess Home"
          >
            <BrandLogo variant={isLightTheme ? 'light' : 'main'} size={32} />
          </button>

          {/* Center Zone: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
            {(
              [
                ['play', labels.navPlay, () => { setPlayTab('computer'); setSection('play'); }],
                ['workspace', labels.navAnalyze, openAnalysisStudio],
                ['puzzles', labels.navPuzzles, () => { setAcademyTab('solve'); setSection('puzzles'); }],
                ['openings', labels.navOpenings, () => setSection('openings')],
                ['library', labels.navLibrary, () => setSection('library')],
              ] as const
            ).map(([id, label, handler]) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={handler}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#d4af37]/15 text-[#d4af37]'
                      : isLightTheme
                        ? 'text-slate-600 hover:text-slate-900 hover:bg-black/5'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right Zone: Settings + Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('settings')}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                section === 'settings'
                  ? 'text-[#d4af37] bg-[#d4af37]/15'
                  : 'text-slate-400 hover:text-amber-400 hover:bg-white/5'
              }`}
              aria-label={labels.settings}
              title={labels.settings}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => (profile.isGuest ? setAuthModalOpen(true) : setSection('profile'))}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold hover:bg-[#e5c158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5" />
              {profile.isGuest ? labels.signIn : profile.username}
            </button>
          </div>
        </div>

        {/* Mobile Bottom-Strip Nav inside header for small viewports */}
        <div className="flex md:hidden items-center justify-around border-t border-white/10 py-1.5 px-2 text-xs">
          <button type="button" onClick={() => setSection('dashboard')} className="px-2 py-1">
            Home
          </button>
          <button type="button" onClick={() => setSection('play')} className="px-2 py-1">
            {labels.navPlay}
          </button>
          <button type="button" onClick={openAnalysisStudio} className="px-2 py-1">
            {labels.navAnalyze}
          </button>
          <button type="button" onClick={() => setSection('puzzles')} className="px-2 py-1">
            {labels.navPuzzles}
          </button>
          <button type="button" onClick={() => setSection('library')} className="px-2 py-1">
            {labels.navLibrary}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {section === 'dashboard' && (
          <DashboardView
            profile={profile}
            settings={settings}
            savedGames={savedGames}
            autosave={autosave}
            onResumeAutosave={handleResumeAutosave}
            onDismissAutosave={() => {
              clearAutosavedGame();
              setAutosave(null);
            }}
            onQuickPlay={handleQuickPlay}
            onOpenPlayTab={(tab) => {
              setPlayTab(tab);
              setSection('play');
            }}
            onNavigate={(sec, subTab) => {
              if (sec === 'puzzles' && (subTab === 'solve' || subTab === 'learn' || subTab === 'practice')) {
                setAcademyTab(subTab);
              }
              setSection(sec);
            }}
            onOpenAnalysis={openAnalysisStudio}
            onOpenOpening={(op) => {
              setSelectedOpening(op);
              setSection('openings');
            }}
            onOpenPuzzle={(pz) => {
              setSelectedPuzzle(pz);
              setAcademyTab('solve');
              setSection('puzzles');
            }}
            onReplaySavedGame={(g) => handleReplaySavedGame(g, true)}
          />
        )}

        {section === 'play' && (
          <PlaySetupView
            initialTab={playTab}
            profile={profile}
            onStartWorkspace={(cfg) => {
              setWorkspaceConfig(cfg);
              setSection('workspace');
            }}
          />
        )}

        {section === 'workspace' && workspaceConfig && (
          <GameWorkspace
            config={workspaceConfig}
            settings={settings}
            onSaveGame={handleSaveGame}
            onGameCompleted={handleGameCompleted}
            onExit={() => setSection('dashboard')}
          />
        )}

        {section === 'puzzles' && (
          <PuzzlesAcademyView
            initialTab={academyTab}
            initialPuzzle={selectedPuzzle}
            settings={settings}
            onPuzzleSolvedCountChange={(solvedCount, streak, newRating) => {
              setProfile((prev) => {
                const updated: PlayerStatsProfile = {
                  ...prev,
                  ratings: { ...prev.ratings, puzzle: newRating },
                  achievements: prev.achievements.map((a) => {
                    if (a.id === 'tactician' && solvedCount >= 5) return { ...a, unlocked: true };
                    if (a.id === 'streak-5' && streak >= 3) return { ...a, unlocked: true };
                    return a;
                  }),
                };
                saveLocalProfile(updated);
                return updated;
              });
            }}
            onStartPracticeWorkspace={(cfg) => {
              setWorkspaceConfig(cfg);
              setSection('workspace');
            }}
          />
        )}

        {section === 'openings' && (
          <OpeningExplorerView
            initialOpening={selectedOpening}
            settings={settings}
            onLaunchWorkspace={(cfg) => {
              setWorkspaceConfig(cfg);
              setSection('workspace');
            }}
          />
        )}

        {section === 'library' && (
          <GameLibraryView
            savedGames={savedGames}
            onReplayGame={handleReplaySavedGame}
            onDeleteGame={handleDeleteGame}
            onImportGame={handleSaveGame}
            onSyncFromCloud={async () => {
              const cloud = await loadCloudSavedGames();
              setSavedGames((prev) => {
                const map = new Map<string, SavedGameRecord>();
                for (const g of prev) map.set(g.id, g);
                for (const cg of cloud) map.set(cg.id, cg);
                const merged = Array.from(map.values()).sort(
                  (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
                );
                saveLocalSavedGames(merged);
                return merged;
              });
            }}
          />
        )}

        {section === 'profile' && (
          <ProfileView
            profile={profile}
            savedGames={savedGames}
            onReplayGame={(g) => handleReplaySavedGame(g, true)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onUpdateProfileNameAndAvatar={(username, avatar) => {
              setProfile((prev) => {
                const next = { ...prev, username, avatar };
                saveLocalProfile(next);
                ensureCloudUserDocs(next, settings.theme).catch(() => {});
                return next;
              });
            }}
          />
        )}

        {section === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={setSettings}
            onResetDefaults={() => setSettings(DEFAULT_SETTINGS)}
          />
        )}
      </main>

      {/* Subtle Footer with Publisher Credit */}
      <footer
        className={`border-t py-4 px-6 text-xs flex flex-wrap items-center justify-between gap-2 ${
          isLightTheme ? 'border-slate-200 text-slate-500' : 'border-white/10 text-slate-500'
        }`}
      >
        <span>{labels.publishedBy} · {labels.tagline}</span>
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => setSection('profile')} className="hover:text-[#d4af37] cursor-pointer">
            {labels.profile}
          </button>
          <button type="button" onClick={() => setSection('settings')} className="hover:text-[#d4af37] cursor-pointer">
            {labels.settings}
          </button>
          <button type="button" onClick={() => setAuthModalOpen(true)} className="hover:text-[#d4af37] cursor-pointer">
            {profile.isGuest ? labels.signIn : 'Account'}
          </button>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUsername={profile.username}
        isGuest={profile.isGuest}
        onGuestNameSubmit={(name) => {
          setProfile((prev) => {
            const next = createDefaultProfile(prev.uid, name, prev.avatar, true);
            const merged = { ...prev, username: next.username };
            saveLocalProfile(merged);
            return merged;
          });
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}

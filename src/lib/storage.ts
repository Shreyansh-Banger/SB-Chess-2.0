import type { AppSettings, PlayerStatsProfile, SavedGameRecord } from '../chess/types';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from './firebase';

const SETTINGS_KEY = 'sb_chess_settings_v1';
const SAVED_GAMES_KEY = 'sb_chess_saved_games_v1';
const PROFILE_KEY = 'sb_chess_profile_v1';
const REPERTOIRE_KEY = 'sb_chess_repertoire_v1';
const PUZZLE_PROGRESS_KEY = 'sb_chess_puzzle_stats_v1';
const AUTOSAVE_KEY = 'sb_chess_autosave';

export interface RepertoireLine {
  id: string;
  color: 'w' | 'b';
  eco: string;
  name: string;
  moves: string[];
  fen: string;
  notes: string;
  createdAt: string;
}

export interface PuzzleProgress {
  solvedIds: string[];
  streak: number;
  bestStreak: number;
  bestRushScore: number;
  puzzleRating: number;
}

export interface AutosavedGame {
  pgn: string;
  fen: string;
  variant: string;
  mode: string;
  updatedAt: string;
}

export interface CloudTournament {
  id: string;
  creatorId: string;
  title: string;
  format: 'Swiss' | 'Round Robin' | 'Arena';
  timeControl: string;
  status: 'open' | 'active' | 'completed';
  maxPlayers: number;
  playerCount: number;
  createdAt: string;
}

export interface CloudTournamentParticipant {
  uid: string;
  username: string;
  rating: number;
  score: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  boardTheme: 'wood',
  customLightSquare: '#ebd9b4',
  customDarkSquare: '#8e6242',
  pieceStyle: 'staunton',
  showCoordinates: true,
  highContrast: false,
  colorblindIndicators: false,
  showLegalMoves: true,
  showMoveTrails: true,
  soundEnabled: true,
  soundVolume: 0.7,
  animationSpeed: 'normal',
  reducedMotion: false,
  boardSize: 'standard',
  pieceScale: 0.94,
  language: 'en',
  notationStyle: 'san',
  keyboardNav: true,
};

export function createDefaultProfile(uid?: string, username?: string, avatar?: string, isGuest = true): PlayerStatsProfile {
  const safeId = uid || `guest_${Math.random().toString(36).slice(2, 10)}`;
  const today = new Date().toISOString().slice(0, 10);
  return {
    uid: safeId,
    username: username || 'Club Player',
    avatar: avatar || '/src/assets/images/bot_club_portrait_1797520300054.jpg',
    isGuest,
    email: null,
    ratings: {
      overall: 1200,
      bullet: 1200,
      blitz: 1200,
      rapid: 1200,
      classical: 1200,
      puzzle: 1200,
    },
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    bestRating: 1200,
    currentStreak: 0,
    averageAccuracy: 0,
    ratingHistory: [{ date: today, rating: 1200 }],
    favoriteOpenings: [],
    achievements: [
      { id: 'first-game', title: 'First Encounter', description: 'Complete your first chess game on SB Chess.', unlocked: false },
      { id: 'first-win', title: 'Opening Victory', description: 'Score your first win against a computer or player.', unlocked: false },
      { id: 'tactician', title: 'Sharp Eye', description: 'Solve 5 tactical puzzles in SB Chess Academy.', unlocked: false },
      { id: 'analyst', title: 'Deep Thinker', description: 'Run a Stockfish 19 Game Review on a completed match.', unlocked: false },
      { id: 'variant-master', title: 'Variant Explorer', description: 'Play Chess960 or another chess variant.', unlocked: false },
      { id: 'streak-5', title: 'Unstoppable', description: 'Reach a 3-game winning or puzzle streak.', unlocked: false },
    ],
  };
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalProfile(): PlayerStatsProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      const fresh = createDefaultProfile();
      saveLocalProfile(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as PlayerStatsProfile;
    const fallback = createDefaultProfile(parsed.uid, parsed.username, parsed.avatar, parsed.isGuest);
    return {
      ...fallback,
      ...parsed,
      ratings: { ...fallback.ratings, ...(parsed.ratings || {}) },
      achievements: parsed.achievements?.length ? parsed.achievements : fallback.achievements,
      ratingHistory: parsed.ratingHistory?.length ? parsed.ratingHistory : fallback.ratingHistory,
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveLocalProfile(profile: PlayerStatsProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadLocalSavedGames(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_GAMES_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SavedGameRecord[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveLocalSavedGames(games: SavedGameRecord[]): void {
  try {
    localStorage.setItem(SAVED_GAMES_KEY, JSON.stringify(games));
  } catch {
    // ignore
  }
}

export function loadRepertoire(): RepertoireLine[] {
  try {
    const raw = localStorage.getItem(REPERTOIRE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as RepertoireLine[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveRepertoire(lines: RepertoireLine[]): void {
  try {
    localStorage.setItem(REPERTOIRE_KEY, JSON.stringify(lines));
  } catch {
    // ignore
  }
}

export function loadPuzzleProgress(): PuzzleProgress {
  try {
    const raw = localStorage.getItem(PUZZLE_PROGRESS_KEY);
    if (!raw) {
      return { solvedIds: [], streak: 0, bestStreak: 0, bestRushScore: 0, puzzleRating: 1200 };
    }
    return {
      solvedIds: [],
      streak: 0,
      bestStreak: 0,
      bestRushScore: 0,
      puzzleRating: 1200,
      ...JSON.parse(raw),
    };
  } catch {
    return { solvedIds: [], streak: 0, bestStreak: 0, bestRushScore: 0, puzzleRating: 1200 };
  }
}

export function savePuzzleProgress(progress: PuzzleProgress): void {
  try {
    localStorage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function loadAutosavedGame(): AutosavedGame | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AutosavedGame;
  } catch {
    return null;
  }
}

export function clearAutosavedGame(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore
  }
}

// ---------- Firebase Cloud Sync Helpers ----------

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function canWriteCloud(): boolean {
  const user = auth.currentUser;
  return Boolean(user && user.emailVerified);
}

export async function ensureCloudUserDocs(profile: PlayerStatsProfile, preferredTheme: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = sanitizeDocId(user.uid);
  const userPath = `users/${uid}`;
  const pubPath = `publicProfiles/${uid}`;
  const safeName = (profile.username || user.displayName || 'Player').trim().slice(0, 40) || 'Player';
  const finalName = safeName.length < 2 ? `${safeName}_` : safeName;
  const email = (user.email || 'player@sbchess.app').slice(0, 160);

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        email,
        displayName: finalName.slice(0, 60),
        preferredTheme: preferredTheme.slice(0, 32),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: finalName.slice(0, 60),
        preferredTheme: preferredTheme.slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  try {
    const pubRef = doc(db, 'publicProfiles', uid);
    const clampRating = (n: number) => Math.max(100, Math.min(4000, Math.round(n || 1200)));
    const payload = {
      uid,
      username: finalName,
      avatar: (profile.avatar || '').slice(0, 300),
      isPublic: true,
      bulletRating: clampRating(profile.ratings.bullet),
      blitzRating: clampRating(profile.ratings.blitz),
      rapidRating: clampRating(profile.ratings.rapid),
      classicalRating: clampRating(profile.ratings.classical),
      puzzleRating: clampRating(profile.ratings.puzzle),
      gamesPlayed: Math.max(0, Math.round(profile.gamesPlayed || 0)),
      wins: Math.max(0, Math.round(profile.wins || 0)),
      losses: Math.max(0, Math.round(profile.losses || 0)),
      draws: Math.max(0, Math.round(profile.draws || 0)),
      bestRating: clampRating(profile.bestRating || profile.ratings.overall),
      currentStreak: Math.max(0, Math.round(profile.currentStreak || 0)),
      averageAccuracy: Math.max(0, Math.min(100, Number(profile.averageAccuracy || 0))),
      updatedAt: serverTimestamp(),
    };
    const pubSnap = await getDoc(pubRef);
    if (!pubSnap.exists()) {
      await setDoc(pubRef, payload);
    } else {
      const { uid: _omit, ...updatable } = payload;
      await updateDoc(pubRef, updatable);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pubPath);
  }
}

export async function loadCloudPublicProfile(uid: string): Promise<Partial<PlayerStatsProfile> | null> {
  if (!auth.currentUser) return null;
  const safeUid = sanitizeDocId(uid);
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', safeUid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      username: d.username,
      avatar: d.avatar,
      gamesPlayed: d.gamesPlayed,
      wins: d.wins,
      losses: d.losses,
      draws: d.draws,
      bestRating: d.bestRating,
      currentStreak: d.currentStreak,
      averageAccuracy: d.averageAccuracy,
      ratings: {
        overall: Math.round((d.rapidRating + d.blitzRating) / 2),
        bullet: d.bulletRating,
        blitz: d.blitzRating,
        rapid: d.rapidRating,
        classical: d.classicalRating,
        puzzle: d.puzzleRating,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicProfiles/${safeUid}`);
  }
}

export async function syncSavedGameToCloud(game: SavedGameRecord, profile: PlayerStatsProfile, theme: string): Promise<boolean> {
  if (!canWriteCloud() || !auth.currentUser) return false;
  const uid = sanitizeDocId(auth.currentUser.uid);
  const gameId = sanitizeDocId(game.id);
  await ensureCloudUserDocs(profile, theme);

  const path = `users/${uid}/savedGames/${gameId}`;
  const cleanTags = (game.tags || [])
    .map((tag) => String(tag).trim().slice(0, 32))
    .filter(Boolean)
    .slice(0, 10);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: (game.title || 'Untitled Game').trim().slice(0, 120) || 'Untitled Game',
    whitePlayer: (game.whitePlayer || 'White').trim().slice(0, 60) || 'White',
    blackPlayer: (game.blackPlayer || 'Black').trim().slice(0, 60) || 'Black',
    result: ['1-0', '0-1', '1/2-1/2', '*'].includes(game.result) ? game.result : '*',
    pgn: (game.pgn || '').slice(0, 30000),
    fen: (game.fen || '').slice(0, 200),
    eco: (game.eco || 'A00').slice(0, 12),
    openingName: (game.openingName || 'Custom').slice(0, 100),
    timeControl: (game.timeControl || 'Unlimited').slice(0, 32),
    variant: (game.variant || 'standard').slice(0, 32),
    folder: (game.folder || 'My Games').slice(0, 48),
    tags: cleanTags,
    notes: (game.notes || '').slice(0, 2000),
    updatedAt: serverTimestamp(),
  };

  if (typeof game.whiteAccuracy === 'number' && game.whiteAccuracy >= 0 && game.whiteAccuracy <= 100) {
    payload.whiteAccuracy = game.whiteAccuracy;
  }
  if (typeof game.blackAccuracy === 'number' && game.blackAccuracy >= 0 && game.blackAccuracy <= 100) {
    payload.blackAccuracy = game.blackAccuracy;
  }

  try {
    const ref = doc(db, 'users', uid, 'savedGames', gameId);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: payload.title,
        result: payload.result,
        pgn: payload.pgn,
        fen: payload.fen,
        eco: payload.eco,
        openingName: payload.openingName,
        folder: payload.folder,
        tags: payload.tags,
        notes: payload.notes,
        ...(payload.whiteAccuracy !== undefined ? { whiteAccuracy: payload.whiteAccuracy } : {}),
        ...(payload.blackAccuracy !== undefined ? { blackAccuracy: payload.blackAccuracy } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadCloudSavedGames(): Promise<SavedGameRecord[]> {
  if (!auth.currentUser) return [];
  const uid = sanitizeDocId(auth.currentUser.uid);
  const path = `users/${uid}/savedGames`;
  try {
    const q = query(collection(db, 'users', uid, 'savedGames'), orderBy('updatedAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdIso = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString();
      const updatedIso = data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : createdIso;
      return {
        id: d.id,
        title: data.title,
        whitePlayer: data.whitePlayer,
        blackPlayer: data.blackPlayer,
        result: data.result,
        pgn: data.pgn,
        fen: data.fen,
        eco: data.eco || 'A00',
        openingName: data.openingName || 'Custom Game',
        timeControl: data.timeControl,
        variant: data.variant,
        folder: data.folder || 'My Games',
        tags: Array.isArray(data.tags) ? data.tags : [],
        notes: data.notes || '',
        whiteAccuracy: data.whiteAccuracy,
        blackAccuracy: data.blackAccuracy,
        createdAt: createdIso,
        updatedAt: updatedIso,
        syncedToCloud: true,
      } as SavedGameRecord;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCloudSavedGame(gameId: string): Promise<void> {
  if (!canWriteCloud() || !auth.currentUser) return;
  const uid = sanitizeDocId(auth.currentUser.uid);
  const safeId = sanitizeDocId(gameId);
  const path = `users/${uid}/savedGames/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedGames', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordMatchToCloud(params: {
  whiteUid: string;
  blackUid: string;
  whiteName: string;
  blackName: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  termination: string;
  pgn: string;
  timeControl: string;
  variant: string;
  rated: boolean;
}): Promise<void> {
  if (!canWriteCloud() || !auth.currentUser) return;
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `matches/${matchId}`;
  try {
    await setDoc(doc(db, 'matches', matchId), {
      whiteUid: params.whiteUid.slice(0, 128),
      blackUid: params.blackUid.slice(0, 128),
      whiteName: params.whiteName.slice(0, 60) || 'White',
      blackName: params.blackName.slice(0, 60) || 'Black',
      result: params.result,
      termination: (params.termination || 'Completed').slice(0, 48),
      pgn: params.pgn.slice(0, 30000),
      timeControl: params.timeControl.slice(0, 32),
      variant: params.variant.slice(0, 32),
      rated: Boolean(params.rated),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------- Cloud Tournaments ----------

export async function listCloudTournaments(): Promise<CloudTournament[]> {
  if (!auth.currentUser) return [];
  const path = 'tournaments';
  try {
    const q = query(collection(db, 'tournaments'), orderBy('createdAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        creatorId: data.creatorId,
        title: data.title,
        format: data.format,
        timeControl: data.timeControl,
        status: data.status,
        maxPlayers: data.maxPlayers,
        playerCount: data.playerCount,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      } as CloudTournament;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudTournament(input: {
  title: string;
  format: 'Swiss' | 'Round Robin' | 'Arena';
  timeControl: string;
  maxPlayers: number;
}): Promise<string | null> {
  if (!canWriteCloud() || !auth.currentUser) return null;
  const uid = sanitizeDocId(auth.currentUser.uid);
  const tid = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `tournaments/${tid}`;
  try {
    await setDoc(doc(db, 'tournaments', tid), {
      creatorId: uid,
      title: input.title.trim().slice(0, 80) || 'SB Chess Open',
      format: input.format,
      timeControl: input.timeControl.slice(0, 32),
      status: 'open',
      maxPlayers: Math.max(2, Math.min(128, Math.round(input.maxPlayers))),
      playerCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tid;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinCloudTournament(
  tournamentId: string,
  username: string,
  rating: number,
): Promise<void> {
  if (!canWriteCloud() || !auth.currentUser) return;
  const uid = sanitizeDocId(auth.currentUser.uid);
  const safeTid = sanitizeDocId(tournamentId);
  const path = `tournaments/${safeTid}/participants/${uid}`;
  const cleanName = (username.trim().slice(0, 40) || 'Player').padEnd(2, '_');

  try {
    await runTransaction(db, async (tx) => {
      const tRef = doc(db, 'tournaments', safeTid);
      const pRef = doc(db, 'tournaments', safeTid, 'participants', uid);
      const tSnap = await tx.get(tRef);
      if (!tSnap.exists()) throw new Error('Tournament does not exist');
      const pSnap = await tx.get(pRef);
      if (pSnap.exists()) return; // already registered

      const tData = tSnap.data();
      if (tData.status !== 'open') throw new Error('Tournament is no longer open');
      if (tData.playerCount >= tData.maxPlayers) throw new Error('Tournament is full');

      tx.set(pRef, {
        uid,
        username: cleanName,
        rating: Math.max(100, Math.min(4000, Math.round(rating || 1200))),
        score: 0,
        joinedAt: serverTimestamp(),
      });
      tx.update(tRef, {
        playerCount: tData.playerCount + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listTournamentParticipants(tournamentId: string): Promise<CloudTournamentParticipant[]> {
  if (!auth.currentUser) return [];
  const safeTid = sanitizeDocId(tournamentId);
  const path = `tournaments/${safeTid}/participants`;
  try {
    const snap = await getDocs(collection(db, 'tournaments', safeTid, 'participants'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: data.uid,
          username: data.username,
          rating: data.rating,
          score: data.score,
        };
      })
      .sort((a, b) => b.score - a.score || b.rating - a.rating);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

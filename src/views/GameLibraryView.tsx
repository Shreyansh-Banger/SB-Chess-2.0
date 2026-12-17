import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  Download,
  Folder,
  Microscope,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SavedGameRecord } from '../chess/types';
import { detectOpeningFromMoves } from '../chess/openings';
import { exportPgn, importPgnOrFen } from '../chess/variantEngine';
import { auth } from '../lib/firebase';

interface GameLibraryViewProps {
  savedGames: SavedGameRecord[];
  onReplayGame: (game: SavedGameRecord, asAnalysis: boolean) => void;
  onDeleteGame: (id: string) => Promise<void>;
  onImportGame: (game: Omit<SavedGameRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSyncFromCloud: () => Promise<void>;
}

export const GameLibraryView: React.FC<GameLibraryViewProps> = ({
  savedGames,
  onReplayGame,
  onDeleteGame,
  onImportGame,
  onSyncFromCloud,
}) => {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [resultFilter, setResultFilter] = useState<string>('All');
  const [showImport, setShowImport] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importPgnText, setImportPgnText] = useState('');
  const [importError, setImportError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const folders = useMemo(() => {
    const set = new Set<string>(['All', 'My Games']);
    for (const g of savedGames) {
      if (g.folder) set.add(g.folder);
    }
    return Array.from(set);
  }, [savedGames]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return savedGames.filter((g) => {
      if (folderFilter !== 'All' && g.folder !== folderFilter) return false;
      if (resultFilter !== 'All' && g.result !== resultFilter) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.whitePlayer.toLowerCase().includes(q) ||
        g.blackPlayer.toLowerCase().includes(q) ||
        g.openingName.toLowerCase().includes(q) ||
        g.eco.toLowerCase().includes(q) ||
        g.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [savedGames, search, folderFilter, resultFilter]);

  const handleImport = async () => {
    const parsed = importPgnOrFen(importPgnText);
    if (!parsed.ok) {
      setImportError(parsed.error || 'Could not parse PGN or FEN');
      return;
    }
    const white = parsed.headers.White || 'White';
    const black = parsed.headers.Black || 'Black';
    const resHeader = parsed.headers.Result;
    const result: '1-0' | '0-1' | '1/2-1/2' | '*' =
      resHeader === '1-0' || resHeader === '0-1' || resHeader === '1/2-1/2' ? resHeader : '*';
    const opening = detectOpeningFromMoves(parsed.moves.map((m) => m.san));
    const fen = parsed.moves.length > 0 ? parsed.moves[parsed.moves.length - 1].fenAfter : parsed.initialFen;
    const pgn = exportPgn({
      moves: parsed.moves,
      initialFen: parsed.initialFen,
      white,
      black,
      result,
      variant: 'standard',
    });

    await onImportGame({
      title: importTitle.trim() || `${white} vs ${black}`,
      whitePlayer: white,
      blackPlayer: black,
      result,
      pgn,
      fen,
      eco: opening?.eco || parsed.headers.ECO || 'A00',
      openingName: opening ? (opening.variation ? `${opening.name}: ${opening.variation}` : opening.name) : 'Imported Game',
      timeControl: parsed.headers.TimeControl || 'Imported',
      variant: 'standard',
      folder: 'Imported',
      tags: ['imported'],
      notes: '',
    });

    setShowImport(false);
    setImportPgnText('');
    setImportTitle('');
    setImportError('');
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    try {
      await onSyncFromCloud();
      setToast('Library synced with cloud.');
      window.setTimeout(() => setToast(null), 2200);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
            SB Chess Game Library
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Organize saved matches, filter by opening or opponent, export PGNs, and review with Stockfish 19.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {auth.currentUser && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleCloudSync}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 text-xs font-medium cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-500 ${syncing ? 'animate-spin' : ''}`} />
              Sync Cloud
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import PGN / FEN
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-400">
          {toast}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, player, opening, ECO, or tag…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 text-xs"
          />
        </div>

        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 text-xs"
        >
          {folders.map((f) => (
            <option key={f} value={f}>
              Folder: {f}
            </option>
          ))}
        </select>

        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 text-xs"
        >
          <option value="All">All Results</option>
          <option value="1-0">White Won (1-0)</option>
          <option value="0-1">Black Won (0-1)</option>
          <option value="1/2-1/2">Draws (1/2-1/2)</option>
          <option value="*">Unfinished (*)</option>
        </select>
      </div>

      {/* Games List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-10 text-center">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea]">
            No matching games found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Play a match or import a PGN file to populate your SB Chess Game Library.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((g) => (
            <div
              key={g.id}
              className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea] truncate">
                      {g.title}
                    </h3>
                    {g.syncedToCloud && <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {g.whitePlayer} vs {g.blackPlayer} ·{' '}
                    <span className="font-mono-tabular font-semibold text-[#d4af37]">{g.result}</span>
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                  {g.updatedAt.slice(0, 10)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Folder className="w-3 h-3" /> {g.folder}
                </span>
                <span>·</span>
                <span>
                  {g.eco} {g.openingName}
                </span>
                <span>·</span>
                <span>{g.timeControl}</span>
                {typeof g.whiteAccuracy === 'number' && (
                  <>
                    <span>·</span>
                    <span className="font-mono-tabular text-emerald-500">
                      Acc {g.whiteAccuracy}% / {g.blackAccuracy}%
                    </span>
                  </>
                )}
              </div>

              {g.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-1.5 rounded-lg line-clamp-2">
                  {g.notes}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onReplayGame(g, false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-xs font-medium cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Replay
                </button>
                <button
                  type="button"
                  onClick={() => onReplayGame(g, true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <Microscope className="w-3 h-3" /> Analyze
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(g.pgn);
                    setToast('PGN copied to clipboard.');
                    window.setTimeout(() => setToast(null), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 text-xs cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> PGN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([g.pgn], { type: 'application/x-chess-pgn' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${g.title.replace(/\s+/g, '-').toLowerCase()}.pgn`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 text-xs cursor-pointer"
                >
                  <Download className="w-3 h-3" /> .pgn
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteGame(g.id)}
                  className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                  aria-label="Delete saved game"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#151820] border border-white/15 p-5 flex flex-col gap-3 text-slate-100">
            <h3 className="font-display text-lg font-semibold">Import PGN or FEN to Library</h3>
            <input
              type="text"
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="Game title (optional)"
              className="px-3 py-2 rounded-lg bg-[#0d1016] border border-white/10 text-xs"
            />
            <textarea
              value={importPgnText}
              onChange={(e) => setImportPgnText(e.target.value)}
              rows={7}
              placeholder="Paste PGN moves or FEN string…"
              className="w-full px-3 py-2 rounded-lg bg-[#0d1016] border border-white/10 text-xs font-mono-tabular"
            />
            {importError && <p className="text-xs text-rose-400">{importError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="px-3 py-1.5 rounded-lg bg-white/5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImport}
                className="px-4 py-1.5 rounded-lg bg-[#d4af37] text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Save to Library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

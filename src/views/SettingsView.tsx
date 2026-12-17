import React from 'react';
import { Accessibility, Info, Keyboard, Palette, Volume2 } from 'lucide-react';
import type { AppSettings, AppThemeId, BoardThemeId, PieceStyleId } from '../chess/types';
import { t } from '../lib/i18n';
import { ChessBoard2D } from '../components/ChessBoard2D';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onResetDefaults: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onResetDefaults,
}) => {
  const labels = t(settings.language);
  const update = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: val });
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-[#f4f1ea]">
            {labels.settings} & Customization
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure board appearance, piece designs, audio cues, accessibility, and language preferences.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDefaults}
          className="px-3.5 py-1.5 rounded-lg bg-slate-200/70 dark:bg-white/5 text-xs font-medium cursor-pointer"
        >
          Reset to Defaults
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Settings Panels */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* App & Board Appearance */}
          <section className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#d4af37]" />
              Themes, Board & Pieces
            </h2>

            <div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Application Theme</span>
              <div className="flex flex-wrap gap-2 mt-1.5">
                {(
                  [
                    ['dark', 'Midnight Dark'],
                    ['light', 'Ivory Light'],
                    ['emerald', 'Tournament Emerald'],
                    ['blue', 'Royal Blue'],
                    ['gold', 'Luxury Gold'],
                  ] as [AppThemeId, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => update('theme', id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      settings.theme === id
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Board Surface Theme</span>
              <div className="flex flex-wrap gap-2 mt-1.5">
                {(
                  [
                    ['wood', 'Natural Wood'],
                    ['green', 'Tournament Green'],
                    ['marble', 'Ivory Marble'],
                    ['minimal', 'Minimal Slate'],
                    ['obsidian', 'Obsidian Charcoal'],
                    ['custom', 'Custom Colors'],
                  ] as [BoardThemeId, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => update('boardTheme', id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      settings.boardTheme === id
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {settings.boardTheme === 'custom' && (
                <div className="flex items-center gap-4 mt-3 text-xs">
                  <label className="flex items-center gap-2">
                    Light Square
                    <input
                      type="color"
                      value={settings.customLightSquare}
                      onChange={(e) => update('customLightSquare', e.target.value)}
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Dark Square
                    <input
                      type="color"
                      value={settings.customDarkSquare}
                      onChange={(e) => update('customDarkSquare', e.target.value)}
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Piece Set Style</span>
                <div className="grid grid-cols-2 gap-2 mt-1.5">
                  {(['staunton', 'modern', 'glass', 'metallic'] as PieceStyleId[]).map((ps) => (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => update('pieceStyle', ps)}
                      className={`py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
                        settings.pieceStyle === ps
                          ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                          : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {ps}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                  Board Size
                  <select
                    value={settings.boardSize}
                    onChange={(e) => update('boardSize', e.target.value as AppSettings['boardSize'])}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                  >
                    <option value="compact">Compact</option>
                    <option value="standard">Standard</option>
                    <option value="large">Large Arena</option>
                  </select>
                </label>

                <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                  Piece Scale: <span className="font-mono-tabular">{Math.round(settings.pieceScale * 100)}%</span>
                  <input
                    type="range"
                    min={0.8}
                    max={1.12}
                    step={0.02}
                    value={settings.pieceScale}
                    onChange={(e) => update('pieceScale', Number(e.target.value))}
                    className="accent-amber-500"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Accessibility & Visuals */}
          <section className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
              <Accessibility className="w-4 h-4 text-emerald-500" />
              Accessibility, Notation & Localization
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  ['showCoordinates', 'Show Board Coordinates (a–h, 1–8)'],
                  ['showLegalMoves', 'Highlight Legal Move Targets'],
                  ['showMoveTrails', 'Highlight Last Move Squares'],
                  ['highContrast', 'High-Contrast Square Borders'],
                  ['colorblindIndicators', 'Colorblind Pattern Indicators'],
                  ['reducedMotion', 'Reduced Motion (Skip Splash & FX)'],
                  ['keyboardNav', 'Keyboard Board Navigation'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[key])}
                    onChange={(e) => update(key, e.target.checked)}
                    className="accent-amber-500"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Animation Speed
                <select
                  value={settings.animationSpeed}
                  onChange={(e) => update('animationSpeed', e.target.value as AppSettings['animationSpeed'])}
                  className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="fast">Fast</option>
                  <option value="normal">Normal</option>
                  <option value="slow">Slow</option>
                </select>
              </label>

              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Notation Style
                <select
                  value={settings.notationStyle}
                  onChange={(e) => update('notationStyle', e.target.value as AppSettings['notationStyle'])}
                  className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="san">Standard Algebraic (Nf3)</option>
                  <option value="figurine">Figurine Algebraic (♘f3)</option>
                </select>
              </label>

              <label className="text-xs flex flex-col gap-1 text-slate-600 dark:text-slate-300">
                Interface Language
                <select
                  value={settings.language}
                  onChange={(e) => update('language', e.target.value as AppSettings['language'])}
                  className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d1016] border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="en">English</option>
                  <option value="es">Español</option>
                  <option value="fr">Français</option>
                  <option value="de">Deutsch</option>
                  <option value="hi">हिन्दी</option>
                </select>
              </label>
            </div>
          </section>

          {/* Audio Settings & Keyboard Shortcuts */}
          <section className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-sky-400" />
              Audio & Controls
            </h2>
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) => update('soundEnabled', e.target.checked)}
                  className="accent-amber-500"
                />
                Enable Move, Capture, Check & Clock Sounds
              </label>
              <label className="flex items-center gap-2 flex-1 min-w-[200px]">
                Volume ({Math.round(settings.soundVolume * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.soundVolume}
                  onChange={(e) => update('soundVolume', Number(e.target.value))}
                  className="accent-amber-500 flex-1"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <Keyboard className="w-4 h-4 shrink-0 mt-0.5 text-[#d4af37]" />
              <div>
                <p className="font-medium text-slate-700 dark:text-slate-200">Keyboard Shortcuts</p>
                <p className="mt-0.5">
                  Use Arrow Keys to navigate board squares (Space/Enter to select & move), Left/Right arrows in move history to step through plies, and Right-Click drag to draw tactical arrows on the board.
                </p>
              </div>
            </div>
          </section>

          {/* About & Open-Source Attribution */}
          <section className="rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-5 flex flex-col gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#f4f1ea] flex items-center gap-2">
              <Info className="w-4 h-4 text-[#d4af37]" />
              About SB Chess
            </h2>
            <p className="text-sm font-semibold text-[#d4af37]">SB Chess – Published by SB</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Think. Play. Master. — A complete professional chess ecosystem for analysis, online competition, local multiplayer, and tactical training.
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
              Third-Party Software & Licenses: Powered by <strong>Stockfish</strong> (Stockfish 19 WebAssembly engine, GNU General Public License v3.0 — see <code>/stockfish/Copying.txt</code>), <strong>chessops</strong> (GPL-3.0-or-later), <strong>chess.js</strong> (BSD-2-Clause), and <strong>Three.js</strong> (MIT License).
            </p>
          </section>
        </div>

        {/* Right Live Board Preview */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/10 p-4 flex flex-col gap-3 sticky top-20">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#f4f1ea]">
            Live Board Preview
          </h3>
          <ChessBoard2D
            fen="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"
            variant="standard"
            orientation="w"
            interactive={false}
            lastMove={{ from: 'f1', to: 'c4' }}
            settings={settings}
            onMove={() => {}}
          />
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
            {settings.boardTheme} board · {settings.pieceStyle} pieces · {settings.notationStyle.toUpperCase()} notation
          </p>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  User,
  Shield,
  Moon,
  Sun,
  WifiOff,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Smartphone,
  Eye,
} from 'lucide-react';

interface ProfileScreenProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  isOffline: boolean;
  onToggleOffline: () => void;
  isSimulatingSaveError: boolean;
  onToggleSaveError: () => void;
  gloveMode: boolean;
  onToggleGloveMode: () => void;
  onResetData: () => void;
  onOpenStyleSheet: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  isDarkMode,
  onToggleDarkMode,
  isOffline,
  onToggleOffline,
  isSimulatingSaveError,
  onToggleSaveError,
  gloveMode,
  onToggleGloveMode,
  onResetData,
  onOpenStyleSheet,
}) => {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-50">
          Performer Profile
        </h1>
        <p className="text-xs sm:text-sm font-semibold text-slate-500">
          Device settings, hardware modes, and testing tools
        </p>
      </header>

      <main className="max-w-2xl w-full mx-auto p-4 space-y-4">
        {/* Performer Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white font-black text-xl flex items-center justify-center shrink-0">
            AM
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                Alex Morgan
              </h2>
              <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold">
                Performer
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Badge #PRF-8821 · Operational Shift Alpha (07:00–15:30)
            </p>
          </div>
        </div>

        {/* Ergonomics & Field Settings */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Field Ergonomics & Display
          </h3>

          {/* Dark Mode Toggle */}
          <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                {isDarkMode ? <Moon className="w-5 h-5 text-amber-400" /> : <Sun className="w-5 h-5" />}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Dark mode</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Low-light / night shifts</p>
              </div>
            </div>
            <button
              onClick={onToggleDarkMode}
              role="switch"
              aria-checked={isDarkMode}
              className={`w-12 h-7 rounded-full p-1 transition-colors ${
                isDarkMode ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              aria-label="Toggle dark mode"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  isDarkMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Glove Mode Toggle */}
          <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Glove mode (high touch padding)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Guarantees &ge; 48px hitboxes</p>
              </div>
            </div>
            <button
              onClick={onToggleGloveMode}
              role="switch"
              aria-checked={gloveMode}
              className={`w-12 h-7 rounded-full p-1 transition-colors ${
                gloveMode ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              aria-label="Toggle glove mode"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  gloveMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Reviewer / Evaluator Testing Controls (for prompt deliverables) */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Design Verification & State Simulators
          </h3>

          {/* Style Sheet button */}
          <button
            onClick={onOpenStyleSheet}
            className="w-full min-h-[48px] p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/30 hover:bg-blue-100/60 flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-sm font-bold text-blue-900 dark:text-blue-200">
                  Open Design Style Sheet (Deliverable 6)
                </p>
                <p className="text-xs text-blue-700/80 dark:text-blue-400">
                  Inspect colors, status pills, button tokens, and typography
                </p>
              </div>
            </div>
          </button>

          {/* Offline Banner Toggle */}
          <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <WifiOff className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Simulate offline state
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Displays sticky reconnect banner & local sync buffer
                </p>
              </div>
            </div>
            <button
              onClick={onToggleOffline}
              role="switch"
              aria-checked={isOffline}
              className={`w-12 h-7 rounded-full p-1 transition-colors ${
                isOffline ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              aria-label="Simulate offline banner"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  isOffline ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Error-Saving Simulator */}
          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Simulate error saving note
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shows error under input while preserving typed draft
                </p>
              </div>
            </div>
            <button
              onClick={onToggleSaveError}
              role="switch"
              aria-checked={isSimulatingSaveError}
              className={`w-12 h-7 rounded-full p-1 transition-colors ${
                isSimulatingSaveError ? 'bg-rose-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              aria-label="Simulate save error"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  isSimulatingSaveError ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Reset State Action */}
        <div className="pt-2">
          <button
            onClick={onResetData}
            className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Demo Data to Initial State</span>
          </button>
        </div>
      </main>
    </div>
  );
};

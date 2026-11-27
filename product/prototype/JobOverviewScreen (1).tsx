import React from 'react';
import { X, CheckCircle2, PlayCircle, AlertOctagon, Circle, FastForward, Smartphone, Sparkles } from 'lucide-react';
import { StatusPill } from './StatusPill';

interface StyleSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StyleSheetModal: React.FC<StyleSheetModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stylesheet-title"
    >
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-7 max-h-[90vh] overflow-y-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 id="stylesheet-title" className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                Design System Style Sheet
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Core design tokens & specs for the mobile execution interface
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close style sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Status Colors & Pills */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              1. Status System (5 Fixed States)
            </h3>
            <span className="text-xs text-slate-500">Color + Icon + Word (never color alone)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Initial State</span>
              <StatusPill status="not_started" size="md" />
            </div>
            <div className="p-3 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">Active Work</span>
              <StatusPill status="in_progress" size="md" />
            </div>
            <div className="p-3 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">Halted / Issue</span>
              <StatusPill status="blocked" size="md" />
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Verified Finished</span>
              <StatusPill status="done" size="md" />
            </div>
            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-700/50 flex items-center justify-between sm:col-span-2">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Bypassed / Override</span>
              <StatusPill status="skipped" size="md" />
            </div>
          </div>
        </div>

        {/* 2. Typographic Scale */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              2. Typographic Scale (High Contrast & Outdoor Legibility)
            </h3>
            <span className="text-xs text-slate-500">Plus Jakarta Sans</span>
          </div>

          <div className="space-y-2 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/50">
            <div className="pb-2 border-b border-slate-200 dark:border-slate-700/50 flex items-baseline justify-between">
              <div>
                <span className="text-xs uppercase font-bold text-blue-600 dark:text-blue-400">Instruction Text (18–20 pt)</span>
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  Verify intake manifest and inspect physical security seals.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 shrink-0 ml-2">text-lg / 18-20pt</span>
            </div>

            <div className="py-2 border-b border-slate-200 dark:border-slate-700/50 flex items-baseline justify-between">
              <div>
                <span className="text-xs uppercase font-bold text-emerald-600 dark:text-emerald-400">Done When Text (15–16 pt)</span>
                <p className="text-base text-slate-800 dark:text-slate-200 mt-0.5">
                  All tamper seals confirmed intact and serial numbers match the intake docket.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 shrink-0 ml-2">text-base / 15-16pt</span>
            </div>

            <div className="pt-2 flex items-baseline justify-between">
              <div>
                <span className="text-xs uppercase font-bold text-slate-500">Metadata & Stage Labels (12–13 pt)</span>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Expected: 15 min · Stage: Staging & Preparation · Came from #1031
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 shrink-0 ml-2">text-xs / 12-13pt</span>
            </div>
          </div>
        </div>

        {/* 3. Action Buttons & Touch Targets */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              3. Buttons & Touch Hitboxes (Min 44×44 pt Target)
            </h3>
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5" /> One-handed touch
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Primary Execution Action</span>
              <button
                type="button"
                className="w-full min-h-[48px] px-4 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20 flex items-center justify-center gap-2"
              >
                <PlayCircle className="w-5 h-5" />
                <span>Mark done</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Unblock / Resume Action</span>
              <button
                type="button"
                className="w-full min-h-[48px] px-4 rounded-xl font-bold text-sm bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center gap-2"
              >
                <PlayCircle className="w-5 h-5" />
                <span>Unblock / Resume</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Secondary Exception (Blocked)</span>
              <button
                type="button"
                className="w-full min-h-[44px] px-4 rounded-xl font-semibold text-sm border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-rose-50/60 dark:bg-rose-950/30 flex items-center justify-center gap-2"
              >
                <AlertOctagon className="w-4 h-4" />
                <span>Blocked</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Secondary Exception (Skip)</span>
              <button
                type="button"
                className="w-full min-h-[44px] px-4 rounded-xl font-semibold text-sm border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 flex items-center justify-center gap-2"
              >
                <FastForward className="w-4 h-4" />
                <span>Skip</span>
              </button>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40">
            <span className="text-xs font-bold text-amber-900 dark:text-amber-200 block mb-1">
              Disabled Finish Button with Hint State:
            </span>
            <button
              disabled
              className="w-full min-h-[48px] rounded-xl font-bold text-sm bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed flex items-center justify-center"
            >
              Finish job
            </button>
            <p className="text-center text-xs text-amber-700 dark:text-amber-300 font-medium mt-1.5">
              Finish or skip the remaining steps first.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-2">
          <button
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold text-sm transition-colors"
          >
            Done Reviewing Style Sheet
          </button>
        </div>
      </div>
    </div>
  );
};

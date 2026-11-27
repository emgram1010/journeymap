import React, { useState } from 'react';
import { X, MessageSquarePlus, Camera, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Job } from '../types';

interface QuickActionSheetProps {
  isOpen: boolean;
  activeJob: Job | null;
  onClose: () => void;
  onAddNote: (jobId: string, text: string) => void;
  onReportProblem: (jobId: string, issue: string) => void;
}

export const QuickActionSheet: React.FC<QuickActionSheetProps> = ({
  isOpen,
  activeJob,
  onClose,
  onAddNote,
  onReportProblem,
}) => {
  const [mode, setMode] = useState<'menu' | 'note' | 'photo' | 'report'>('menu');
  const [textInput, setTextInput] = useState('');
  const [submittedFeedback, setSubmittedFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleReset = () => {
    setMode('menu');
    setTextInput('');
    setSubmittedFeedback(null);
    onClose();
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || !activeJob) return;
    onAddNote(activeJob.id, textInput.trim());
    setSubmittedFeedback('Note recorded successfully');
    setTimeout(() => {
      handleReset();
    }, 1200);
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || !activeJob) return;
    onReportProblem(activeJob.id, textInput.trim());
    setSubmittedFeedback('Problem report logged to supervisor');
    setTimeout(() => {
      handleReset();
    }, 1200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-action-title"
    >
      <div className="absolute inset-0" onClick={handleReset} aria-hidden="true" />

      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 z-10 animate-in slide-in-from-bottom duration-200">
        <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 id="quick-action-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              Quick Actions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeJob ? activeJob.title : 'No active job currently selected'}
            </p>
          </div>
          <button
            onClick={handleReset}
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close quick actions"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedFeedback ? (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 animate-in zoom-in" />
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{submittedFeedback}</p>
          </div>
        ) : mode === 'menu' ? (
          <div className="py-4 space-y-2.5">
            <button
              onClick={() => setMode('note')}
              disabled={!activeJob}
              className="w-full min-h-[56px] p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400 flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Add note</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Attach free-text note to this job</p>
              </div>
            </button>

            <button
              onClick={() => setMode('photo')}
              disabled={!activeJob}
              className="w-full min-h-[56px] p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Add photo</p>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold px-1.5 py-0.5 rounded">
                    Planned feature
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Capture visual audit record</p>
              </div>
            </button>

            <button
              onClick={() => setMode('report')}
              disabled={!activeJob}
              className="w-full min-h-[56px] p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Report a problem</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Flag an impediment to the scheduler</p>
              </div>
            </button>
          </div>
        ) : mode === 'photo' ? (
          <div className="py-4 space-y-4 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 flex items-center justify-center">
              <Camera className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Photo Capture — Upcoming</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                Photo verification and sign-off attachment will be activated in the next phase rollout for performer devices.
              </p>
            </div>
            <button
              onClick={() => setMode('menu')}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold text-sm"
            >
              Back to quick actions
            </button>
          </div>
        ) : (
          <form onSubmit={mode === 'note' ? handleSubmitNote : handleSubmitReport} className="py-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {mode === 'note' ? 'Enter note details:' : 'Describe the problem:'}
            </label>
            <textarea
              rows={3}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                mode === 'note'
                  ? 'e.g. Completed initial inspection, ready for next team pass...'
                  : 'e.g. Missing component documentation for step 2...'
              }
              className="w-full p-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-100"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('menu')}
                className="w-1/3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm text-slate-700 dark:text-slate-300"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="w-2/3 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm disabled:opacity-50"
              >
                Save & send
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

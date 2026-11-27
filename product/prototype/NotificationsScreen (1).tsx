import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertOctagon,
  FastForward,
  PlayCircle,
  MessageSquare,
  AlertCircle,
  Send,
  ArrowRight,
  Sun,
  Moon,
  RotateCcw,
} from 'lucide-react';
import { Job, Step, Note, JobStatus } from '../types';
import { StatusPill } from './StatusPill';
import { ReasonSheet } from './ReasonSheet';

interface StepExecutionScreenProps {
  job: Job;
  step: Step;
  onBackToJob: () => void;
  onUpdateStepStatus: (
    stepId: string,
    status: JobStatus,
    reason?: string
  ) => void;
  onAddNote: (stepId: string, text: string) => Promise<boolean>;
  onGoToNextStep: () => void;
  hasNextStep: boolean;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  simulateSaveError?: boolean;
}

export const StepExecutionScreen: React.FC<StepExecutionScreenProps> = ({
  job,
  step,
  onBackToJob,
  onUpdateStepStatus,
  onAddNote,
  onGoToNextStep,
  hasNextStep,
  isDarkMode,
  onToggleDarkMode,
  simulateSaveError = false,
}) => {
  // Live ticking timer for elapsed seconds if in_progress
  const [elapsedSecs, setElapsedSecs] = useState<number>(step.elapsedSeconds);
  const [reasonSheetType, setReasonSheetType] = useState<'blocked' | 'skip' | null>(null);

  // Note form state with error preservation
  const [noteText, setNoteText] = useState<string>('');
  const [noteSaveError, setNoteSaveError] = useState<string | null>(null);
  const [isSavingNote, setIsSavingNote] = useState<boolean>(false);
  const [justCompleted, setJustCompleted] = useState<boolean>(false);

  // Sync elapsed seconds if step changes
  useEffect(() => {
    setElapsedSecs(step.elapsedSeconds);
  }, [step.id, step.elapsedSeconds]);

  // Live timer tick when status is 'in_progress'
  useEffect(() => {
    if (step.status !== 'in_progress') return;

    const timer = setInterval(() => {
      setElapsedSecs((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [step.status]);

  const expectedSecs = step.expectedMinutes * 60;
  const isOvertime = elapsedSecs > expectedSecs;

  const formatElapsed = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins} min${secs > 0 ? ` ${secs}s` : ''}`;
  };

  const handlePrimaryAction = () => {
    if (step.status === 'not_started') {
      onUpdateStepStatus(step.id, 'in_progress');
    } else if (step.status === 'in_progress') {
      onUpdateStepStatus(step.id, 'done');
      setJustCompleted(true);
    } else if (step.status === 'blocked') {
      onUpdateStepStatus(step.id, 'in_progress');
    } else if (step.status === 'done' && hasNextStep) {
      onGoToNextStep();
    }
  };

  const handleAddNoteSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!noteText.trim()) return;

    setIsSavingNote(true);
    setNoteSaveError(null);

    try {
      if (simulateSaveError) {
        // Intentionally simulate an error as requested in the design spec
        await new Promise((res) => setTimeout(res, 400));
        throw new Error('Connection timed out. Changes saved locally.');
      }

      const success = await onAddNote(step.id, noteText.trim());
      if (success) {
        setNoteText('');
        setNoteSaveError(null);
      } else {
        setNoteSaveError('Could not save note to server. Please try again.');
      }
    } catch (err: any) {
      // KEEP THE USER'S TYPING, show short red message, and a Try again button
      setNoteSaveError(err.message || 'Could not save note. Check connection.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const totalSteps = job.steps.length;

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors pb-24">
      {/* 1. Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
        <button
          onClick={onBackToJob}
          className="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center gap-1.5 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm transition-colors"
          aria-label="Back to Job overview"
        >
          <ArrowLeft className="w-5 h-5 shrink-0" />
          <span className="hidden xs:inline">Job #{job.jobNumber}</span>
        </button>

        <div className="text-center">
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Step {step.position} of {totalSteps}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Dark mode switcher toggle for the Step Screen as requested */}
          <button
            onClick={onToggleDarkMode}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle dark mode for step screen"
            title="Toggle Dark Mode"
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
          <StatusPill status={step.status} size="sm" />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-2xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Stage Name & Large Instruction (18–20pt) */}
        <section aria-labelledby="stage-label" className="space-y-1.5">
          <span
            id="stage-label"
            className="text-xs sm:text-sm font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400"
          >
            {step.stageName}
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 leading-snug tracking-tight">
            {step.instruction}
          </h1>
        </section>

        {/* Highlighted Box: "Done when: <sentence>" */}
        <section
          aria-label="Completion criteria"
          className="p-4 sm:p-5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5"
        >
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wide">
              Done when:
            </h2>
          </div>
          <p className="text-sm sm:text-base text-slate-800 dark:text-emerald-100 font-medium pl-7">
            {step.doneWhen}
          </p>
        </section>

        {/* Time Row: Expected & Live Elapsed */}
        <section
          aria-label="Step timing"
          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">
                Target
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                Expected: {step.expectedMinutes} min
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">
              Active Time
            </span>
            {step.status === 'not_started' ? (
              <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">
                Not started
              </span>
            ) : (
              <div
                className={`text-sm sm:text-base font-bold tabular-nums inline-flex items-center gap-1.5 ${
                  isOvertime
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                <span>Elapsed: {formatElapsed(elapsedSecs)}</span>
                {isOvertime && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Over
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Blocked or Skipped explanation banner if applicable */}
        {step.status === 'blocked' && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200 flex items-start gap-3">
            <AlertOctagon className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Step is currently blocked
              </p>
              <p className="text-sm font-medium mt-0.5">
                Reason: {step.blockedReason || 'Awaiting resolution'}
              </p>
            </div>
          </div>
        )}

        {step.status === 'skipped' && (
          <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 flex items-start gap-3">
            <FastForward className="w-5 h-5 shrink-0 mt-0.5 text-zinc-500" />
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Step was skipped
              </p>
              <p className="text-sm font-medium mt-0.5">
                {step.skipReason ? `Reason: ${step.skipReason}` : 'Skipped without reason specified.'}
              </p>
            </div>
          </div>
        )}

        {/* Quick Completion Toast / Banner */}
        {justCompleted && (
          <div className="p-4 rounded-2xl bg-emerald-600 text-white flex items-center justify-between shadow-lg shadow-emerald-600/20 animate-in fade-in slide-in-from-top duration-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <div>
                <p className="text-sm font-bold">Step completed!</p>
                <p className="text-xs opacity-90">Progress saved to schedule log.</p>
              </div>
            </div>
            {hasNextStep && (
              <button
                onClick={onGoToNextStep}
                className="px-3.5 py-1.5 rounded-xl bg-white text-emerald-800 font-bold text-xs flex items-center gap-1 shadow-sm min-h-[44px]"
              >
                <span>Next step</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* 2. Action Controls (Primary & Secondary) */}
        <section aria-label="Step actions" className="space-y-3 pt-2">
          {/* Primary Action Button */}
          {step.status === 'not_started' && (
            <button
              onClick={handlePrimaryAction}
              className="w-full min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-base shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 transition-all"
            >
              <PlayCircle className="w-5 h-5" />
              <span>Start</span>
            </button>
          )}

          {step.status === 'in_progress' && (
            <button
              onClick={handlePrimaryAction}
              className="w-full min-h-[52px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold text-base shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>Mark done</span>
            </button>
          )}

          {step.status === 'blocked' && (
            <button
              onClick={handlePrimaryAction}
              className="w-full min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-base shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 transition-all"
            >
              <PlayCircle className="w-5 h-5" />
              <span>Unblock / Resume</span>
            </button>
          )}

          {step.status === 'done' && (
            <div className="flex gap-2.5">
              <div className="flex-1 min-h-[48px] rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold text-sm flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Step Completed {step.completedAt ? `· ${step.completedAt}` : ''}</span>
              </div>
              {hasNextStep && (
                <button
                  onClick={onGoToNextStep}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold text-sm flex items-center gap-1.5 transition-colors"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {step.status === 'skipped' && hasNextStep && (
            <button
              onClick={onGoToNextStep}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Go to next step</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {/* Secondary Actions: Blocked & Skip buttons */}
          {step.status !== 'done' && step.status !== 'skipped' && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setReasonSheetType('blocked')}
                className="min-h-[46px] px-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors"
              >
                <AlertOctagon className="w-4 h-4" />
                <span>Blocked</span>
              </button>

              <button
                type="button"
                onClick={() => setReasonSheetType('skip')}
                className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors"
              >
                <FastForward className="w-4 h-4" />
                <span>Skip</span>
              </button>
            </div>
          )}
        </section>

        {/* 3. Notes Section */}
        <section aria-label="Step notes" className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-500" />
              <span>Notes on this step</span>
              <span className="text-xs text-slate-400 font-normal tabular-nums">
                ({step.notes.length})
              </span>
            </h2>
          </div>

          {/* Note Input Box with Error-Preserving State */}
          <form onSubmit={handleAddNoteSubmit} className="space-y-2">
            <div className="relative">
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => {
                  setNoteText(e.target.value);
                  if (noteSaveError) setNoteSaveError(null);
                }}
                placeholder="Leave a note on this step…"
                className={`w-full p-3.5 text-sm rounded-2xl border transition-colors bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  noteSaveError
                    ? 'border-rose-400 dark:border-rose-600 focus:ring-rose-500'
                    : 'border-slate-300 dark:border-slate-700 focus:ring-slate-900 dark:focus:ring-slate-100'
                }`}
                aria-invalid={Boolean(noteSaveError)}
              />
            </div>

            {/* Error Saving State: keep the user's typing, show short red message under the field, and a "Try again" button */}
            {noteSaveError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{noteSaveError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddNoteSubmit()}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 flex items-center gap-1 transition-colors min-h-[36px]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Try again</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Shows author and timestamp
              </span>
              <button
                type="submit"
                disabled={!noteText.trim() || isSavingNote}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSavingNote ? 'Saving…' : 'Add note'}</span>
              </button>
            </div>
          </form>

          {/* List of notes on this step */}
          <div className="space-y-2.5 pt-1">
            {step.notes.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-3 text-center">
                No notes logged for this step yet.
              </p>
            ) : (
              step.notes.map((note) => (
                <article
                  key={note.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {note.author}
                      </span>
                      {note.role && (
                        <span className="text-slate-400">· {note.role}</span>
                      )}
                    </div>
                    <time className="text-slate-400 tabular-nums">{note.timestamp}</time>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {note.text}
                  </p>
                </article>
              ))
            )}
          </div>
        </section>
      </main>

      {/* Reason Sheet for Blocked or Skip */}
      {reasonSheetType && (
        <ReasonSheet
          type={reasonSheetType}
          isOpen={Boolean(reasonSheetType)}
          onClose={() => setReasonSheetType(null)}
          onSubmit={(reason) => {
            if (reasonSheetType === 'blocked') {
              onUpdateStepStatus(step.id, 'blocked', reason);
            } else {
              onUpdateStepStatus(step.id, 'skipped', reason);
            }
            setReasonSheetType(null);
          }}
          onSkipWithoutReason={() => {
            onUpdateStepStatus(step.id, 'skipped', '');
            setReasonSheetType(null);
          }}
        />
      )}
    </div>
  );
};

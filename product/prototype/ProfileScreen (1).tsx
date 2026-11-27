import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertOctagon,
  FastForward,
  Circle,
  PlayCircle,
  Info,
  Calendar,
  Layers,
  Send,
  AlertCircle,
  Check,
} from 'lucide-react';
import { Job, Step, JobTab, JobStatus, Note } from '../types';
import { StatusPill } from './StatusPill';
import { ProgressRing } from './ProgressRing';

interface JobOverviewScreenProps {
  job: Job;
  allJobs: Job[];
  onBackToSchedule: () => void;
  onOpenStep: (stepId: string) => void;
  onSelectCameFromJob: (jobId: string) => void;
  onFinishJob: (jobId: string) => void;
  onAddJobNote: (jobId: string, text: string) => void;
}

export const JobOverviewScreen: React.FC<JobOverviewScreenProps> = ({
  job,
  allJobs,
  onBackToSchedule,
  onOpenStep,
  onSelectCameFromJob,
  onFinishJob,
  onAddJobNote,
}) => {
  const [activeTab, setActiveTab] = useState<JobTab>('overview');
  const [quickNoteText, setQuickNoteText] = useState('');
  const [cameFromModalOpen, setCameFromModalOpen] = useState(false);

  // Compute stats
  const totalSteps = job.steps.length;
  const doneSteps = job.steps.filter((s) => s.status === 'done').length;
  const skippedSteps = job.steps.filter((s) => s.status === 'skipped').length;
  const blockedSteps = job.steps.filter((s) => s.status === 'blocked').length;
  const completedOrSkipped = doneSteps + skippedSteps;
  const progressPercent = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
  const canFinish = totalSteps > 0 && completedOrSkipped === totalSteps;

  // Determine Overall Job Status
  const getDerivedJobStatus = (): JobStatus => {
    if (job.finishedAt) return 'done';
    if (blockedSteps > 0) return 'blocked';
    if (job.steps.some((s) => s.status === 'in_progress')) return 'in_progress';
    if (doneSteps === totalSteps && totalSteps > 0) return 'done';
    if (doneSteps > 0 || skippedSteps > 0) return 'in_progress';
    return 'not_started';
  };
  const derivedStatus = getDerivedJobStatus();

  // Find next step to work on
  const inProgressStep = job.steps.find((s) => s.status === 'in_progress');
  const nextNotStartedStep = job.steps.find((s) => s.status === 'not_started');
  const nextStepToContinue = inProgressStep || nextNotStartedStep || job.steps[0];

  // Collect all notes across job & steps, sorted chronologically
  const allChronologicalNotes = [
    ...job.notes.map((n) => ({ ...n, stepTitle: 'Job General' })),
    ...job.steps.flatMap((s) =>
      s.notes.map((n) => ({
        ...n,
        stepTitle: s.stageName,
      }))
    ),
  ];

  const handleAddQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteText.trim()) return;
    onAddJobNote(job.id, quickNoteText.trim());
    setQuickNoteText('');
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28">
      {/* 1. Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onBackToSchedule}
              className="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Back to Today schedule"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold truncate text-slate-900 dark:text-slate-50">
                {job.title}
              </h1>
              <span className="text-xs font-semibold text-slate-500">
                Job #{job.jobNumber}
              </span>
            </div>
          </div>
          <div className="shrink-0">
            <StatusPill status={derivedStatus} size="sm" />
          </div>
        </div>

        {/* Optional "Came from" Chip */}
        {job.cameFrom && (
          <div className="flex items-center">
            <button
              onClick={() => setCameFromModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 transition-colors min-h-[36px]"
              aria-label={`Came from Job ${job.cameFrom.jobId}`}
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Came from #{job.cameFrom.jobId} · {job.cameFrom.stageName}</span>
            </button>
          </div>
        )}

        {/* Tabs: Overview · Steps · Notes · Details */}
        <nav
          className="flex items-center border-b border-slate-200 dark:border-slate-800 -mx-4 px-4 pt-1 space-x-6 overflow-x-auto no-scrollbar"
          aria-label="Job navigation tabs"
        >
          {(['overview', 'steps', 'notes', 'details'] as JobTab[]).map((tab) => {
            const isActive = activeTab === tab;
            const labels: Record<JobTab, string> = {
              overview: 'Overview',
              steps: `Steps (${job.steps.length})`,
              notes: `Notes (${allChronologicalNotes.length})`,
              details: 'Details',
            };
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`pb-2.5 pt-1 text-sm font-bold whitespace-nowrap border-b-2 transition-colors min-h-[44px] flex items-center ${
                  isActive
                    ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                aria-selected={isActive}
                role="tab"
              >
                {labels[tab]}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Tab Views */}
      <main className="max-w-2xl w-full mx-auto p-4 space-y-4">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* Progress Section */}
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <ProgressRing
                percentage={progressPercent}
                doneCount={doneSteps}
                totalCount={totalSteps}
                blockedCount={blockedSteps}
                skippedCount={skippedSteps}
              />

              {/* Thin status breakdown bar */}
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                <div
                  style={{ width: `${(doneSteps / totalSteps) * 100}%` }}
                  className="bg-emerald-500 transition-all duration-300"
                  title="Done steps"
                />
                <div
                  style={{ width: `${(blockedSteps / totalSteps) * 100}%` }}
                  className="bg-rose-500 transition-all duration-300"
                  title="Blocked steps"
                />
                <div
                  style={{ width: `${(skippedSteps / totalSteps) * 100}%` }}
                  className="bg-zinc-400 transition-all duration-300"
                  title="Skipped steps"
                />
              </div>
            </div>

            {/* Prominent "Continue: <next step>" Button */}
            {nextStepToContinue && !job.finishedAt && (
              <button
                onClick={() => onOpenStep(nextStepToContinue.id)}
                className="w-full min-h-[56px] p-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-base shadow-lg shadow-blue-600/20 flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3 text-left min-w-0">
                  <PlayCircle className="w-6 h-6 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs uppercase tracking-wide opacity-80 block">
                      {nextStepToContinue.status === 'in_progress' ? 'Resume work' : 'Continue'}
                    </span>
                    <span className="truncate block font-bold text-sm sm:text-base">
                      Step {nextStepToContinue.position}: {nextStepToContinue.stageName}
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 shrink-0 ml-2" />
              </button>
            )}

            {/* Notes Feed Preview */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-500" />
                  <span>Notes feed</span>
                </h3>
                {allChronologicalNotes.length > 2 && (
                  <button
                    onClick={() => setActiveTab('notes')}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 min-h-[32px] px-2 flex items-center"
                  >
                    View all ({allChronologicalNotes.length})
                  </button>
                )}
              </div>

              {/* "Add a note…" Input row */}
              <form onSubmit={handleAddQuickNote} className="flex gap-2">
                <input
                  type="text"
                  value={quickNoteText}
                  onChange={(e) => setQuickNoteText(e.target.value)}
                  placeholder="Add a note to this job…"
                  className="flex-1 min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={!quickNoteText.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold text-xs flex items-center gap-1 transition-colors disabled:opacity-40"
                  aria-label="Submit note"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">Post</span>
                </button>
              </form>

              {/* Latest 1-2 notes */}
              <div className="space-y-2 pt-1">
                {allChronologicalNotes.slice(-2).reverse().map((note) => (
                  <div
                    key={note.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-[10px]">
                          {note.author.slice(0, 1)}
                        </div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{note.author}</span>
                        {note.stepTitle && (
                          <span className="text-slate-400">· {note.stepTitle}</span>
                        )}
                      </div>
                      <time className="text-slate-400 tabular-nums">{note.timestamp}</time>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 pl-8">
                      {note.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: STEPS (Vertical checklist with connecting line down the left) */}
        {activeTab === 'steps' && (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Step Checklist
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {doneSteps} of {totalSteps} done
              </span>
            </div>

            <div className="relative pt-2">
              {/* Connecting vertical line down the left */}
              <div
                className="absolute left-[19px] top-6 bottom-6 w-0.5 bg-slate-200 dark:bg-slate-800"
                aria-hidden="true"
              />

              <div className="space-y-4">
                {job.steps.map((step, idx) => {
                  const isCurrent = step.id === nextStepToContinue?.id && !job.finishedAt;
                  return (
                    <div
                      key={step.id}
                      onClick={() => onOpenStep(step.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onOpenStep(step.id);
                        }
                      }}
                      className={`relative flex items-start gap-4 p-3 rounded-2xl cursor-pointer transition-all border min-h-[64px] ${
                        isCurrent
                          ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800 ring-2 ring-blue-500/10'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {/* Status indicator node */}
                      <div className="z-10 mt-0.5 shrink-0">
                        {step.status === 'done' && (
                          <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <CheckCircle2 className="w-5 h-5" />
                          </div>
                        )}
                        {step.status === 'in_progress' && (
                          <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center animate-pulse">
                            <PlayCircle className="w-5 h-5" />
                          </div>
                        )}
                        {step.status === 'blocked' && (
                          <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                            <AlertOctagon className="w-5 h-5" />
                          </div>
                        )}
                        {step.status === 'skipped' && (
                          <div className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center justify-center">
                            <FastForward className="w-4 h-4" />
                          </div>
                        )}
                        {step.status === 'not_started' && (
                          <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                            <Circle className="w-4 h-4" />
                          </div>
                        )}
                      </div>

                      {/* Step details */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-400">
                              #{step.position}
                            </span>
                            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                              {step.stageName}
                            </h4>
                          </div>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold uppercase tracking-wider shrink-0">
                              Next
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                          {step.instruction}
                        </p>

                        <div className="flex items-center gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums font-medium">
                            Expected: {step.expectedMinutes} min
                          </span>
                          {step.status === 'done' && step.completedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Done {step.completedAt} {step.completedBy ? `· ${step.completedBy}` : ''}
                              </span>
                            </>
                          )}
                          {step.status === 'blocked' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-600 dark:text-rose-400 font-semibold truncate max-w-[180px]">
                                Blocked: {step.blockedReason || 'Issue reported'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 self-center" />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: NOTES (Full chronological feed across all steps, tagged with step) */}
        {activeTab === 'notes' && (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Chronological Feed ({allChronologicalNotes.length})
              </span>
            </div>

            <form onSubmit={handleAddQuickNote} className="space-y-2">
              <textarea
                rows={2}
                value={quickNoteText}
                onChange={(e) => setQuickNoteText(e.target.value)}
                placeholder="Add general note to Job #..."
                className="w-full p-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!quickNoteText.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post note</span>
                </button>
              </div>
            </form>

            <div className="space-y-3 pt-2">
              {allChronologicalNotes.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  No notes recorded on this job yet.
                </p>
              ) : (
                allChronologicalNotes.map((note) => (
                  <article
                    key={note.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {note.author}
                        </span>
                        {note.stepTitle && (
                          <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                            {note.stepTitle}
                          </span>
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
          </div>
        )}

        {/* TAB 4: DETAILS (Read-only facts about the job) */}
        {activeTab === 'details' && (
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-100 dark:border-slate-800">
              Read-Only Job Specifications
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-xs text-slate-500 block">Job Identification</span>
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Job #{job.jobNumber}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-xs text-slate-500 block">Quantity / Scope</span>
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {job.quantity}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-xs text-slate-500 block">Scheduled Window</span>
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {job.scheduledWindow}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-xs text-slate-500 block">Process / Flow Name</span>
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {job.flowName}
                </span>
              </div>

              {job.cameFrom && (
                <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/40 sm:col-span-2">
                  <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold block">
                    Parent Origin Exception
                  </span>
                  <span className="text-sm font-bold text-blue-900 dark:text-blue-200">
                    Split off Job #{job.cameFrom.jobId} during stage &ldquo;{job.cameFrom.stageName}&rdquo;
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 text-xs text-slate-400 flex items-center gap-1.5">
              <Info className="w-4 h-4 shrink-0" />
              <span>Jobs are scheduled by dispatch planners. Performers report execution only.</span>
            </div>
          </div>
        )}
      </main>

      {/* Footer Button: "Finish job"
          - disabled with hint "Finish or skip the remaining steps first." until every step is Done or Skipped.
      */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-20">
        <div className="max-w-2xl mx-auto space-y-1.5">
          {job.finishedAt ? (
            <div className="w-full min-h-[48px] rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-bold text-sm sm:text-base flex items-center justify-center gap-2">
              <Check className="w-5 h-5" />
              <span>Job Completed at {job.finishedAt}</span>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onFinishJob(job.id)}
                disabled={!canFinish}
                className={`w-full min-h-[48px] rounded-xl font-bold text-sm sm:text-base flex items-center justify-center transition-all ${
                  canFinish
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/25 active:scale-[0.98]'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
                aria-describedby={!canFinish ? 'finish-hint' : undefined}
              >
                <span>Finish job</span>
              </button>

              {!canFinish && (
                <p id="finish-hint" className="text-center text-xs text-amber-700 dark:text-amber-400 font-medium">
                  Finish or skip the remaining steps first.
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Came From Modal Dialog */}
      {cameFromModalOpen && job.cameFrom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <ExternalLink className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100">
                  Origin Reference
                </h3>
                <p className="text-xs text-slate-500">Parent Job Link</p>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300">
              This job was automatically created as an exception workflow branching off{' '}
              <strong>Job #{job.cameFrom.jobId}</strong> during the stage &ldquo;{job.cameFrom.stageName}&rdquo;.
            </p>

            <div className="pt-2 flex gap-2">
              <button
                onClick={() => setCameFromModalOpen(false)}
                className="w-1/2 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-xs text-slate-700 dark:text-slate-300"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setCameFromModalOpen(false);
                  onSelectCameFromJob(job.cameFrom!.jobId);
                }}
                className="w-1/2 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1"
              >
                <span>View #{job.cameFrom.jobId}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

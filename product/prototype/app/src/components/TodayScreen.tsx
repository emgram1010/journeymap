import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  ArrowRight,
  Layers,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { Job, JobStatus } from '../types';
import { StatusPill } from './StatusPill';

interface TodayScreenProps {
  currentDate: string; // e.g. "2026-11-04"
  todayString: string; // the real today
  formattedDisplayDate: string; // e.g. "Wednesday, Nov 4"
  isToday: boolean;
  jobs: Job[];
  onSelectJob: (jobId: string) => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onJumpToToday: () => void;
  onGoToNextScheduledDay: () => void;
  onOpenStyleSheet: () => void;
  onToggleSimulateSkeleton: () => void;
  isSimulatingLoading: boolean;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  currentDate,
  todayString,
  formattedDisplayDate,
  isToday,
  jobs,
  onSelectJob,
  onPrevDay,
  onNextDay,
  onJumpToToday,
  onGoToNextScheduledDay,
  onOpenStyleSheet,
  onToggleSimulateSkeleton,
  isSimulatingLoading,
}) => {
  // Compute summary line
  const totalJobs = jobs.length;
  const inProgressJobs = jobs.filter((j) => {
    if (j.finishedAt) return false;
    return j.steps.some((s) => s.status === 'in_progress');
  }).length;

  const getJobStatus = (job: Job): JobStatus => {
    if (job.finishedAt) return 'done';
    if (job.steps.some((s) => s.status === 'blocked')) return 'blocked';
    if (job.steps.some((s) => s.status === 'in_progress')) return 'in_progress';
    if (job.steps.every((s) => s.status === 'done')) return 'done';
    if (job.steps.some((s) => s.status === 'done' || s.status === 'skipped')) return 'in_progress';
    return 'not_started';
  };

  const getNextUpStepName = (job: Job): string | null => {
    const inProgressStep = job.steps.find((s) => s.status === 'in_progress');
    if (inProgressStep) return inProgressStep.stageName;
    const nextNotStarted = job.steps.find((s) => s.status === 'not_started');
    if (nextNotStarted) return nextNotStarted.stageName;
    return null;
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28">
      {/* 1. Header: "Today" + the date, prev/next day arrows, "Today" jump button */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-slate-50">
                {isToday ? 'Today' : 'Schedule'}
              </h1>
              {!isToday && (
                <button
                  onClick={onJumpToToday}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center gap-1 hover:bg-blue-100 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Today</span>
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
              {formattedDisplayDate}
            </p>
          </div>

          {/* Date navigation arrows + Today Jump */}
          <div className="flex items-center gap-1">
            <button
              onClick={onPrevDay}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Previous day"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              onClick={onNextDay}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Next day"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary Line & Utility Toolbar */}
        <div className="flex items-center justify-between text-xs sm:text-sm pt-1">
          <span className="font-semibold text-slate-600 dark:text-slate-400">
            {totalJobs} job{totalJobs === 1 ? '' : 's'} {isToday ? 'today' : 'scheduled'} ·{' '}
            <strong className="text-blue-600 dark:text-blue-400 font-bold">
              {inProgressJobs} in progress
            </strong>
          </span>

          <div className="flex items-center gap-2">
            {/* Quick trigger for design system style sheet */}
            <button
              onClick={onOpenStyleSheet}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors min-h-[36px] flex items-center gap-1"
              title="Inspect Design System Style Sheet"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-500" />
              <span className="hidden xs:inline">Style Guide</span>
            </button>

            {/* Skeleton state preview toggle */}
            <button
              onClick={onToggleSimulateSkeleton}
              className={`px-2 py-1 rounded-lg text-xs font-semibold min-h-[36px] transition-colors ${
                isSimulatingLoading
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Preview loading skeleton state"
            >
              Skeleton
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: List of Job Cards or Empty State */}
      <main className="max-w-2xl w-full mx-auto p-4 space-y-3">
        {jobs.length === 0 ? (
          /* Empty State: friendly headline + 1 sentence + 1 button */
          <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4 my-8">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
              <Calendar className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                Nothing scheduled for today
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                No work orders have been dispatched for this date. Check next scheduled shifts or notify dispatch.
              </p>
            </div>
            <div className="pt-2">
              <button
                onClick={onGoToNextScheduledDay}
                className="min-h-[48px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md shadow-blue-600/20 inline-flex items-center gap-2 transition-transform active:scale-[0.98]"
              >
                <span>Go to next scheduled day</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          /* List of Job Cards (Time First!) */
          <div className="space-y-3">
            {jobs.map((job) => {
              const status = getJobStatus(job);
              const isInProgress = status === 'in_progress';
              const nextUp = getNextUpStepName(job);

              return (
                <div
                  key={job.id}
                  onClick={() => onSelectJob(job.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onSelectJob(job.id);
                    }
                  }}
                  className={`w-full p-4 sm:p-5 rounded-2xl border text-left cursor-pointer transition-all min-h-[96px] ${
                    isInProgress
                      ? 'bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/60 shadow-sm ring-1 ring-blue-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                  aria-label={`Open ${job.title}, scheduled at ${job.scheduledStartTime}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: Big Start Time First */}
                    <div className="flex flex-col shrink-0 min-w-[76px] sm:min-w-[88px]">
                      <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
                        {job.scheduledStartTime}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                        Start
                      </span>
                    </div>

                    {/* Middle: Job title, flow name, next up */}
                    <div className="flex-1 min-w-0 pr-1">
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {job.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {job.flowName}
                      </p>

                      {/* On the job that is in progress: a line "Next up: <step name>" */}
                      {isInProgress && nextUp && (
                        <div className="mt-2 text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" aria-hidden="true" />
                          <span className="truncate">Next up: {nextUp}</span>
                        </div>
                      )}
                    </div>

                    {/* Right: Status Pill */}
                    <div className="shrink-0 pt-0.5">
                      <StatusPill status={status} size="sm" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

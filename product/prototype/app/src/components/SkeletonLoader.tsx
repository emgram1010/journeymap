import React from 'react';

export const JobListSkeleton: React.FC = () => {
  return (
    <div className="space-y-3 p-4 animate-pulse" aria-label="Loading jobs">
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-4"
        >
          {/* Time placeholder */}
          <div className="w-16 h-8 bg-slate-200 dark:bg-slate-800 rounded-lg shrink-0" />
          {/* Main content placeholder */}
          <div className="flex-1 space-y-2">
            <div className="w-3/4 h-5 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="w-1/2 h-3.5 bg-slate-100 dark:bg-slate-800/60 rounded" />
            <div className="w-2/3 h-3 bg-slate-100 dark:bg-slate-800/40 rounded mt-2" />
          </div>
          {/* Pill placeholder */}
          <div className="w-20 h-7 bg-slate-200 dark:bg-slate-800 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
};

export const StepDetailSkeleton: React.FC = () => {
  return (
    <div className="p-4 space-y-5 animate-pulse" aria-label="Loading step details">
      <div className="flex justify-between items-center">
        <div className="w-24 h-4 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="w-24 h-7 bg-slate-200 dark:bg-slate-800 rounded-full" />
      </div>
      <div className="w-28 h-4 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="w-full h-14 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      <div className="w-full h-24 bg-slate-100 dark:bg-slate-800/60 rounded-xl" />
      <div className="w-48 h-6 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="w-full h-14 bg-slate-200 dark:bg-slate-800 rounded-xl mt-6" />
    </div>
  );
};

import React from 'react';

interface ProgressRingProps {
  size?: number;
  strokeWidth?: number;
  percentage: number;
  doneCount: number;
  totalCount: number;
  blockedCount?: number;
  skippedCount?: number;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  size = 72,
  strokeWidth = 6,
  percentage,
  doneCount,
  totalCount,
  blockedCount = 0,
  skippedCount = 0,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="flex items-center gap-4">
      {/* SVG Ring */}
      <div className="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="transform -rotate-90"
          aria-hidden="true"
        >
          {/* Background circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="currentColor"
            strokeWidth={strokeWidth}
            fill="transparent"
            className="text-slate-200 dark:text-slate-800"
          />
          {/* Progress circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="text-emerald-600 dark:text-emerald-500 transition-all duration-500 ease-out"
          />
        </svg>
        <span className="absolute font-bold text-slate-900 dark:text-slate-100 text-sm tabular-nums">
          {percentage}%
        </span>
      </div>

      {/* Text count beside ring */}
      <div className="flex flex-col">
        <span className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          {doneCount} of {totalCount} steps done
        </span>
        <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
          {blockedCount > 0 && (
            <span className="text-rose-600 dark:text-rose-400 font-medium">
              {blockedCount} blocked
            </span>
          )}
          {blockedCount > 0 && skippedCount > 0 && <span aria-hidden="true">·</span>}
          {skippedCount > 0 && (
            <span className="text-zinc-500 dark:text-zinc-400 font-medium">
              {skippedCount} skipped
            </span>
          )}
          {blockedCount === 0 && skippedCount === 0 && (
            <span>{totalCount - doneCount} remaining</span>
          )}
        </div>
      </div>
    </div>
  );
};

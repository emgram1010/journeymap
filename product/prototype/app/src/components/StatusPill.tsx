import React from 'react';
import { Circle, PlayCircle, AlertOctagon, CheckCircle2, FastForward } from 'lucide-react';
import { JobStatus } from '../types';

interface StatusPillProps {
  status: JobStatus;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showIcon?: boolean;
}

export const STATUS_CONFIG: Record<
  JobStatus,
  {
    label: string;
    icon: React.ElementType;
    bgLight: string;
    textLight: string;
    borderLight: string;
    bgDark: string;
    textDark: string;
    borderDark: string;
    dotColor: string;
    ringColor: string;
  }
> = {
  not_started: {
    label: 'Not started',
    icon: Circle,
    bgLight: 'bg-slate-100',
    textLight: 'text-slate-700',
    borderLight: 'border-slate-300',
    bgDark: 'dark:bg-slate-800',
    textDark: 'dark:text-slate-300',
    borderDark: 'dark:border-slate-700',
    dotColor: 'text-slate-500',
    ringColor: '#94a3b8',
  },
  in_progress: {
    label: 'In progress',
    icon: PlayCircle,
    bgLight: 'bg-blue-50',
    textLight: 'text-blue-700',
    borderLight: 'border-blue-200',
    bgDark: 'dark:bg-blue-950/60',
    textDark: 'dark:text-blue-300',
    borderDark: 'dark:border-blue-800',
    dotColor: 'text-blue-600 dark:text-blue-400',
    ringColor: '#2563eb',
  },
  blocked: {
    label: 'Blocked',
    icon: AlertOctagon,
    bgLight: 'bg-rose-50',
    textLight: 'text-rose-700',
    borderLight: 'border-rose-200',
    bgDark: 'dark:bg-rose-950/60',
    textDark: 'dark:text-rose-300',
    borderDark: 'dark:border-rose-800',
    dotColor: 'text-rose-600 dark:text-rose-400',
    ringColor: '#e11d48',
  },
  done: {
    label: 'Done',
    icon: CheckCircle2,
    bgLight: 'bg-emerald-50',
    textLight: 'text-emerald-800',
    borderLight: 'border-emerald-200',
    bgDark: 'dark:bg-emerald-950/60',
    textDark: 'dark:text-emerald-300',
    borderDark: 'dark:border-emerald-800',
    dotColor: 'text-emerald-600 dark:text-emerald-400',
    ringColor: '#16a34a',
  },
  skipped: {
    label: 'Skipped',
    icon: FastForward,
    bgLight: 'bg-zinc-100',
    textLight: 'text-zinc-600',
    borderLight: 'border-zinc-300',
    bgDark: 'dark:bg-zinc-800/80',
    textDark: 'dark:text-zinc-400',
    borderDark: 'dark:border-zinc-700',
    dotColor: 'text-zinc-500',
    ringColor: '#71717a',
  },
};

export const StatusPill: React.FC<StatusPillProps> = ({
  status,
  size = 'md',
  className = '',
  showIcon = true,
}) => {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;

  const sizeClasses = {
    sm: 'text-xs py-1 px-2.5 gap-1.5 font-medium',
    md: 'text-xs sm:text-sm py-1.5 px-3 gap-1.5 font-semibold',
    lg: 'text-sm sm:text-base py-2 px-3.5 gap-2 font-semibold',
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border whitespace-nowrap transition-colors ${config.bgLight} ${config.textLight} ${config.borderLight} ${config.bgDark} ${config.textDark} ${config.borderDark} ${sizeClasses[size]} ${className}`}
      role="status"
      aria-label={`Status: ${config.label}`}
    >
      {showIcon && <Icon className={`${iconSizes[size]} shrink-0`} aria-hidden="true" />}
      <span>{config.label}</span>
    </span>
  );
};

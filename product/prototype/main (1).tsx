import React from 'react';
import { Bell, CheckCircle2, AlertOctagon, Calendar, ArrowRight } from 'lucide-react';

interface NotificationsScreenProps {
  onGoToJob: (jobId: string) => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({ onGoToJob }) => {
  const notifications = [
    {
      id: 'notif-1',
      type: 'dispatch',
      title: 'New job dispatched: #1044',
      description: 'Inventory Dispatch Parcel has been added to your 1:45 PM window.',
      time: '12:15 PM',
      jobId: 'job-1044',
      unread: true,
    },
    {
      id: 'notif-2',
      type: 'blocked',
      title: 'Block noted on Job #1043',
      description: 'Facilities notified regarding locked bin A-3 keycard reader.',
      time: '11:16 AM',
      jobId: 'job-1043',
      unread: false,
    },
    {
      id: 'notif-3',
      type: 'done',
      title: 'Batch verified: Job #1041',
      description: 'Standard intake batch was completed ahead of schedule.',
      time: '7:57 AM',
      jobId: 'job-1041',
      unread: false,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-50">
          Notifications
        </h1>
        <p className="text-xs sm:text-sm font-semibold text-slate-500">
          Shift dispatches and supervisor updates
        </p>
      </header>

      <main className="max-w-2xl w-full mx-auto p-4 space-y-3">
        {notifications.map((n) => (
          <div
            key={n.id}
            onClick={() => onGoToJob(n.jobId)}
            role="button"
            tabIndex={0}
            className={`p-4 rounded-2xl border text-left cursor-pointer transition-colors flex items-start gap-3 min-h-[72px] ${
              n.unread
                ? 'bg-blue-50/50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                n.type === 'blocked'
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400'
                  : n.type === 'done'
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400'
              }`}
            >
              {n.type === 'blocked' && <AlertOctagon className="w-4 h-4" />}
              {n.type === 'done' && <CheckCircle2 className="w-4 h-4" />}
              {n.type === 'dispatch' && <Calendar className="w-4 h-4" />}
            </div>

            <div className="flex-1 min-w-0 space-y-0.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {n.title}
                </h2>
                <time className="text-xs text-slate-400 tabular-nums shrink-0 ml-2">
                  {n.time}
                </time>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {n.description}
              </p>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 self-center" />
          </div>
        ))}
      </main>
    </div>
  );
};

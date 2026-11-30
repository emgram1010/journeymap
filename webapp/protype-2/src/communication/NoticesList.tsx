// COMM-1 story 06 - the in-app notice list: what happened, which job and step, what to do, and by when.
// One component for both homes (the main app's Notices page and the performer app's Notices tab); the home
// decides what "Open" does. Only the caller's own notices ever arrive (the server filters by login).
import {useMemo} from 'react';
import {AlertCircle, BellOff, Loader2} from 'lucide-react';
import type {CommNotice} from './communicationApi';
import {actionLabel, urgencyLabel} from './ruleCatalog';
import {deadlineLabel, sortNotices} from './noticesModel';

interface Props {
  items: CommNotice[];
  loading: boolean;
  error: boolean;
  onOpen: (notice: CommNotice) => void;
  /** Story 08 - "Got it". Omit to hide the button. */
  onAcknowledge?: (notice: CommNotice) => void;
  /** The notice whose Got it is being saved (its button is disabled). */
  busyId?: number | null;
  /** Shown above the list, for example "This job isn't on your list today." */
  banner?: string | null;
  nowMs?: number;
}

const STATE_LABEL: Record<string, string> = {
  open: 'Open',
  acted: 'Done',
  acknowledged: 'Seen',
  escalated: 'Passed on',
  expired: 'Closed',
  cancelled: 'Cancelled',
};

export default function NoticesList({items, loading, error, onOpen, onAcknowledge, busyId, banner, nowMs}: Props) {
  const now = nowMs ?? Date.now();
  const sorted = useMemo(() => sortNotices(items), [items]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-8 text-sm text-zinc-500" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading your notices…
      </div>
    );
  }
  if (error && items.length === 0) {
    return (
      <div className="m-4 flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="alert">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        We couldn't load your notices just now. We'll try again in a minute.
      </div>
    );
  }
  return (
    <div className="space-y-3 p-4" data-testid="notices-list">
      {banner && (
        <div className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {banner}
        </div>
      )}
      {sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded border border-dashed border-zinc-200 p-8 text-center text-sm text-zinc-500">
          <BellOff className="h-5 w-5" aria-hidden="true" />
          Nothing needs you right now.
        </div>
      ) : (
        <ul className="space-y-2">
          {sorted.map((n) => {
            const when = n.state === 'open' ? deadlineLabel(n.deadline_at, now) : '';
            const late = when.endsWith('late') || when === 'just now due';
            return (
              <li key={n.id} className="rounded-lg border border-zinc-200 bg-white p-3" data-testid="notice">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900">{n.message}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {n.job_title || `Job ${n.job_id}`} · {n.stage_label}
                    </p>
                    {n.no_owner && (
                      <p className="mt-1 text-xs text-amber-700">Nobody is assigned to this step, so it came to you.</p>
                    )}
                    {n.state === 'escalated' && (
                      <p className="mt-1 text-xs text-amber-700">
                        {n.nobody_acted ? 'Nobody acted in time.' : `Escalated to ${n.escalated_to_name || 'the next person'}.`}
                      </p>
                    )}
                    {(n.state === 'open' || n.state === 'escalated') && (n.acknowledged_at ?? 0) > 0 && (
                      <p className="mt-1 text-xs text-zinc-500">Seen, not done yet.</p>
                    )}
                    {(n.state === 'acted' || n.state === 'cancelled') && n.closed_by_name && (
                      <p className="mt-1 text-xs text-zinc-500">
                        {n.state === 'acted' ? 'Resolved by' : 'Undone by'} {n.closed_by_name}.
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600">
                    {STATE_LABEL[n.state] ?? n.state}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-zinc-600">
                    <span className="font-medium">To do:</span> {actionLabel(n.expected_action)}
                    {n.urgency ? ` (${urgencyLabel(n.urgency)})` : ''}
                    {when && <span className={late ? 'ml-2 font-medium text-red-600' : 'ml-2'}>· {when}</span>}
                  </p>
                  <span className="flex gap-2">
                  {onAcknowledge && (n.state === 'open' || n.state === 'escalated') && !n.deadline_extended && (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(n)}
                      disabled={busyId === n.id}
                      aria-label={`Got it: ${n.job_title || `Job ${n.job_id}`}, ${n.stage_label}`}
                      className="min-h-[44px] rounded border border-zinc-300 px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 sm:min-h-0 sm:py-1"
                    >
                      Got it
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpen(n)}
                    aria-label={`Open step: ${n.job_title || `Job ${n.job_id}`}, ${n.stage_label}`}
                    className="min-h-[44px] rounded border border-zinc-300 px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 sm:min-h-0 sm:py-1"
                  >
                    Open step
                  </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

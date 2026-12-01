// DEMAND-1 story 05 — a planner adds a backlog job to the END of someone's live day.
//
// Publishing a day is handing a person their run sheet. Once they start, the
// sheet can't be reprinted (E-LIVE-007), so new work is stapled to the bottom
// instead: nothing already on the day moves. The server holds every rule
// (POST timeline/{id}/live-add → planner_ops/add_job_to_live_day, the same
// door the order inbox uses). This model only picks the path a drop takes and
// writes what the screen says.

import {formatMinutesHuman} from './utils/agentUtils';

export type JobDropAction = 'schedule' | 'add_to_live';

/** A job card dropped (or placed) on a day: a live day takes the add-only path, anything else schedules as before. */
export function jobDropAction(timelineStatus: string | undefined | null): JobDropAction {
  return timelineStatus === 'published' ? 'add_to_live' : 'schedule';
}

function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});
}

export function liveAddConfirmText(p: {jobTitle: string; agentName: string; date: string; isSelf: boolean}): string {
  const whose = p.isSelf ? 'your' : `${p.agentName}'s`;
  const what = p.jobTitle.trim() ? `"${p.jobTitle.trim()}"` : 'this job';
  return (
    `Add ${what} to the end of ${whose} live day (${dayLabel(p.date)})? ` +
    `The whole job goes after the last step. Work already on the day won't move.`
  );
}

export type LiveAddResult = {
  status: 'added' | 'already_live' | string;
  added_count: number;
  added_minutes: number;
  version: number;
  day_total_minutes?: number;
};

export function liveAddResultText(r: LiveAddResult, agentName: string, isSelf = false): string {
  const whose = isSelf ? 'your' : `${agentName}'s`;
  if (r.status === 'already_live') {
    return `That job is already on ${whose} day. Nothing changed.`;
  }
  const n = r.added_count;
  return (
    `Added to the end of ${whose} live day: ${n} step${n === 1 ? '' : 's'} ` +
    `(${formatMinutesHuman(r.added_minutes)}). It is in Execution now (version ${r.version}).`
  );
}

/** How far over its hours the live day now is. A warning only (D-9); 0 = fits or no capacity set. */
export function liveDayOverBy(dayTotalMinutes: number, capacityMinutes: number): number {
  if (!capacityMinutes || capacityMinutes <= 0) return 0;
  return Math.max(0, dayTotalMinutes - capacityMinutes);
}

export type LiveAdditionRow = {timeline_id: number | string; work_item_id: number | string};

const key = (timelineId: number | string, workItemId: number | string) => `${timelineId}::${workItemId}`;

/** The plan's added-after-live jobs, as (day, job) keys. */
export function liveAdditionKeys(rows: readonly LiveAdditionRow[]): Set<string> {
  return new Set(rows.map((r) => key(r.timeline_id, r.work_item_id)));
}

/** Does this slot belong to a job that was added to its day after the day went live? */
export function isAddedAfterLive(
  keys: Set<string>,
  timelineId: number | string,
  workItemId: number | string | undefined | null,
): boolean {
  if (workItemId === undefined || workItemId === null || workItemId === '') return false;
  return keys.has(key(timelineId, workItemId));
}

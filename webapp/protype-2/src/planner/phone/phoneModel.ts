/**
 * MOB-1 — the planner on a phone: pure rules, no React.
 *
 * Every rule here either IS the desktop's rule (imported, not copied) or
 * decides only layout. Nothing here talks to the server: the phone screens
 * call the same PlannerApp handlers the desktop board does.
 */
import type {Agent, Task, Timeline, Workspace} from '../types';
import {calculateAgentDayLoad} from '../utils/agentUtils';
import {getTimelineReadiness} from '../utils/planningLogic';
import {canRepublish, classifyUnscheduleTarget} from '../boardModel';
import {getWindowDays} from '../utils/dateUtils';

/** Same line AppLayout uses (Tailwind `md` = 768). Below it, the phone layout. */
export const PHONE_MAX_WIDTH = 767;
export const PHONE_MEDIA_QUERY = `(max-width: ${PHONE_MAX_WIDTH}px)`;

export function isPhoneWidth(width: number): boolean {
  return width <= PHONE_MAX_WIDTH;
}

// ── A day, one person at a time ───────────────────────────────────────

export interface PhonePersonDay {
  agent: Agent;
  timeline: Timeline | undefined;
  /** In the day's order (seq), exactly as the desktop column shows them. */
  tasks: Task[];
  totalMinutes: number;
  capacityHours: number;
  isOverCapacity: boolean;
  isPublished: boolean;
}

/**
 * Each VISIBLE person's day. Reads the desktop column's own function
 * (`calculateAgentDayLoad`), so the phone and the board cannot disagree.
 */
export function phoneDay(agents: Agent[], day: string, timelines: Timeline[], tasks: Task[]): PhonePersonDay[] {
  return agents
    .filter((a) => a.isVisible)
    .map((agent) => {
      const load = calculateAgentDayLoad(agent, day, timelines, tasks);
      return {
        agent,
        timeline: load.timeline,
        tasks: load.tasks,
        totalMinutes: load.totalMinutes,
        capacityHours: load.capacityHours,
        isOverCapacity: load.isOverCapacity,
        isPublished: load.timeline?.status === 'published',
      };
    });
}

/** Keep the selected person if they are still shown; else the first shown person; else null. */
export function pickPerson(people: PhonePersonDay[], selectedId: string | null): string | null {
  if (selectedId && people.some((p) => p.agent.id === selectedId)) return selectedId;
  return people[0]?.agent.id ?? null;
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

// ── Days ──────────────────────────────────────────────────────────────

/** The plan's days, both ends inclusive — the only days a phone picker offers. */
export function planDays(workspace: Pick<Workspace, 'planningWindowStart' | 'planningWindowEnd'> | null): string[] {
  if (!workspace) return [];
  return getWindowDays(workspace.planningWindowStart, workspace.planningWindowEnd);
}

/** One day back or forward, or null at the edge of the plan. */
export function stepDay(day: string, dir: -1 | 1, start: string, end: string): string | null {
  const [y, m, d] = day.split('-').map(Number);
  const next = new Date(y, m - 1, d + dir);
  const s = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
  if (start && s < start) return null;
  if (end && s > end) return null;
  return s;
}

// ── Reorder (the desktop's Move up / Move down) ──────────────────────

/**
 * The day's tasks with one swapped with its neighbour, resequenced 1..n.
 * null at either end. DayBoard's Move up / down calls this too.
 */
export function reorderBySwap(dayTasks: Task[], index: number, direction: 'up' | 'down'): Task[] | null {
  const sorted = [...dayTasks].sort((a, b) => a.seq - b.seq);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= sorted.length || target < 0 || target >= sorted.length) return null;
  const [moved] = sorted.splice(index, 1);
  sorted.splice(target, 0, moved);
  return sorted.map((t, i) => ({...t, seq: i + 1}));
}

// ── Add a task ────────────────────────────────────────────────────────

export interface AddTaskInput {
  title: string;
  minutes: string;
}

export interface AddTaskCheck {
  ok: boolean;
  errors: {title?: string; minutes?: string};
  title: string;
  minutes: number;
}

/** Default for a task with no minutes typed — the desktop column's inline form starts at 30. */
export const DEFAULT_TASK_MINUTES = 30;

/**
 * The UI's first check. The server validates again (house rule); this only
 * stops an obviously empty or impossible request and says why, next to the field.
 */
export function checkAddTask(input: AddTaskInput): AddTaskCheck {
  const title = input.title.trim();
  const raw = input.minutes.trim();
  const errors: AddTaskCheck['errors'] = {};
  if (!title) errors.title = 'Give the task a name.';
  else if (title.length > 200) errors.title = 'Keep the name under 200 characters.';
  let minutes = DEFAULT_TASK_MINUTES;
  if (raw !== '') {
    if (!/^\d+$/.test(raw)) errors.minutes = 'Minutes must be a whole number.';
    else {
      minutes = Number(raw);
      if (minutes < 1) errors.minutes = 'Minutes must be at least 1.';
      else if (minutes > 24 * 60) errors.minutes = 'A task can be at most 24 hours (1440 minutes).';
    }
  }
  return {ok: Object.keys(errors).length === 0, errors, title, minutes};
}

/** Does adding to this person's day need the day created first? (The server's create is idempotent either way.) */
export function timelineFor(timelines: Timeline[], agentId: string, day: string, workspaceId: string): Timeline | undefined {
  return timelines.find((t) => t.agentId === agentId && t.plannedDate === day && t.workspaceId === workspaceId);
}

// ── What a card's "⋯" offers ─────────────────────────────────────────

export type CardAction = 'move_up' | 'move_down' | 'move_to' | 'unassign_job' | 'return_to_unscheduled' | 'remove';

/**
 * The desktop task menu's rules, as a list:
 *  - a published day is locked: no actions (the desktop hides the menu);
 *  - a JOB slot is unassigned as a whole card, behind a confirm (QUE-1);
 *  - only a plain task can go back to Unscheduled or be removed.
 */
export function cardActions(task: Pick<Task, 'workItemId' | 'workTaskId'>, index: number, count: number, published: boolean): CardAction[] {
  if (published) return [];
  const out: CardAction[] = [];
  if (index > 0) out.push('move_up');
  if (index < count - 1) out.push('move_down');
  out.push('move_to');
  const kind = classifyUnscheduleTarget({
    workItemId: task.workItemId ? Number(task.workItemId) : undefined,
    workTaskId: task.workTaskId ? Number(task.workTaskId) : undefined,
  });
  if (kind === 'confirm-job-slot') out.push('unassign_job');
  else if (!task.workItemId) {
    out.push('return_to_unscheduled');
    out.push('remove');
  }
  return out;
}

// ── Publish ───────────────────────────────────────────────────────────

export type PublishState =
  | {kind: 'none'} // no day yet
  | {kind: 'publish'; ready: boolean; reasons: string[]} // reasons is [] when ready
  | {kind: 'republish'}
  | {kind: 'locked'}; // published and sealed (work recorded) — nothing to do

/** The person's day's publish button, from the desktop's own readiness and republish rules. */
export function publishState(timeline: Timeline | undefined, dayTasks: Task[], workspace: Workspace | null): PublishState {
  if (!timeline) return {kind: 'none'};
  if (timeline.status === 'published') return canRepublish(timeline) ? {kind: 'republish'} : {kind: 'locked'};
  const r = getTimelineReadiness(timeline, dayTasks, workspace);
  return {kind: 'publish', ready: r.ready, reasons: r.ready ? [] : r.reasons};
}

// ── Surface tag for events ────────────────────────────────────────────

export type Surface = 'phone' | 'desktop';
export function surfaceFor(width: number): Surface {
  return isPhoneWidth(width) ? 'phone' : 'desktop';
}

// ── The one create-task request (desktop column and phone sheet) ──────

/** The body for `createTask` — built in one place so the phone and the board send the same thing. */
export function taskCreateBody(title: string, duration: number, timelineId: string, assigneeAgentId?: string) {
  return {
    title,
    duration_minutes: duration,
    timeline_id: Number(timelineId),
    ...(assigneeAgentId ? {assignee_agent_id: Number(assigneeAgentId)} : {}),
  };
}

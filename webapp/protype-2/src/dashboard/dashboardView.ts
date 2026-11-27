// DASH-1 (US-DASH-1-05/06) — from the endpoint's rows to what the page
// shows. Pure and tested; the page only lays this out.
//
// The adding-up itself lives in `dashboardModel.ts`. This file decides
// WHICH rows each figure is allowed to see (epic part 12), and puts names
// next to keys:
//   - the process comparison, the per-stage rows and the capture rate see
//     only steps FINISHED IN THE RANGE;
//   - the plan comparison and the version trend see every loaded step, so a
//     card is judged only when all of its steps are finished and recorded;
//   - the five status counts are the server's (`status_now`), because steps
//     nobody has touched are counted in the database and never sent as rows.
//
// NULL IS NOT ZERO. A step whose events were not loaded has no actual here,
// whatever the row says; an expected time that was not loaded is unknown,
// never "no planned time".
import {gapTone, reasonLabel, type GapTone} from '../planner/varianceDisplay';
import {
  captureRate,
  planTotals,
  processTotals,
  stageRows,
  tweakSignal,
  versionTrend,
  type CaptureRate,
  type DashboardCard,
  type DashboardStep,
  type PlanTotals,
  type ProcessTotals,
  type StageRow,
  type StatusCounts,
  type StepStatus,
  type TweakRow,
  type VersionPoint,
} from './dashboardModel';

// ── The endpoint's response (GET dashboard/summary, endpoint 710) ───────

export interface SummaryStep {
  work_task_id: number;
  work_item_id: number;
  journey_map_id: number;
  version_id: number;
  version_no: number;
  stage_key: string;
  stage_label: string;
  lens_key: string;
  status: StepStatus;
  expected_minutes: number | null;
  /** False when this job's expected times were not loaded (no finished work in the range). */
  expected_known: boolean;
  scheduled_minutes: number | null;
  actual_minutes: number | null;
  blocked_minutes: number;
  expected_gap_minutes: number | null;
  expected_gap_pct: number | null;
  scheduled_gap_minutes: number | null;
  scheduled_gap_pct: number | null;
  start_lateness_minutes: number | null;
  is_outlier: boolean;
  warnings: string[];
  card_ref: string;
  steps_on_card: number;
  /** False when the step's activity log was not read (untouched, or finished outside the range). */
  events_loaded: boolean;
  /** When the step last finished or was skipped, in ms. 0 when it has not. */
  ended_at: number;
  in_range: boolean;
  blocked_reason: string;
}

export interface SummaryCard {
  card_ref: string;
  planner_task_id: number;
  timeline_id: number;
  committed_minutes: number | null;
  work_task_ids: number[];
}

export interface SummaryJob {
  id: number;
  title: string;
  status: string;
  workspace_id: number;
}

export interface DashboardSummary {
  range: {from_ms: number; to_ms: number; now_ms: number};
  filters: {workspace_id: number; journey_map_id: number};
  status_now: StatusCounts;
  steps: SummaryStep[];
  cards: SummaryCard[];
  jobs: SummaryJob[];
  maps: Array<{id: number; title: string}>;
  plans: Array<{id: number; name: string}>;
  estimate_failures: number;
}

// ── Date range presets ─────────────────────────────────────────────────

export type RangePreset = 7 | 30 | 90;
export const RANGE_PRESETS: RangePreset[] = [7, 30, 90];
export const DEFAULT_RANGE_PRESET: RangePreset = 30;

const DAY_MS = 86_400_000;

/** Whole UTC days ending today: the clock the server uses (epic part 12.2). */
export function rangeForPreset(days: RangePreset, nowMs: number): {date_from: string; date_to: string} {
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return {date_from: iso(nowMs - days * DAY_MS), date_to: iso(nowMs)};
}

// ── What the page shows ────────────────────────────────────────────────

export function planVsActionLink(jobId: number, jobs: ReadonlyArray<SummaryJob>): string | null {
  const job = jobs.find((j) => j.id === jobId);
  return job ? `/reports/plan-vs-action?plan=${job.workspace_id}&job=${job.id}` : null;
}

export interface StageView extends StageRow {
  stage_label: string;
  map_title: string;
  tone: GapTone;
  /** A job with a finished step at this stage, to open in Plan vs Action. */
  job_id: number | null;
  link: string | null;
}

export interface AttentionStep {
  work_task_id: number;
  stage_label: string;
  job_id: number;
  job_title: string;
  expected_minutes: number | null;
  actual_minutes: number | null;
  probably_forgotten: boolean;
  link: string | null;
}

export interface BlockedGroup {
  reason_label: string;
  steps: AttentionStep[];
}

export interface TweakView extends TweakRow {
  stage_label: string;
  map_title: string;
}

export interface TrendView {
  map_key: string;
  map_title: string;
  versions: VersionPoint[];
}

export interface DashboardView {
  is_empty: boolean;
  metrics: {
    status_now: StatusCounts;
    completed_in_range: number;
    completed_today: number;
    open_jobs: number;
  };
  process: ProcessTotals;
  plan: PlanTotals;
  stages: StageView[];
  capture: CaptureRate;
  trends: TrendView[];
  attention: {
    blocked: BlockedGroup[];
    long_running: AttentionStep[];
    tweaks: TweakView[];
  };
}

const NO_REASON = 'No reason given';
const FORGOTTEN_WARNING = 'W-VAR-003';

function toModelStep(s: SummaryStep): DashboardStep {
  return {
    work_task_id: s.work_task_id,
    work_item_id: s.work_item_id,
    map_key: String(s.journey_map_id),
    version_number: s.version_no,
    stage_key: s.stage_key,
    status: s.status,
    expected_minutes: s.expected_known ? s.expected_minutes : null,
    actual_minutes: s.events_loaded ? s.actual_minutes : null,
  };
}

export function buildDashboard(summary: DashboardSummary): DashboardView {
  const {steps, jobs, maps} = summary;
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const mapTitle = (mapKey: string) => maps.find((m) => String(m.id) === mapKey)?.title || `Work type ${mapKey}`;

  const labelByStage = new Map<string, string>();
  for (const s of steps) {
    const key = `${s.journey_map_id}::${s.stage_key}`;
    if (s.stage_label && !labelByStage.has(key)) labelByStage.set(key, s.stage_label);
  }
  const stageLabel = (mapKey: string, stageKey: string) => labelByStage.get(`${mapKey}::${stageKey}`) || stageKey;

  const allModel = steps.map(toModelStep);
  const inRange = steps.filter((s) => s.in_range);
  const inRangeModel = inRange.map(toModelStep);

  // A card with no committed minutes (an old snapshot) cannot be judged.
  const cards: DashboardCard[] = summary.cards
    .filter((c): c is SummaryCard & {committed_minutes: number} => c.committed_minutes !== null)
    .map((c) => ({card_ref: c.card_ref, committed_minutes: c.committed_minutes, work_task_ids: c.work_task_ids}));

  // ── Task metrics ─────────────────────────────────────────────────────
  const now = summary.range.now_ms;
  const utcMidnight = now - (now % DAY_MS);
  const finishedInRange = inRange.filter((s) => s.status === 'done');
  const metrics = {
    status_now: summary.status_now,
    completed_in_range: finishedInRange.length,
    completed_today: finishedInRange.filter((s) => s.ended_at >= utcMidnight).length,
    open_jobs: jobs.filter((j) => j.status !== 'completed' && j.status !== 'cancelled').length,
  };

  // ── Process, per stage ───────────────────────────────────────────────
  const stages: StageView[] = stageRows(inRangeModel).map((row) => {
    const finishedHere = finishedInRange
      .filter((s) => String(s.journey_map_id) === row.map_key && s.stage_key === row.stage_key)
      .map((s) => s.work_item_id)
      .sort((a, b) => a - b);
    const jobId = finishedHere.length > 0 ? finishedHere[0] : null;
    return {
      ...row,
      stage_label: stageLabel(row.map_key, row.stage_key),
      map_title: mapTitle(row.map_key),
      tone: gapTone(row.gap_minutes, row.gap_pct),
      job_id: jobId,
      link: jobId === null ? null : planVsActionLink(jobId, jobs),
    };
  });

  // ── Needs attention ──────────────────────────────────────────────────
  const attentionStep = (s: SummaryStep): AttentionStep => ({
    work_task_id: s.work_task_id,
    stage_label: s.stage_label || s.stage_key,
    job_id: s.work_item_id,
    job_title: jobById.get(s.work_item_id)?.title || `Job #${s.work_item_id}`,
    expected_minutes: s.expected_known ? s.expected_minutes : null,
    actual_minutes: s.events_loaded ? s.actual_minutes : null,
    probably_forgotten: s.warnings.includes(FORGOTTEN_WARNING),
    link: planVsActionLink(s.work_item_id, jobs),
  });

  const blockedByReason = new Map<string, AttentionStep[]>();
  for (const s of steps) {
    if (s.status !== 'blocked') continue;
    const label = reasonLabel(s.blocked_reason) ?? NO_REASON;
    blockedByReason.set(label, [...(blockedByReason.get(label) ?? []), attentionStep(s)]);
  }
  const blocked: BlockedGroup[] = [...blockedByReason.entries()]
    .map(([reason_label, group]) => ({reason_label, steps: group}))
    .sort((a, b) => b.steps.length - a.steps.length || a.reason_label.localeCompare(b.reason_label));

  const longRunning = inRange
    .filter((s) => s.status === 'done' && (s.is_outlier || s.warnings.includes(FORGOTTEN_WARNING)))
    .map(attentionStep)
    .sort((a, b) => (b.actual_minutes ?? 0) - (a.actual_minutes ?? 0));

  const tweaks: TweakView[] = tweakSignal(cards, allModel).map((row) => ({
    ...row,
    stage_label: stageLabel(row.map_key, row.stage_key),
    map_title: mapTitle(row.map_key),
  }));

  const trends: TrendView[] = versionTrend(cards, allModel).map((t) => ({...t, map_title: mapTitle(t.map_key)}));

  const s = summary.status_now;
  const totalSteps = s.not_started + s.in_progress + s.blocked + s.done + s.skipped;

  return {
    is_empty: totalSteps === 0 && steps.length === 0,
    metrics,
    process: processTotals(inRangeModel),
    plan: planTotals(cards, allModel),
    stages,
    capture: captureRate(inRangeModel),
    trends,
    attention: {blocked, long_running: longRunning, tweaks},
  };
}

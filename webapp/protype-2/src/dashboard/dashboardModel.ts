// DASH-1 (US-DASH-1-02) — the Dashboard's adding-up. Pure functions over
// plain rows, no imports beyond the one display rule it must share.
//
// THIS FILE ONLY ADDS UP. A step's own numbers (its actual minutes, its
// expected minutes) are worked out once, by `variance.ts` and its backend
// twin, and arrive here already computed. If the Dashboard and the per-job
// report ever disagree about one step, the fault is in what was passed in,
// never in a second copy of the rule living here (epic part 4).
//
// TWO COMPARISONS, NEVER BLENDED (D-3, and BLK-1 before it):
//   PROCESS  a STEP's actual against what the map expected.
//            "Is the map's estimate right?"
//   PLAN     a CARD's actual against what the planner committed on the day.
//            "Did we do what we committed to?"
// A card can hold several steps and a planner's tweak belongs to the card,
// so a card's minutes are never copied down onto its steps.
//
// NULL IS NOT ZERO, the same rule as `varianceDisplay.ts`. A step finished
// without a start has an unknown actual; it is counted as "not captured" and
// kept out of every sum, never added in as a zero.
//
// The backend twin is `variance/range_report` (story 03); the fixtures in
// `dashboardModel.test.ts` pin both sides to the same numbers.
import {gapTone, type GapTone} from '../planner/varianceDisplay';

/** D-5: a total, a stage, a version or a tweak signal needs this many samples to show a number. */
export const MIN_SAMPLE = 5;
/** D-4 / PRD §12: share of finished steps that must have both a start and an end. */
export const CAPTURE_TARGET_PCT = 95;

export type StepStatus = 'not_started' | 'in_progress' | 'blocked' | 'done' | 'skipped';

export interface DashboardStep {
  work_task_id: number;
  work_item_id: number;
  /** The work type: a stable id for the journey map, as text. */
  map_key: string;
  /** The pinned map version's number. */
  version_number: number;
  stage_key: string;
  status: StepStatus;
  /** From the pinned version. Null when the map gave this step no time. */
  expected_minutes: number | null;
  /** Start to done by the clock. Null until finished, or when finished without a start. */
  actual_minutes: number | null;
}

/** One published card: what the planner committed, and the steps it holds. */
export interface DashboardCard {
  card_ref: string;
  committed_minutes: number;
  work_task_ids: ReadonlyArray<number>;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function pct(part: number, whole: number): number | null {
  return whole === 0 ? null : round1((part / whole) * 100);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function byId(steps: ReadonlyArray<DashboardStep>): Map<number, DashboardStep> {
  return new Map(steps.map((s) => [s.work_task_id, s]));
}

// ── Task metrics ───────────────────────────────────────────────────────

export type StatusCounts = Record<StepStatus, number>;

export function statusCounts(steps: ReadonlyArray<DashboardStep>): StatusCounts {
  const counts: StatusCounts = {not_started: 0, in_progress: 0, blocked: 0, done: 0, skipped: 0};
  for (const s of steps) counts[s.status] += 1;
  return counts;
}

// ── Process: step actual against the map's expected ────────────────────

/** A step is in the process comparison only when it is done and both numbers are known. */
function isCounted(s: DashboardStep): s is DashboardStep & {expected_minutes: number; actual_minutes: number} {
  return s.status === 'done' && s.actual_minutes !== null && s.expected_minutes !== null;
}

/** Over / under / on track for one step, by the SAME band Plan vs Action uses (D-8). */
export function stepTone(s: DashboardStep): GapTone {
  if (!isCounted(s)) return 'unknown';
  const gap = s.actual_minutes - s.expected_minutes;
  return gapTone(gap, s.expected_minutes === 0 ? null : (gap / s.expected_minutes) * 100);
}

export interface ProcessTotals {
  /** Done steps with both an actual and an expected. */
  counted: number;
  expected_minutes: number;
  actual_minutes: number;
  /** actual − expected. Null when there is not enough data. */
  gap_minutes: number | null;
  /** Null when there is not enough data, or expected adds up to zero. */
  gap_pct: number | null;
  over: number;
  under: number;
  on_track: number;
  share_over_pct: number | null;
  /** Done steps the map gave no time for. Counted, never guessed. */
  no_planned_time: number;
  /** Done steps with no recorded actual (finished without a start). */
  not_captured: number;
  insufficient_data: boolean;
}

export function processTotals(steps: ReadonlyArray<DashboardStep>): ProcessTotals {
  let counted = 0;
  let expected = 0;
  let actual = 0;
  let over = 0;
  let under = 0;
  let onTrack = 0;
  let noPlannedTime = 0;
  let notCaptured = 0;

  for (const s of steps) {
    if (s.status !== 'done') continue;
    if (s.actual_minutes === null) {
      notCaptured += 1;
      continue;
    }
    if (s.expected_minutes === null) {
      noPlannedTime += 1;
      continue;
    }
    counted += 1;
    expected += s.expected_minutes;
    actual += s.actual_minutes;
    const tone = stepTone(s);
    if (tone === 'over') over += 1;
    else if (tone === 'under') under += 1;
    else onTrack += 1;
  }

  const insufficient = counted < MIN_SAMPLE;
  return {
    counted,
    expected_minutes: expected,
    actual_minutes: actual,
    gap_minutes: insufficient ? null : actual - expected,
    gap_pct: insufficient ? null : pct(actual - expected, expected),
    over,
    under,
    on_track: onTrack,
    share_over_pct: insufficient ? null : pct(over, counted),
    no_planned_time: noPlannedTime,
    not_captured: notCaptured,
    insufficient_data: insufficient,
  };
}

export interface StageRow extends ProcessTotals {
  map_key: string;
  stage_key: string;
}

/**
 * The process comparison per stage of each work type, worst first.
 * Stages without enough data come last: they are shown, never hidden, so a
 * missing stage is never mistaken for a stage with no problem.
 */
export function stageRows(steps: ReadonlyArray<DashboardStep>): StageRow[] {
  const groups = new Map<string, {map_key: string; stage_key: string; steps: DashboardStep[]}>();
  for (const s of steps) {
    const key = `${s.map_key}::${s.stage_key}`;
    const group = groups.get(key) ?? {map_key: s.map_key, stage_key: s.stage_key, steps: []};
    group.steps.push(s);
    groups.set(key, group);
  }

  const rows: StageRow[] = [...groups.values()]
    .map((g) => ({map_key: g.map_key, stage_key: g.stage_key, ...processTotals(g.steps)}))
    .filter((r) => r.counted > 0 || r.no_planned_time > 0 || r.not_captured > 0);

  const rank = (r: StageRow) => (r.insufficient_data ? 2 : r.gap_pct === null ? 1 : 0);
  return rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.gap_pct ?? 0) - (a.gap_pct ?? 0) ||
      a.map_key.localeCompare(b.map_key) ||
      a.stage_key.localeCompare(b.stage_key),
  );
}

// ── Plan: card actual against what the planner committed ───────────────

export interface CardPlanGap {
  card_ref: string;
  committed_minutes: number;
  /** Summed from the card's steps. Never stored on the card. */
  actual_minutes: number;
  gap_minutes: number;
  gap_pct: number | null;
}

/**
 * One card's plan gap, or null when it cannot be judged honestly: any step
 * unfinished, skipped, unrecorded or not loaded. A half-finished card is
 * never reported as under plan.
 */
export function cardPlanGap(card: DashboardCard, steps: ReadonlyArray<DashboardStep> | Map<number, DashboardStep>): CardPlanGap | null {
  const lookup = steps instanceof Map ? steps : byId(steps);
  if (card.work_task_ids.length === 0) return null;

  let actual = 0;
  for (const id of card.work_task_ids) {
    const s = lookup.get(id);
    if (!s || s.status !== 'done' || s.actual_minutes === null) return null;
    actual += s.actual_minutes;
  }
  const gap = actual - card.committed_minutes;
  return {
    card_ref: card.card_ref,
    committed_minutes: card.committed_minutes,
    actual_minutes: actual,
    gap_minutes: gap,
    gap_pct: pct(gap, card.committed_minutes),
  };
}

export interface PlanTotals {
  /** Published cards looked at. */
  cards: number;
  /** Cards whose every step is done and recorded. */
  counted: number;
  committed_minutes: number;
  actual_minutes: number;
  gap_minutes: number | null;
  gap_pct: number | null;
  insufficient_data: boolean;
}

export function planTotals(cards: ReadonlyArray<DashboardCard>, steps: ReadonlyArray<DashboardStep>): PlanTotals {
  const lookup = byId(steps);
  let counted = 0;
  let committed = 0;
  let actual = 0;
  for (const c of cards) {
    const gap = cardPlanGap(c, lookup);
    if (!gap) continue;
    counted += 1;
    committed += gap.committed_minutes;
    actual += gap.actual_minutes;
  }
  const insufficient = counted < MIN_SAMPLE;
  return {
    cards: cards.length,
    counted,
    committed_minutes: committed,
    actual_minutes: actual,
    gap_minutes: insufficient ? null : actual - committed,
    gap_pct: insufficient ? null : pct(actual - committed, committed),
    insufficient_data: insufficient,
  };
}

// ── Goals ──────────────────────────────────────────────────────────────

export interface CaptureRate {
  /** Finished steps. Skipped steps are not finished work. */
  done: number;
  /** Of those, the ones with both a start and an end. */
  captured: number;
  pct: number | null;
  target_pct: number;
  meets_target: boolean | null;
  insufficient_data: boolean;
}

export function captureRate(steps: ReadonlyArray<DashboardStep>): CaptureRate {
  let done = 0;
  let captured = 0;
  for (const s of steps) {
    if (s.status !== 'done') continue;
    done += 1;
    if (s.actual_minutes !== null) captured += 1;
  }
  const insufficient = done < MIN_SAMPLE;
  // Judged on the exact ratio, not the rounded figure: 94.96% must not pass as "95.0".
  const meets = insufficient ? null : captured * 100 >= CAPTURE_TARGET_PCT * done;
  return {
    done,
    captured,
    pct: insufficient ? null : pct(captured, done),
    target_pct: CAPTURE_TARGET_PCT,
    meets_target: meets,
    insufficient_data: insufficient,
  };
}

export type TrendDirection = 'better' | 'worse' | 'same';

export interface VersionPoint {
  version_number: number;
  /** Cards with a plan gap on this version. */
  counted: number;
  /** The middle plan gap, sign ignored. Null when there is not enough data. */
  typical_gap_minutes: number | null;
  /** Against the last earlier version that had numbers. Null for the first, and for a thin version. */
  direction: TrendDirection | null;
  insufficient_data: boolean;
}

export interface VersionTrend {
  map_key: string;
  versions: VersionPoint[];
}

/** The one version a card belongs to, or null when its steps span versions or work types. */
function cardVersion(card: DashboardCard, lookup: Map<number, DashboardStep>): {map_key: string; version_number: number} | null {
  let found: {map_key: string; version_number: number} | null = null;
  for (const id of card.work_task_ids) {
    const s = lookup.get(id);
    if (!s) return null;
    if (found === null) found = {map_key: s.map_key, version_number: s.version_number};
    else if (found.map_key !== s.map_key || found.version_number !== s.version_number) return null;
  }
  return found;
}

/**
 * Plan accuracy per map version (PRD §12): the middle plan gap, sign
 * ignored, oldest version first. A version with too few cards is shown as
 * "not enough data" and is never a point other versions are judged against.
 */
export function versionTrend(cards: ReadonlyArray<DashboardCard>, steps: ReadonlyArray<DashboardStep>): VersionTrend[] {
  const lookup = byId(steps);
  const gapsByMap = new Map<string, Map<number, number[]>>();

  for (const c of cards) {
    const gap = cardPlanGap(c, lookup);
    const version = cardVersion(c, lookup);
    if (!gap || !version) continue;
    const versions = gapsByMap.get(version.map_key) ?? new Map<number, number[]>();
    const gaps = versions.get(version.version_number) ?? [];
    gaps.push(Math.abs(gap.gap_minutes));
    versions.set(version.version_number, gaps);
    gapsByMap.set(version.map_key, versions);
  }

  return [...gapsByMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([map_key, versions]) => {
      let previous: number | null = null;
      const points: VersionPoint[] = [...versions.entries()]
        .sort(([a], [b]) => a - b)
        .map(([version_number, gaps]) => {
          if (gaps.length < MIN_SAMPLE) {
            return {version_number, counted: gaps.length, typical_gap_minutes: null, direction: null, insufficient_data: true};
          }
          const typical = median(gaps);
          const direction: TrendDirection | null =
            previous === null ? null : typical < previous ? 'better' : typical > previous ? 'worse' : 'same';
          previous = typical;
          return {version_number, counted: gaps.length, typical_gap_minutes: typical, direction, insufficient_data: false};
        });
      return {map_key, versions: points};
    });
}

// ── Needs attention: stages the planner keeps re-timing ────────────────

export interface TweakRow {
  map_key: string;
  stage_key: string;
  /** Published cards touching this stage whose expected time is known. */
  cards: number;
  /** Of those, cards committed at something other than the map's expected sum. */
  tweaked: number;
  share_pct: number;
  /** The middle change, in minutes, over the re-timed cards. Positive = given more time. */
  typical_change_minutes: number;
}

/**
 * "The map is probably wrong here" (PRD §9, VAR-1 story 04). Compared at
 * CARD level: committed minutes against the sum of the card's steps'
 * expected minutes. A card with any step of unknown expected time cannot be
 * judged, so it is left out entirely rather than counted as "not re-timed".
 * Only stages with enough cards and at least one re-timed card are listed.
 */
export function tweakSignal(cards: ReadonlyArray<DashboardCard>, steps: ReadonlyArray<DashboardStep>): TweakRow[] {
  const lookup = byId(steps);
  const groups = new Map<string, {map_key: string; stage_key: string; cards: number; changes: number[]}>();

  for (const c of cards) {
    if (c.work_task_ids.length === 0) continue;
    let expected = 0;
    let judgeable = true;
    const stages = new Map<string, {map_key: string; stage_key: string}>();
    for (const id of c.work_task_ids) {
      const s = lookup.get(id);
      if (!s || s.expected_minutes === null) {
        judgeable = false;
        break;
      }
      expected += s.expected_minutes;
      stages.set(`${s.map_key}::${s.stage_key}`, {map_key: s.map_key, stage_key: s.stage_key});
    }
    if (!judgeable) continue;

    const change = c.committed_minutes - expected;
    for (const [key, stage] of stages) {
      const group = groups.get(key) ?? {...stage, cards: 0, changes: []};
      group.cards += 1;
      if (change !== 0) group.changes.push(change);
      groups.set(key, group);
    }
  }

  return [...groups.values()]
    .filter((g) => g.cards >= MIN_SAMPLE && g.changes.length > 0)
    .map((g) => ({
      map_key: g.map_key,
      stage_key: g.stage_key,
      cards: g.cards,
      tweaked: g.changes.length,
      share_pct: round1((g.changes.length / g.cards) * 100),
      typical_change_minutes: median(g.changes),
    }))
    .sort(
      (a, b) => b.share_pct - a.share_pct || a.map_key.localeCompare(b.map_key) || a.stage_key.localeCompare(b.stage_key),
    );
}

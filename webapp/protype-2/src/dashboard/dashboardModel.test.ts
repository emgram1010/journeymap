// DASH-1 (US-DASH-1-02) — the Dashboard's adding-up, pinned by hand-worked
// values. Test ids match the epic's test plan (UT-DASH-1-01 … 11).
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAPTURE_TARGET_PCT,
  MIN_SAMPLE,
  captureRate,
  cardPlanGap,
  planTotals,
  processTotals,
  stageRows,
  statusCounts,
  stepTone,
  tweakSignal,
  versionTrend,
  type DashboardCard,
  type DashboardStep,
} from './dashboardModel';

let nextId = 1;
const step = (over: Partial<DashboardStep> = {}): DashboardStep => ({
  work_task_id: over.work_task_id ?? nextId++,
  work_item_id: over.work_item_id ?? 1,
  map_key: over.map_key ?? 'map-1',
  version_number: over.version_number ?? 1,
  stage_key: over.stage_key ?? 's1',
  status: over.status ?? 'done',
  expected_minutes: over.expected_minutes === undefined ? 30 : over.expected_minutes,
  actual_minutes: over.actual_minutes === undefined ? 30 : over.actual_minutes,
});

const done = (expected: number | null, actual: number | null, over: Partial<DashboardStep> = {}) =>
  step({...over, status: 'done', expected_minutes: expected, actual_minutes: actual});

/** One card holding the given steps. */
const card = (ref: string, committed: number, steps: DashboardStep[]): DashboardCard => ({
  card_ref: ref,
  committed_minutes: committed,
  work_task_ids: steps.map((s) => s.work_task_id),
});

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value as Record<string, unknown>).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// The 12 fixed rows of UT-DASH-1-01. Expected sums to 425, actual to 477.
const TWELVE: Array<[number, number]> = [
  [30, 40], // +10, 33.3% → over
  [30, 30], // on track
  [20, 21], // +1 → on track
  [60, 66], // exactly 10% → on track
  [100, 111], // 11% → over
  [10, 11], // 10% → on track
  [45, 30], // −15, −33.3% → under
  [15, 15], // on track
  [25, 50], // +25 → over
  [40, 38], // −5% → on track
  [30, 45], // +15 → over
  [20, 20], // on track
];
const twelve = () => TWELVE.map(([e, a]) => done(e, a));

test('UT-DASH-1-01: process totals over 12 fixed rows match the hand-worked values', () => {
  const t = processTotals(twelve());
  assert.equal(t.insufficient_data, false);
  assert.equal(t.counted, 12);
  assert.equal(t.expected_minutes, 425);
  assert.equal(t.actual_minutes, 477);
  assert.equal(t.gap_minutes, 52);
  assert.equal(t.gap_pct, 12.2); // 52 / 425 = 12.235…
  assert.equal(t.over, 4);
  assert.equal(t.under, 1);
  assert.equal(t.on_track, 7);
  assert.equal(t.share_over_pct, 33.3); // 4 of 12
  assert.equal(t.no_planned_time, 0);
  assert.equal(t.not_captured, 0);
});

test('UT-DASH-1-01: status counts cover all five statuses, including the empty ones', () => {
  const counts = statusCounts([
    step({status: 'done'}),
    step({status: 'done'}),
    step({status: 'in_progress', actual_minutes: null}),
    step({status: 'not_started', actual_minutes: null}),
    step({status: 'skipped', actual_minutes: null}),
  ]);
  assert.deepEqual(counts, {not_started: 1, in_progress: 1, blocked: 0, done: 2, skipped: 1});
});

test('UT-DASH-1-02: "over" uses the same band as Plan vs Action (10%, or under 2 minutes)', () => {
  assert.equal(stepTone(done(60, 66)), 'on_track'); // exactly 10%
  assert.equal(stepTone(done(1000, 1101)), 'over'); // 10.1%
  assert.equal(stepTone(done(10, 11.9)), 'on_track'); // 19%, but only 1.9 minutes
  assert.equal(stepTone(done(60, 40)), 'under');
  assert.equal(stepTone(done(30, null)), 'unknown');
});

test('UT-DASH-1-03: 4 samples is not enough data; 5 is', () => {
  const four = processTotals([done(30, 40), done(30, 40), done(30, 40), done(30, 40)]);
  assert.equal(four.insufficient_data, true);
  assert.equal(four.counted, 4);
  assert.equal(four.gap_minutes, null);
  assert.equal(four.gap_pct, null);
  assert.equal(four.share_over_pct, null);

  const five = processTotals([done(30, 40), done(30, 40), done(30, 40), done(30, 40), done(30, 40)]);
  assert.equal(five.insufficient_data, false);
  assert.equal(five.gap_minutes, 50);
  assert.equal(five.gap_pct, 33.3);
  assert.equal(MIN_SAMPLE, 5);
});

test('UT-DASH-1-03: a stage with 4 completed steps is listed as not enough data, after the stages that have numbers', () => {
  const steps = [
    ...[1, 2, 3, 4].map(() => done(30, 60, {stage_key: 's-thin'})),
    ...[1, 2, 3, 4, 5].map(() => done(30, 33, {stage_key: 's-ok'})),
    ...[1, 2, 3, 4, 5].map(() => done(30, 45, {stage_key: 's-worst'})),
  ];
  const rows = stageRows(steps);
  assert.deepEqual(
    rows.map((r) => [r.stage_key, r.insufficient_data, r.gap_pct]),
    [
      ['s-worst', false, 50],
      ['s-ok', false, 10],
      ['s-thin', true, null],
    ],
  );
});

test('UT-DASH-1-03: the same stage key on two work types is two rows, never merged', () => {
  const steps = [
    ...[1, 2, 3, 4, 5].map(() => done(30, 45, {map_key: 'map-1', stage_key: 's1'})),
    ...[1, 2, 3, 4, 5].map(() => done(30, 30, {map_key: 'map-2', stage_key: 's1'})),
  ];
  const rows = stageRows(steps);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.map_key), ['map-1', 'map-2']);
});

test('UT-DASH-1-04: a done step with no expected time is left out of the gap and counted on its own', () => {
  const t = processTotals([...twelve(), done(null, 25), done(null, 10)]);
  assert.equal(t.counted, 12);
  assert.equal(t.expected_minutes, 425);
  assert.equal(t.actual_minutes, 477);
  assert.equal(t.no_planned_time, 2);
});

test('UT-DASH-1-04: an expected time of zero never divides by zero', () => {
  const t = processTotals([done(0, 5), done(0, 5), done(0, 5), done(0, 5), done(0, 5)]);
  assert.equal(t.insufficient_data, false);
  assert.equal(t.gap_minutes, 25);
  assert.equal(t.gap_pct, null);
});

test('UT-DASH-1-05: done without a start is "not captured", never zero minutes', () => {
  const t = processTotals([...twelve(), done(30, null), done(30, null)]);
  assert.equal(t.counted, 12);
  assert.equal(t.actual_minutes, 477); // the two unknowns add nothing, and are not zeros in the average
  assert.equal(t.not_captured, 2);
});

test('UT-DASH-1-05: skipped and unfinished steps are never in planned vs actual', () => {
  const t = processTotals([
    ...twelve(),
    step({status: 'skipped', expected_minutes: 30, actual_minutes: 5}),
    step({status: 'in_progress', expected_minutes: 30, actual_minutes: null}),
    step({status: 'not_started', expected_minutes: 30, actual_minutes: null}),
  ]);
  assert.equal(t.counted, 12);
  assert.equal(t.expected_minutes, 425);
  assert.equal(t.not_captured, 0);
});

test('UT-DASH-1-06: 37 of 40 captured is 92.5%, below the 95% target', () => {
  const steps = [
    ...Array.from({length: 37}, () => done(30, 30)),
    ...Array.from({length: 3}, () => done(30, null)),
    step({status: 'skipped', actual_minutes: null}), // not a finished step; not in the rate
  ];
  const rate = captureRate(steps);
  assert.deepEqual(rate, {
    done: 40,
    captured: 37,
    pct: 92.5,
    target_pct: 95,
    meets_target: false,
    insufficient_data: false,
  });
  assert.equal(CAPTURE_TARGET_PCT, 95);
});

test('UT-DASH-1-06: exactly 95% meets the target; under 5 finished steps is not enough data', () => {
  const steps = [...Array.from({length: 19}, () => done(30, 30)), done(30, null)];
  assert.equal(captureRate(steps).meets_target, true);

  const thin = captureRate([done(30, 30), done(30, 30)]);
  assert.equal(thin.insufficient_data, true);
  assert.equal(thin.pct, null);
  assert.equal(thin.meets_target, null);
});

test('UT-DASH-1-10: a 90-minute card with three done steps (40, 30, 35) is +15 for the card', () => {
  const steps = [done(30, 40), done(30, 30), done(30, 35)];
  const gap = cardPlanGap(card('pt-1', 90, steps), steps);
  assert.deepEqual(gap, {
    card_ref: 'pt-1',
    committed_minutes: 90,
    actual_minutes: 105,
    gap_minutes: 15,
    gap_pct: 16.7,
  });
  // No step is ever compared against the card's 90 minutes: the process
  // side still judges each step against its own 30.
  const t = processTotals([...steps, done(30, 30), done(30, 30)]);
  assert.equal(t.expected_minutes, 150);
});

test('UT-DASH-1-11: a card with an unfinished or unrecorded step has no plan gap', () => {
  const unfinished = [done(30, 40), done(30, 30), step({status: 'in_progress', actual_minutes: null})];
  assert.equal(cardPlanGap(card('pt-1', 90, unfinished), unfinished), null);

  const unrecorded = [done(30, 40), done(30, null)];
  assert.equal(cardPlanGap(card('pt-2', 60, unrecorded), unrecorded), null);

  const skipped = [done(30, 40), step({status: 'skipped', actual_minutes: 2})];
  assert.equal(cardPlanGap(card('pt-3', 60, skipped), skipped), null);

  // A card pointing at a step that was not loaded is unknown, not zero.
  const known = [done(30, 40)];
  assert.equal(cardPlanGap({card_ref: 'pt-4', committed_minutes: 60, work_task_ids: [known[0].work_task_id, 999_999]}, known), null);
  assert.equal(cardPlanGap({card_ref: 'pt-5', committed_minutes: 60, work_task_ids: []}, known), null);
});

test('UT-DASH-1-11: such cards are left out of the plan total, which needs 5 counted cards', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  // Five whole cards: committed 30, actual 40 each.
  for (let i = 0; i < 5; i += 1) {
    const s = done(30, 40);
    steps.push(s);
    cards.push(card(`pt-${i}`, 30, [s]));
  }
  // One half-finished card that must not count.
  const half = [done(30, 500), step({status: 'not_started', actual_minutes: null})];
  steps.push(...half);
  cards.push(card('pt-half', 60, half));

  const t = planTotals(cards, steps);
  assert.deepEqual(t, {
    cards: 6,
    counted: 5,
    committed_minutes: 150,
    actual_minutes: 200,
    gap_minutes: 50,
    gap_pct: 33.3,
    insufficient_data: false,
  });

  const thin = planTotals(cards.slice(0, 4), steps);
  assert.equal(thin.insufficient_data, true);
  assert.equal(thin.gap_minutes, null);
});

/** `count` single-step cards on one version, each `gap` minutes away from a 30-minute commitment. */
function versionCards(version: number, gaps: number[], steps: DashboardStep[], cards: DashboardCard[], mapKey = 'map-1') {
  gaps.forEach((g, i) => {
    const s = done(30, 30 + g, {version_number: version, map_key: mapKey});
    steps.push(s);
    cards.push(card(`v${version}-${mapKey}-${i}`, 30, [s]));
  });
}

test('UT-DASH-1-07: the trend is the middle plan gap per version, sign ignored, oldest first', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  versionCards(3, [20, -20, 10, 30, 40], steps, cards); // |gaps| 10 20 20 30 40 → 20
  versionCards(4, [5, 5, 5, 5, 5], steps, cards); // → 5
  versionCards(5, [10, -10, 2, 4, 50], steps, cards); // |gaps| 2 4 10 10 50 → 10

  const [trend] = versionTrend(cards, steps);
  assert.equal(trend.map_key, 'map-1');
  assert.deepEqual(
    trend.versions.map((v) => [v.version_number, v.counted, v.typical_gap_minutes, v.direction]),
    [
      [3, 5, 20, null], // nothing earlier to compare with
      [4, 5, 5, 'better'],
      [5, 5, 10, 'worse'],
    ],
  );
});

test('UT-DASH-1-07: a thin version shows as not enough data and is skipped when judging better or worse', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  versionCards(3, [20, 20, 20, 20, 20], steps, cards);
  versionCards(4, [1, 1], steps, cards); // only 2 cards
  versionCards(5, [10, 10, 10, 10, 10], steps, cards);

  const [trend] = versionTrend(cards, steps);
  assert.deepEqual(
    trend.versions.map((v) => [v.version_number, v.insufficient_data, v.typical_gap_minutes, v.direction]),
    [
      [3, false, 20, null],
      [4, true, null, null],
      [5, false, 10, 'better'], // against version 3, the last one with numbers
    ],
  );
});

test('UT-DASH-1-07: each work type has its own trend', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  versionCards(1, [5, 5, 5, 5, 5], steps, cards, 'map-b');
  versionCards(1, [9, 9, 9, 9, 9], steps, cards, 'map-a');
  const trends = versionTrend(cards, steps);
  assert.deepEqual(trends.map((t) => [t.map_key, t.versions[0].typical_gap_minutes]), [
    ['map-a', 9],
    ['map-b', 5],
  ]);
});

test('UT-DASH-1-08: a stage re-timed on 5 of 6 cards is listed with its share and typical change', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  const committed = [45, 45, 40, 50, 60, 30]; // the map expects 30 → +15 +15 +10 +20 +30, and one untouched
  committed.forEach((c, i) => {
    const s = step({stage_key: 's2', status: 'not_started', expected_minutes: 30, actual_minutes: null});
    steps.push(s);
    cards.push(card(`pt-${i}`, c, [s]));
  });

  assert.deepEqual(tweakSignal(cards, steps), [
    {map_key: 'map-1', stage_key: 's2', cards: 6, tweaked: 5, share_pct: 83.3, typical_change_minutes: 15},
  ]);
});

test('UT-DASH-1-08: a stage with only 3 published cards is not listed, and neither is one nobody re-timed', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  for (let i = 0; i < 3; i += 1) {
    const s = step({stage_key: 's-thin', expected_minutes: 30});
    steps.push(s);
    cards.push(card(`thin-${i}`, 60, [s]));
  }
  for (let i = 0; i < 6; i += 1) {
    const s = step({stage_key: 's-untouched', expected_minutes: 30});
    steps.push(s);
    cards.push(card(`same-${i}`, 30, [s]));
  }
  assert.deepEqual(tweakSignal(cards, steps), []);
});

test('UT-DASH-1-08: a card whose expected time is unknown is never counted as "not re-timed"', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  for (let i = 0; i < 5; i += 1) {
    const s = step({stage_key: 's2', expected_minutes: 30});
    steps.push(s);
    cards.push(card(`pt-${i}`, 45, [s]));
  }
  for (let i = 0; i < 4; i += 1) {
    const s = step({stage_key: 's2', expected_minutes: null});
    steps.push(s);
    cards.push(card(`unknown-${i}`, 45, [s]));
  }
  const [row] = tweakSignal(cards, steps);
  assert.equal(row.cards, 5); // the four unknowns are not in the denominator
  assert.equal(row.share_pct, 100);
});

test('UT-DASH-1-08: a multi-step card is compared against the sum of its steps, and counts for each stage it touches', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  for (let i = 0; i < 5; i += 1) {
    const a = step({stage_key: 's1', expected_minutes: 30});
    const b = step({stage_key: 's2', expected_minutes: 60});
    steps.push(a, b);
    cards.push(card(`pt-${i}`, 120, [a, b])); // 90 expected → +30
  }
  assert.deepEqual(tweakSignal(cards, steps), [
    {map_key: 'map-1', stage_key: 's1', cards: 5, tweaked: 5, share_pct: 100, typical_change_minutes: 30},
    {map_key: 'map-1', stage_key: 's2', cards: 5, tweaked: 5, share_pct: 100, typical_change_minutes: 30},
  ]);
});

test('UT-DASH-1-09: frozen input, same call twice: same output and nothing mutated', () => {
  const steps: DashboardStep[] = [];
  const cards: DashboardCard[] = [];
  versionCards(1, [5, -5, 10, 20, 0, 3], steps, cards);
  deepFreeze(steps);
  deepFreeze(cards);

  const run = () => ({
    counts: statusCounts(steps),
    process: processTotals(steps),
    stages: stageRows(steps),
    plan: planTotals(cards, steps),
    capture: captureRate(steps),
    trend: versionTrend(cards, steps),
    tweaks: tweakSignal(cards, steps),
  });
  assert.deepEqual(run(), run());
});

test('nothing at all: every function answers without throwing', () => {
  assert.deepEqual(statusCounts([]), {not_started: 0, in_progress: 0, blocked: 0, done: 0, skipped: 0});
  assert.equal(processTotals([]).insufficient_data, true);
  assert.deepEqual(stageRows([]), []);
  assert.equal(planTotals([], []).insufficient_data, true);
  assert.equal(captureRate([]).insufficient_data, true);
  assert.deepEqual(versionTrend([], []), []);
  assert.deepEqual(tweakSignal([], []), []);
});

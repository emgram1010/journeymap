// DASH-1 (US-DASH-1-05/06) — what the Dashboard page shows, built from the
// endpoint's rows. The row shape below is the one `GET dashboard/summary`
// (endpoint 710) really returns (copied from a live response, 2026-11-26).
import assert from 'node:assert/strict';
import test from 'node:test';
import {buildDashboard, planVsActionLink, rangeForPreset, type DashboardSummary, type SummaryStep} from './dashboardView';
import {DEFINITIONS, definitionFor} from './dashboardDefinitions';

const DAY = 86_400_000;
// A realistic clock (never 0): 2026-11-26 12:00 UTC.
const NOW = Date.UTC(2026, 10, 26, 12, 0, 0);
const FROM = NOW - 30 * DAY;

let nextId = 1000;
const step = (over: Partial<SummaryStep> = {}): SummaryStep => ({
  work_task_id: over.work_task_id ?? nextId++,
  work_item_id: 143,
  journey_map_id: 261,
  version_id: 28,
  version_no: 1,
  stage_key: 's1',
  stage_label: 'Prepare',
  lens_key: 'lens-2',
  status: 'done',
  expected_minutes: 30,
  expected_known: true,
  scheduled_minutes: null,
  actual_minutes: 30,
  blocked_minutes: 0,
  expected_gap_minutes: 0,
  expected_gap_pct: 0,
  scheduled_gap_minutes: null,
  scheduled_gap_pct: null,
  start_lateness_minutes: null,
  is_outlier: false,
  warnings: [],
  card_ref: '',
  steps_on_card: 1,
  events_loaded: true,
  ended_at: NOW - 2 * DAY,
  in_range: true,
  blocked_reason: '',
  ...over,
});

const summary = (over: Partial<DashboardSummary> = {}): DashboardSummary => ({
  range: {from_ms: FROM, to_ms: NOW, now_ms: NOW},
  filters: {workspace_id: 0, journey_map_id: 0},
  status_now: {not_started: 0, in_progress: 0, blocked: 0, done: 0, skipped: 0},
  steps: [],
  cards: [],
  jobs: [{id: 143, title: 'Deliver the order', status: 'open', workspace_id: 44}],
  maps: [{id: 261, title: 'Delivery'}],
  plans: [{id: 44, name: 'Week 48'}],
  estimate_failures: 0,
  ...over,
});

test('rangeForPreset: whole UTC days ending today', () => {
  assert.deepEqual(rangeForPreset(7, NOW), {date_from: '2026-11-19', date_to: '2026-11-26'});
  assert.deepEqual(rangeForPreset(30, NOW), {date_from: '2026-10-27', date_to: '2026-11-26'});
  assert.deepEqual(rangeForPreset(90, NOW), {date_from: '2026-08-28', date_to: '2026-11-26'});
});

test('task metrics: status counts come from the server; done-in-range and done-today come from the rows', () => {
  const view = buildDashboard(
    summary({
      status_now: {not_started: 212, in_progress: 2, blocked: 1, done: 40, skipped: 3},
      steps: [
        step({ended_at: NOW - 60_000}), // today
        step({ended_at: NOW - 13 * 3_600_000}), // yesterday 23:00 UTC
        step({ended_at: NOW - 5 * DAY}),
        step({in_range: false, events_loaded: false, actual_minutes: null, ended_at: NOW - 200 * DAY}), // finished before the range
        step({status: 'skipped', actual_minutes: 1, ended_at: NOW - DAY}),
      ],
      jobs: [
        {id: 143, title: 'A', status: 'open', workspace_id: 44},
        {id: 144, title: 'B', status: 'in_progress', workspace_id: 44},
        {id: 145, title: 'C', status: 'completed', workspace_id: 44},
      ],
    }),
  );
  assert.deepEqual(view.metrics.status_now, {not_started: 212, in_progress: 2, blocked: 1, done: 40, skipped: 3});
  assert.equal(view.metrics.completed_in_range, 3);
  assert.equal(view.metrics.completed_today, 1);
  assert.equal(view.metrics.open_jobs, 2);
});

test('process comparison uses only steps finished in the range', () => {
  const inRange = [30, 30, 30, 30, 30].map((e) => step({expected_minutes: e, actual_minutes: 45}));
  const outOfRange = step({in_range: false, events_loaded: false, actual_minutes: null});
  const view = buildDashboard(summary({steps: [...inRange, outOfRange]}));
  assert.equal(view.process.counted, 5);
  assert.equal(view.process.gap_minutes, 75);
  assert.equal(view.process.gap_pct, 50);
  assert.equal(view.process.not_captured, 0, 'a step finished outside the range is not "not captured"');
});

test('stage rows carry the stage and work-type names, and a link to a job', () => {
  const steps = [1, 2, 3, 4, 5].map((i) => step({work_item_id: 143 + (i % 2), actual_minutes: 45, stage_key: 's2', stage_label: 'Deliver'}));
  const [row] = buildDashboard(summary({steps})).stages;
  assert.equal(row.stage_label, 'Deliver');
  assert.equal(row.map_title, 'Delivery');
  assert.equal(row.gap_pct, 50);
  assert.equal(row.tone, 'over');
  assert.equal(row.job_id, 143, 'opens a job that has a finished step at this stage');
});

test('a stage with no label falls back to its key, and an unknown work type to its number', () => {
  const steps = [1, 2, 3, 4, 5].map(() => step({stage_label: '', stage_key: 's9', journey_map_id: 999}));
  const [row] = buildDashboard(summary({steps})).stages;
  assert.equal(row.stage_label, 's9');
  assert.equal(row.map_title, 'Work type 999');
});

test('plan comparison: a multi-step card is judged as one card', () => {
  const steps: SummaryStep[] = [];
  const cards = [];
  for (let i = 0; i < 5; i += 1) {
    const a = step({actual_minutes: 40, card_ref: `pt-${i}`, steps_on_card: 2});
    const b = step({actual_minutes: 35, card_ref: `pt-${i}`, steps_on_card: 2});
    steps.push(a, b);
    cards.push({card_ref: `pt-${i}`, planner_task_id: i, timeline_id: 1, committed_minutes: 60, work_task_ids: [a.work_task_id, b.work_task_id]});
  }
  const view = buildDashboard(summary({steps, cards}));
  assert.equal(view.plan.counted, 5);
  assert.equal(view.plan.committed_minutes, 300);
  assert.equal(view.plan.actual_minutes, 375);
  assert.equal(view.plan.gap_minutes, 75);
});

test('goals: capture rate against 95%, and a version trend with names', () => {
  const steps = [
    ...Array.from({length: 37}, () => step()),
    ...Array.from({length: 3}, () => step({actual_minutes: null, warnings: ['W-VAR-001']})),
  ];
  const view = buildDashboard(summary({steps}));
  assert.equal(view.capture.pct, 92.5);
  assert.equal(view.capture.meets_target, false);
  assert.deepEqual(view.trends, [], 'no published cards, so no trend');
});

test('needs attention: blocked now by reason, unusually long, and probably forgotten', () => {
  const view = buildDashboard(
    summary({
      steps: [
        step({status: 'blocked', actual_minutes: null, in_range: false, ended_at: 0, blocked_reason: 'missing_information', work_item_id: 143}),
        step({status: 'blocked', actual_minutes: null, in_range: false, ended_at: 0, blocked_reason: 'missing_information', work_item_id: 144}),
        step({status: 'blocked', actual_minutes: null, in_range: false, ended_at: 0, blocked_reason: '', work_item_id: 144}),
        step({is_outlier: true, actual_minutes: 1845, warnings: ['W-VAR-003'], stage_label: 'Deliver', work_item_id: 143}),
        step({is_outlier: true, in_range: false}), // an outlier finished outside the range is not listed
      ],
      jobs: [
        {id: 143, title: 'Deliver the order', status: 'open', workspace_id: 44},
        {id: 144, title: 'Second order', status: 'blocked', workspace_id: 45},
      ],
    }),
  );
  assert.deepEqual(
    view.attention.blocked.map((g) => [g.reason_label, g.steps.length]),
    [
      ['Missing information', 2],
      ['No reason given', 1],
    ],
  );
  assert.equal(view.attention.blocked[0].steps[0].job_title, 'Deliver the order');
  assert.equal(view.attention.long_running.length, 1);
  assert.equal(view.attention.long_running[0].stage_label, 'Deliver');
  assert.equal(view.attention.long_running[0].probably_forgotten, true);
  assert.equal(view.attention.long_running[0].link, '/reports/plan-vs-action?plan=44&job=143');
});

test('tweak signal only judges cards whose expected time was loaded', () => {
  const steps: SummaryStep[] = [];
  const cards = [];
  for (let i = 0; i < 5; i += 1) {
    const s = step({stage_key: 's2', stage_label: 'Deliver', status: 'not_started', actual_minutes: null, in_range: false});
    steps.push(s);
    cards.push({card_ref: `pt-${i}`, planner_task_id: i, timeline_id: 1, committed_minutes: 45, work_task_ids: [s.work_task_id]});
  }
  // An expected time that was not loaded must not read as "30 minutes" or as "unchanged".
  const unknown = step({stage_key: 's2', expected_minutes: null, expected_known: false});
  steps.push(unknown);
  cards.push({card_ref: 'pt-x', planner_task_id: 9, timeline_id: 1, committed_minutes: 45, work_task_ids: [unknown.work_task_id]});

  const [row] = buildDashboard(summary({steps, cards})).attention.tweaks;
  assert.equal(row.stage_label, 'Deliver');
  assert.equal(row.cards, 5);
  assert.equal(row.share_pct, 100);
  assert.equal(row.typical_change_minutes, 15);
});

test('nothing recorded: every section answers, and the page can tell it is empty', () => {
  const view = buildDashboard(summary({jobs: []}));
  assert.equal(view.is_empty, true);
  assert.equal(view.process.insufficient_data, true);
  assert.equal(view.plan.insufficient_data, true);
  assert.equal(view.capture.insufficient_data, true);
  assert.deepEqual(view.stages, []);
  assert.deepEqual(view.attention.blocked, []);

  const withJobs = buildDashboard(summary({status_now: {not_started: 4, in_progress: 0, blocked: 0, done: 0, skipped: 0}}));
  assert.equal(withJobs.is_empty, false, 'jobs that have not started are not "nothing"');
});

test('planVsActionLink: opens the job in its plan; a job with no known plan gets no link', () => {
  const jobs = [{id: 143, title: 'A', status: 'open', workspace_id: 44}];
  assert.equal(planVsActionLink(143, jobs), '/reports/plan-vs-action?plan=44&job=143');
  assert.equal(planVsActionLink(999, jobs), null);
});

test('every figure on the page has a plain-language definition', () => {
  const ids = [
    'status_now',
    'completed_in_range',
    'completed_today',
    'open_jobs',
    'process_gap',
    'plan_gap',
    'on_track',
    'stage_rows',
    'capture_rate',
    'version_trend',
    'blocked_now',
    'long_running',
    'tweaks',
    'not_enough_data',
  ];
  for (const id of ids) {
    const d = definitionFor(id);
    assert.ok(d, `missing definition: ${id}`);
    assert.ok(d!.meaning.length > 20, `definition too thin: ${id}`);
  }
  assert.equal(new Set(DEFINITIONS.map((d) => d.id)).size, DEFINITIONS.length, 'no id is defined twice');
  // The numbers in the words are the numbers in the code.
  assert.match(definitionFor('capture_rate')!.meaning, /95%/);
  assert.match(definitionFor('on_track')!.meaning, /10%/);
  assert.match(definitionFor('not_enough_data')!.meaning, /5/);
});

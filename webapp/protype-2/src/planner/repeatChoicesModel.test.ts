import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {validateStartDate, maxStartAheadDays} from './repeatPreviewModel';
import {
  DEFAULT_CHOICES,
  setChoice,
  assignmentsLocked,
  choicesToRequest,
  choicesLine,
  visiblePlans,
  canDeletePlan,
  deleteConfirmLines,
  type DeleteCheck,
} from './repeatChoicesModel';

// REPEAT-2. What a repeat carries (people, jobs, assignments), and the plan's archive / delete
// rules as the screen shows them. The server decides and re-checks everything; this model only
// shapes the boxes, the request and the sentences. The second half reads the XanoScript source
// for the rules that must never drift (live proof is in the epic's Test Results).

test('UT-REPEAT2-01: everything is carried unless the planner unticks it', () => {
  assert.deepEqual(DEFAULT_CHOICES, {people: true, jobs: true, assignments: true});
  assert.deepEqual(choicesToRequest(DEFAULT_CHOICES), {skip_people: false, skip_jobs: false, skip_assignments: false});
});

test('UT-REPEAT2-02: no people means no assignments, and the box is locked', () => {
  const off = setChoice(DEFAULT_CHOICES, 'people', false);
  assert.deepEqual(off, {people: false, jobs: true, assignments: false});
  assert.equal(assignmentsLocked(off), true);
  assert.deepEqual(setChoice(off, 'assignments', true), off, 'cannot be ticked while people is off');
  assert.deepEqual(choicesToRequest(off), {skip_people: true, skip_jobs: false, skip_assignments: true});
  const back = setChoice(off, 'people', true);
  assert.equal(back.people, true);
  assert.equal(assignmentsLocked(back), false);
});

test('UT-REPEAT2-03: jobs and assignments are independent of each other', () => {
  assert.deepEqual(setChoice(DEFAULT_CHOICES, 'jobs', false), {people: true, jobs: false, assignments: true});
  assert.deepEqual(setChoice(DEFAULT_CHOICES, 'assignments', false), {people: true, jobs: true, assignments: false});
});

test('UT-REPEAT2-04: one plain line says what comes along', () => {
  assert.equal(choicesLine(DEFAULT_CHOICES), 'Carrying over: people, jobs and assignments.');
  assert.equal(choicesLine({people: true, jobs: false, assignments: true}), 'Carrying over: people and assignments. Jobs are left out.');
  assert.equal(choicesLine({people: false, jobs: false, assignments: false}), 'Only the plan itself is made: no people, no jobs, no assignments.');
});

test('UT-REPEAT2-05: archived plans are hidden unless asked for', () => {
  const plans = [{id: 1, isArchived: false}, {id: 2, isArchived: true}];
  assert.deepEqual(visiblePlans(plans, false).map(p => p.id), [1]);
  assert.deepEqual(visiblePlans(plans, true).map(p => p.id), [1, 2]);
});

test('UT-REPEAT2-06: only an admin is offered Delete; the confirm names what goes', () => {
  assert.equal(canDeletePlan(true), true);
  assert.equal(canDeletePlan(false), false);
  const ok: DeleteCheck = {allowed: true, code: '', message: '', name: 'Week 12', counts: {people: 3, days: 5, jobs: 10, steps: 20, slots: 14}, frees_repeat_date: true};
  const lines = deleteConfirmLines(ok);
  assert.match(lines[0], /Week 12/);
  assert.ok(lines.some(l => /3 people/.test(l) && /5 days/.test(l) && /10 jobs/.test(l) && /14 slots/.test(l)));
  assert.ok(lines.some(l => /cannot be undone/i.test(l)));
  assert.ok(lines.some(l => /repeat/i.test(l)), 'says the date is freed for a new repeat');
  const refused: DeleteCheck = {...ok, allowed: false, code: 'E-P3A-001', message: 'This plan has work recorded against it. Archive it instead. (E-P3A-001)'};
  assert.deepEqual(deleteConfirmLines(refused), [refused.message]);
});

// ── the server rules, read from source ──────────────────────────────────────────────────────────
const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');

test('UT-REPEAT2-07: the choices are SKIP flags decided in one place, and people-off forces assignments-off', () => {
  const plan = read('functions/repeat/build_plan.xs');
  for (const f of ['skip_people', 'skip_jobs', 'skip_assignments']) assert.match(plan, new RegExp(`bool ${f}\\?`), f);
  assert.match(plan, /choices\s*:/, 'the decision travels with the plan to the copy');
  for (const f of ['functions/repeat/preview.xs', 'functions/repeat/create_plan.xs']) {
    assert.match(read(f), /skip_people: \$input\.skip_people/, `${f} passes the choice on explicitly`);
  }
  assert.match(read('functions/repeat/plan_work.xs'), /skip_assignments/, 'the slot planner honours it');
  // AIREQ-1 story 04: the AI tool now passes the same three choices through (UT-AIREQ-05 in repeatAiTool.test.ts).
  assert.match(read('ai/tool/plan_repeat.xs'), /skip_people: \$input\.skip_people/, 'the AI tool passes the choice on explicitly');
});

test('UT-REPEAT2-08: delete is an admin person, a no-history plan, one transaction, every table', () => {
  const api = read('apis/planner/688_workspace_workspace_id_DELETE.xs');
  assert.match(api, /function\.run "usr\/assert_team_admin"/, 'admin only');
  assert.match(api, /function\.run "copilot\/assert_person_only"/, 'never an AI');
  assert.match(api, /function\.run "planner\/assert_workspace"/, 'own account only');
  assert.match(api, /function\.run "planner\/delete_check"/);
  assert.match(api, /function\.run "planner\/delete_workspace_cascade"/);
  assert.match(api, /plan\.deleted/);
  assert.match(api, /plan\.delete_refused/);
  const check = read('functions/planner/delete_check.xs');
  for (const t of ['plan_publication', 'activity_log', 'work_item_origin', 'work_item_exception', 'work_item_unmatched_line', 'order_route']) {
    assert.match(check, new RegExp(`db\\.query ${t} `), `history check reads ${t}`);
  }
  assert.ok(!/db\.(add|patch|del)/.test(check), 'the check only reads');
  const cascade = read('functions/planner/delete_workspace_cascade.xs');
  assert.match(cascade, /db\.transaction/);
  for (const t of ['planner_task_review', 'planner_task_start_override', 'planner_task_work_task', 'planner_task', 'planner_timeline',
    'work_item_line', 'work_item_time_window', 'work_task', 'work_item', 'planner_agent', 'planner_workspace_map', 'plan_repeat', 'planner_workspace']) {
    assert.match(cascade, new RegExp(`db\\.del ${t} `), `cascade deletes ${t}`);
  }
  for (const t of ['plan_publication', 'activity_log', 'plan_change_log', 'work_item_origin', 'live_day_addition']) {
    assert.ok(!new RegExp(`db\\.del ${t} `).test(cascade), `history table ${t} is never deleted`);
  }
  assert.ok(!/field_name = "(workspace_id|work_item_id|planner_task_id|timeline_id)"/.test(cascade), 'every row is deleted by its own id');
});

// AIREQ-1 story 04b - a repeat refuses dates and choices that make no sense. The rules live in the shared
// XanoScript functions (so the screen, the copilot and outside assistants cannot differ); the date limits
// have a TypeScript twin, tested here with the same cases the live function is checked against.

// source plan: 2026-12-01 .. 2026-12-14 (14 days)
const S = '2026-12-01';
const E = '2026-12-14';

test('UT-AIREQ-04B-01a: a start date before the source plan is refused with E-REPEAT-012', () => {
  const r = validateStartDate('2026-11-01', S, E);
  assert.equal(r.ok === false && r.code, 'E-REPEAT-012');
  // overlapping from the front is still the overlap code, as before
  const o = validateStartDate('2026-11-25', S, E);
  assert.equal(o.ok === false && o.code, 'E-REPEAT-003');
});

test('UT-AIREQ-04B-01b: at most 366 days (or 8 plan lengths, whichever is longer) after the source ends', () => {
  assert.equal(maxStartAheadDays(14), 366);
  assert.equal(maxStartAheadDays(90), 720, '8 periods of a 90-day plan must stay possible');
  assert.deepEqual(validateStartDate('2027-12-15', S, E), {ok: true}, 'day 366 after the end is allowed');
  const far = validateStartDate('2027-12-16', S, E);
  assert.equal(far.ok === false && far.code, 'E-REPEAT-015', 'day 367 is refused');
  const typo = validateStartDate('9990-01-01', S, E);
  assert.equal(typo.ok === false && typo.code, 'E-REPEAT-015');
});

test('UT-AIREQ-04B-01c: what was allowed and refused before is unchanged', () => {
  assert.deepEqual(validateStartDate('2026-12-15', S, E), {ok: true});
  const over = validateStartDate('2026-12-10', S, E);
  assert.equal(over.ok === false && over.code, 'E-REPEAT-003');
  const bad = validateStartDate('2026-13-45', S, E);
  assert.equal(bad.ok === false && bad.code, 'E-REPEAT-002');
});

test('UT-AIREQ-04B-01d: the server rule is in repeat/period_dates, the one place both callers share', () => {
  const pd = read('functions/repeat/period_dates.xs');
  assert.match(pd, /E-REPEAT-012/);
  assert.match(pd, /E-REPEAT-015/);
  assert.match(pd, /366/);
  for (const f of ['functions/repeat/build_plan.xs', 'functions/repeat/list_periods.xs']) {
    assert.match(read(f), /function\.run "repeat\/period_dates"/, f);
  }
});

test('UT-AIREQ-04B-02: the sibling and archived checks live in the shared functions, never in the tool or an endpoint', () => {
  const plan = read('functions/repeat/build_plan.xs');
  assert.match(plan, /function\.run "repeat\/sibling_overlap"/, 'build_plan asks the one sibling rule');
  assert.match(plan, /E-REPEAT-013/, 'build_plan refuses an archived source');
  assert.match(read('functions/repeat/list_periods.xs'), /function\.run "repeat\/sibling_overlap"/, 'each listed period asks the same rule');
  const sib = read('functions/repeat/sibling_overlap.xs');
  assert.match(sib, /E-REPEAT-011/);
  assert.match(sib, /is_archived == false/, 'an archived copy does not block');
  assert.match(sib, /new_start_date == \$input\.new_start/, 'the exact same start date stays the "already repeated" answer (E-REPEAT-005)');
  assert.ok(!/db\.(add|patch|edit|del)\b/.test(sib), 'it only reads');
  const tool = read('ai/tool/plan_repeat.xs');
  assert.ok(!/E-REPEAT-01[1235]/.test(tool), 'the tool holds no copy of the rules');
  assert.ok(!/sibling_overlap/.test(tool));
});

// The server-side catalog (functions/ops/error_catalog.xs) holds no E-REPEAT code at all today; the app
// catalog is the one the Health page and UT-OBS-1-02 read, so that is where these go (gap noted in the story).
test('UT-AIREQ-04B-03: the new codes are in the catalog', () => {
  for (const code of ['E-REPEAT-011', 'E-REPEAT-012', 'E-REPEAT-013', 'E-REPEAT-014', 'E-REPEAT-015']) {
    assert.match(read('webapp/protype-2/src/ops/errorCatalog.json'), new RegExp(`"${code}"`), `${code} in the app catalog`);
  }
});

test('UT-AIREQ-04B-04: an empty repeat (people and jobs both left out) is allowed but never silent', () => {
  const plan = read('functions/repeat/build_plan.xs');
  assert.match(plan, /E-REPEAT-014/);
  assert.match(plan, /warnings\s*:/, 'the plan answer carries warnings');
  assert.match(read('functions/repeat/preview.xs'), /warnings\s*:\s*\$plan\.warnings/, 'the preview passes them on');
  assert.match(read('functions/repeat/create_plan.xs'), /\$plan\.warnings/, 'the copy passes them on');
  const tool = read('ai/tool/plan_repeat.xs');
  assert.match(tool, /\$preview\.warnings/, 'the AI reads the warning out');
});

// AIREQ-1 story 04c: the overlap rule covers the whole chain of repeats (a copy of a copy), not only the
// direct copies of the plan being repeated.
test('UT-AIREQ-04C-03: the overlap rule walks the whole repeat chain, bounded, and only reads', () => {
  const sib = read('functions/repeat/sibling_overlap.xs');
  assert.match(sib, /new_workspace_id == \$cur/, 'it walks UP to the plan the chain started from');
  assert.match(sib, /source_workspace_id in \$frontier/, 'it walks DOWN to every copy of every copy');
  assert.equal((sib.match(/while \(/g) ?? []).length, 2, 'two bounded walks');
  assert.match(sib, /\$hops < 20/);
  assert.match(sib, /\$depth < 20/);
  assert.match(sib, /is_archived == false/);
  assert.match(sib, /id != \$input\.workspace_id/, 'the plan being repeated is the overlap rule of its own (E-REPEAT-003)');
  assert.match(sib, /id != \$same_id/, 'the copy for this exact start date stays "already repeated"');
  assert.ok(!/db\.(add|patch|edit|del)\b/.test(sib), 'it only reads');
  // no conditional block inside a loop (CLAUDE.md: its writes can be silently lost)
  const loops = sib.split(/while \(|foreach \(/).slice(1).map(x => x.slice(0, x.indexOf('\n    }\n')));
  for (const body of loops) assert.ok(!/conditional \{/.test(body), 'no conditional inside a loop');
});

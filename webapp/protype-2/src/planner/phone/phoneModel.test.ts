// MOB-1 — the phone planner's rules. Written before the screens (build protocol).
import assert from 'node:assert/strict';
import test from 'node:test';
import type {Agent, Task, Timeline, Workspace} from '../types';
import {calculateAgentDayLoad} from '../utils/agentUtils';
import {canRepublish} from '../boardModel';
import {
  PHONE_MAX_WIDTH, PHONE_MEDIA_QUERY, isPhoneWidth, surfaceFor,
  phoneDay, pickPerson, formatMinutes, planDays, stepDay,
  reorderBySwap, checkAddTask, DEFAULT_TASK_MINUTES, timelineFor,
  cardActions, publishState, taskCreateBody,
} from './phoneModel';

const WS = 'w1';
const agent = (id: string, name: string, isVisible = true): Agent => ({
  id, workspaceId: WS, name, kind: 'person', color: '#333', dailyCapacityHours: 8, isVisible,
});
const tl = (id: string, agentId: string, date: string, extra: Partial<Timeline> = {}): Timeline => ({
  id, workspaceId: WS, agentId, name: '', plannedDate: date, assignee: '', status: 'draft',
  startTime: '08:00', currentVersion: 0, isSealed: false, ...extra,
});
const task = (id: string, timelineId: string | null, seq: number, extra: Partial<Task> = {}): Task => ({
  id, workspaceId: WS, timelineId, title: `T${id}`, seq, planned_start: '', duration: 30, notes: '', status: 'planned', ...extra,
});
const workspace: Workspace = {
  id: WS, name: 'Plan', createdAt: '', planningWindowStart: '2026-12-07', planningWindowEnd: '2026-12-09',
  inputTokensPerMinute: 0, outputTokensPerMinute: 0,
};

// ── T-MOB-01-1: the phone line ────────────────────────────────────────
test('T-MOB-01-1: phone below 768, desktop at 768 and above, same line as Tailwind md', () => {
  assert.equal(PHONE_MAX_WIDTH, 767);
  assert.equal(PHONE_MEDIA_QUERY, '(max-width: 767px)');
  assert.equal(isPhoneWidth(375), true);
  assert.equal(isPhoneWidth(767), true);
  assert.equal(isPhoneWidth(768), false);
  assert.equal(surfaceFor(390), 'phone');
  assert.equal(surfaceFor(1280), 'desktop');
});

// ── T-MOB-02-1/2: a day, one person at a time ─────────────────────────
const agents = [agent('a1', 'Sam'), agent('a2', 'Ana'), agent('a3', 'Lee', false)];
const timelines = [tl('t1', 'a1', '2026-12-07'), tl('t2', 'a2', '2026-12-07', {status: 'published'})];
const tasks = [task('3', 't1', 2, {duration: 45}), task('1', 't1', 1), task('2', 't2', 1, {duration: 600}), task('9', null, 1)];

test('T-MOB-02-1: the phone day gives each person the same tasks, in the same order, as the desktop column', () => {
  const day = phoneDay(agents, '2026-12-07', timelines, tasks);
  for (const p of day) {
    const desk = calculateAgentDayLoad(p.agent, '2026-12-07', timelines, tasks);
    assert.deepEqual(p.tasks.map((t) => t.id), desk.tasks.map((t) => t.id));
    assert.equal(p.totalMinutes, desk.totalMinutes);
  }
  assert.deepEqual(day[0].tasks.map((t) => t.id), ['1', '3']);
});

test('T-MOB-02-2 / T-MOB-09-2: hidden people get no chip; totals, capacity and published state per person', () => {
  const day = phoneDay(agents, '2026-12-07', timelines, tasks);
  assert.deepEqual(day.map((p) => p.agent.name), ['Sam', 'Ana']);
  assert.equal(day[0].totalMinutes, 75);
  assert.equal(day[1].isOverCapacity, true);
  assert.equal(day[1].isPublished, true);
  assert.equal(day[0].isPublished, false);
  assert.deepEqual(phoneDay([agent('x', 'X', false)], '2026-12-07', timelines, tasks), []);
});

test('T-MOB-02: a person with no day yet has no timeline and no tasks', () => {
  const day = phoneDay(agents, '2026-12-08', timelines, tasks);
  assert.equal(day[0].timeline, undefined);
  assert.deepEqual(day[0].tasks, []);
});

test('pickPerson keeps the selection when still shown, else falls back to the first, else null', () => {
  const day = phoneDay(agents, '2026-12-07', timelines, tasks);
  assert.equal(pickPerson(day, 'a2'), 'a2');
  assert.equal(pickPerson(day, 'a3'), 'a1'); // hidden
  assert.equal(pickPerson(day, null), 'a1');
  assert.equal(pickPerson([], 'a1'), null);
});

test('formatMinutes', () => {
  assert.equal(formatMinutes(0), '0m');
  assert.equal(formatMinutes(45), '45m');
  assert.equal(formatMinutes(120), '2h');
  assert.equal(formatMinutes(135), '2h 15m');
});

// ── Days ──────────────────────────────────────────────────────────────
test('planDays lists the plan window, both ends included', () => {
  assert.deepEqual(planDays(workspace), ['2026-12-07', '2026-12-08', '2026-12-09']);
  assert.deepEqual(planDays(null), []);
});

test('stepDay moves one day and stops at the edges of the plan, across a month end', () => {
  assert.equal(stepDay('2026-12-08', 1, '2026-12-07', '2026-12-09'), '2026-12-09');
  assert.equal(stepDay('2026-12-09', 1, '2026-12-07', '2026-12-09'), null);
  assert.equal(stepDay('2026-12-07', -1, '2026-12-07', '2026-12-09'), null);
  assert.equal(stepDay('2026-11-30', 1, '', ''), '2026-12-01');
});

// ── T-MOB-05-1: reorder ───────────────────────────────────────────────
test('T-MOB-05-1: move up / down swaps with the neighbour and resequences 1..n; null at the ends', () => {
  const day = [task('a', 't', 1), task('b', 't', 2), task('c', 't', 3)];
  assert.deepEqual(reorderBySwap(day, 1, 'up')!.map((t) => [t.id, t.seq]), [['b', 1], ['a', 2], ['c', 3]]);
  assert.deepEqual(reorderBySwap(day, 1, 'down')!.map((t) => [t.id, t.seq]), [['a', 1], ['c', 2], ['b', 3]]);
  assert.equal(reorderBySwap(day, 0, 'up'), null);
  assert.equal(reorderBySwap(day, 2, 'down'), null);
  // unsorted input is sorted by seq first, as the desktop does
  assert.deepEqual(reorderBySwap([day[2], day[0], day[1]], 0, 'down')!.map((t) => t.id), ['b', 'a', 'c']);
});

// ── T-MOB-03-2: add a task ────────────────────────────────────────────
test('T-MOB-03-2: a name is required; minutes default to 30; bad minutes are refused with a reason', () => {
  assert.deepEqual(checkAddTask({title: '  ', minutes: ''}).errors, {title: 'Give the task a name.'});
  const ok = checkAddTask({title: ' Call supplier ', minutes: ''});
  assert.equal(ok.ok, true);
  assert.equal(ok.title, 'Call supplier');
  assert.equal(ok.minutes, DEFAULT_TASK_MINUTES);
  assert.equal(checkAddTask({title: 'x', minutes: '45'}).minutes, 45);
  assert.equal(checkAddTask({title: 'x', minutes: 'abc'}).errors.minutes, 'Minutes must be a whole number.');
  assert.equal(checkAddTask({title: 'x', minutes: '-5'}).errors.minutes, 'Minutes must be a whole number.');
  assert.equal(checkAddTask({title: 'x', minutes: '0'}).errors.minutes, 'Minutes must be at least 1.');
  assert.match(checkAddTask({title: 'x', minutes: '2000'}).errors.minutes!, /at most 24 hours/);
  assert.match(checkAddTask({title: 'y'.repeat(201), minutes: ''}).errors.title!, /under 200/);
});

test('T-MOB-03-4: timelineFor finds the person\'s day, or nothing (so it is created first)', () => {
  assert.equal(timelineFor(timelines, 'a1', '2026-12-07', WS)?.id, 't1');
  assert.equal(timelineFor(timelines, 'a1', '2026-12-08', WS), undefined);
  assert.equal(timelineFor(timelines, 'a1', '2026-12-07', 'other'), undefined);
});

// ── T-MOB-05: card actions follow the desktop menu ────────────────────
test('T-MOB-05: a published day is locked; a job card is unassigned; only a plain task returns or is removed', () => {
  assert.deepEqual(cardActions({}, 0, 3, true), []);
  assert.deepEqual(cardActions({}, 0, 3, false), ['move_down', 'move_to', 'return_to_unscheduled', 'remove']);
  assert.deepEqual(cardActions({}, 1, 3, false), ['move_up', 'move_down', 'move_to', 'return_to_unscheduled', 'remove']);
  assert.deepEqual(cardActions({workItemId: '7', workTaskId: '70'}, 2, 3, false), ['move_up', 'move_to', 'unassign_job']);
  // a job slot with no step id: neither path is safe, same as the desktop (its button does nothing)
  assert.deepEqual(cardActions({workItemId: '7'}, 0, 1, false), ['move_to']);
});

// ── T-MOB-08-1: publish state = the desktop's rules ───────────────────
test('T-MOB-08-1: publish / republish / locked come from readiness and canRepublish', () => {
  assert.deepEqual(publishState(undefined, [], workspace), {kind: 'none'});
  const draft = tl('d', 'a1', '2026-12-07');
  assert.deepEqual(publishState(draft, [task('1', 'd', 1)], workspace), {kind: 'publish', ready: true, reasons: []});
  const empty = publishState(draft, [], workspace);
  assert.equal(empty.kind === 'publish' && !empty.ready && empty.reasons[0], 'This timeline has no steps yet.');
  const blocked = publishState(draft, [task('1', 'd', 1, {status: 'needs_info', needsInfoReason: 'address'})], workspace);
  assert.equal(blocked.kind === 'publish' && blocked.ready, false);
  const pub = tl('p', 'a1', '2026-12-07', {status: 'published'});
  const sealed = tl('s', 'a1', '2026-12-07', {status: 'published', isSealed: true});
  assert.equal(canRepublish(pub), true);
  assert.deepEqual(publishState(pub, [], workspace), {kind: 'republish'});
  assert.deepEqual(publishState(sealed, [], workspace), {kind: 'locked'});
});

// ── T-MOB-03-1: one create request ────────────────────────────────────
test('T-MOB-03-1: the phone and the desktop column build the same create-task request', () => {
  assert.deepEqual(taskCreateBody('Call supplier', 30, '12'), {title: 'Call supplier', duration_minutes: 30, timeline_id: 12});
  assert.deepEqual(taskCreateBody('x', 45, '12', '7'), {title: 'x', duration_minutes: 45, timeline_id: 12, assignee_agent_id: 7});
});

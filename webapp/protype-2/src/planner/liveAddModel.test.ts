import assert from 'node:assert/strict';
import test from 'node:test';
import {
  jobDropAction,
  liveAddConfirmText,
  liveAddResultText,
  liveAdditionKeys,
  isAddedAfterLive,
  liveDayOverBy,
} from './liveAddModel';

// DEMAND-1 story 05 — a planner adds a backlog job to the END of someone's live day.
// The server (POST timeline/{id}/live-add → planner_ops/add_job_to_live_day) holds every rule.
// This model only decides which path a drop takes and what the screen says.

test('UT-DEMAND-05-1: a draft day or no day schedules as before; a live day takes the add-only path', () => {
  assert.equal(jobDropAction('draft'), 'schedule');
  assert.equal(jobDropAction(undefined), 'schedule'); // no day yet — it is created on drop
  assert.equal(jobDropAction(null), 'schedule');
  assert.equal(jobDropAction('published'), 'add_to_live');
});

test('UT-DEMAND-05-2: the confirm names the person, the day and that nothing already there moves', () => {
  const text = liveAddConfirmText({jobTitle: 'Order #115 pickup', agentName: 'Jav', date: '2026-11-30', isSelf: false});
  assert.match(text, /Order #115 pickup/);
  assert.match(text, /end of Jav's live day/);
  assert.match(text, /Mon, Nov 30/);
  assert.match(text, /won't move/);
});

test('UT-DEMAND-05-3: the confirm says "your" when the planner adds to their own day', () => {
  const text = liveAddConfirmText({jobTitle: 'Order #115 pickup', agentName: 'Jav', date: '2026-11-30', isSelf: true});
  assert.match(text, /end of your live day/);
  assert.doesNotMatch(text, /Jav's/);
});

test('UT-DEMAND-05-3b: a drop with no title known says "this job"; the planner\'s own add says "your"', () => {
  const text = liveAddConfirmText({jobTitle: '  ', agentName: 'Jav', date: '2026-11-30', isSelf: false});
  assert.match(text, /^Add this job to the end of Jav's live day/);
  const done = liveAddResultText({status: 'added', added_count: 2, added_minutes: 60, version: 3}, 'Jav', true);
  assert.equal(done, 'Added to the end of your live day: 2 steps (1h). It is in Execution now (version 3).');
});

test('UT-DEMAND-05-4: an add reports steps, minutes and the new version', () => {
  const text = liveAddResultText({status: 'added', added_count: 3, added_minutes: 90, version: 2}, 'Jav');
  assert.equal(text, "Added to the end of Jav's live day: 3 steps (1h 30m). It is in Execution now (version 2).");
});

test('UT-DEMAND-05-5: one step is singular', () => {
  const text = liveAddResultText({status: 'added', added_count: 1, added_minutes: 20, version: 4}, 'Gladys Castro');
  assert.equal(text, "Added to the end of Gladys Castro's live day: 1 step (20m). It is in Execution now (version 4).");
});

test('UT-DEMAND-05-6: a job already on the day says nothing changed', () => {
  const text = liveAddResultText({status: 'already_live', added_count: 0, added_minutes: 0, version: 2}, 'Jav');
  assert.equal(text, "That job is already on Jav's day. Nothing changed.");
});

test('UT-DEMAND-05-7: additions become keys by day and job; anything else is not marked', () => {
  const keys = liveAdditionKeys([
    {timeline_id: 289, work_item_id: 682},
    {timeline_id: 300, work_item_id: 683},
  ]);
  assert.equal(isAddedAfterLive(keys, '289', 682), true);
  assert.equal(isAddedAfterLive(keys, 300, '683'), true);
  assert.equal(isAddedAfterLive(keys, 289, 683), false); // same job on another day is not marked
  assert.equal(isAddedAfterLive(keys, 289, undefined), false); // a plain task has no job
  assert.equal(isAddedAfterLive(liveAdditionKeys([]), 289, 682), false);
});

test('UT-DEMAND-05-8: over capacity is a warning number, never a refusal (D-9)', () => {
  assert.equal(liveDayOverBy(500, 480), 20);
  assert.equal(liveDayOverBy(480, 480), 0);
  assert.equal(liveDayOverBy(100, 480), 0);
  assert.equal(liveDayOverBy(500, 0), 0); // no capacity set: no warning
});

// COMM-1 story 05 - the matcher's decisions: which rules match, who is told, and the deadline.
// Written before the code (CLAUDE.md build protocol). matchFixtures.json holds the golden cases that BOTH
// twins run: this file (app) and communication/select_rules + communication/pick_recipients (backend,
// through runWorkspaceFunction).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import fixtures from './matchFixtures.json' with {type: 'json'};
import {deadlineAt, neighbourStage, pickRecipients, selectRules, triggerForEvent, type MatchRule} from './matchRules';
import {policyFor} from './policyRules';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const rulesFrom = (list: Array<Record<string, unknown>>): MatchRule[] =>
  list.map((patch) => ({...(fixtures.rule as MatchRule), ...(patch as Partial<MatchRule>)}));

for (const c of fixtures.trigger_cases) {
  test(`UT-COMM-05 trigger: "${c.event_type}" -> "${c.trigger}"`, () => {
    assert.equal(triggerForEvent(c.event_type), c.trigger);
  });
}

// T-COMM-05-1, -4 (R-02, R-03, R-04), -5, -7, -9
for (const c of fixtures.select_cases) {
  test(`UT-COMM-05 select: ${c.name}`, () => {
    const r = selectRules({
      rules: rulesFrom(c.rules),
      newerRules: rulesFrom(c.newer),
      stageKey: c.stage_key,
      trigger: c.trigger,
      reasonCode: c.reason_code,
    });
    assert.deepEqual(r.push.map((x) => x.rule_key), c.push);
    assert.deepEqual(r.fyi.map((x) => x.rule_key), c.fyi);
    assert.equal(r.reason, c.reason);
  });
}

// T-COMM-05-4 (R-05), -6 (the actor is not told)
for (const c of fixtures.recipient_cases) {
  test(`UT-COMM-05 recipients: ${c.name}`, () => {
    const r = pickRecipients(c.people, c.actor, c.fallback, (c as {no_target?: boolean}).no_target ?? false);
    assert.deepEqual(r.recipients, c.recipients);
    assert.equal(r.reason, c.reason);
  });
}

for (const c of fixtures.neighbour_cases) {
  test(`UT-COMM-05 neighbour: ${c.dir} of ${c.stage} in ${c.order.join(',')}`, () => {
    assert.equal(neighbourStage(c.order, c.stage, c.dir as 'next' | 'previous'), c.expect);
  });
}

// T-COMM-05-1: the deadline comes from the policy
for (const c of fixtures.deadline_cases) {
  test(`UT-COMM-05 deadline: ${c.urgency || '(empty)'}`, () => {
    assert.equal(deadlineAt(c.opened_at, c.urgency, policyFor(null)), c.expect);
  });
}

// ── the backend shape (read the files) ──────────────────────────────────────────────────────

test('UT-COMM-05-A: one notification per (step, rule, trigger event, recipient) - the unique index decides', () => {
  const t = read('static/tables/notification.xs');
  assert.ok(/btree\|unique[^\n]*work_task_id[^\n]*rule_key[^\n]*trigger_event_id[^\n]*recipient_user_id/.test(t), 'unique index on the four fields');
});

test('UT-COMM-05-B: only a queue row is written with the event; the worker matches it later (D-10, story 08)', () => {
  const src = read('functions/log/record_task_event.xs');
  const txStart = src.indexOf('db.transaction {');
  const txEnd = src.indexOf('function.run "log/sync_job_status"');
  assert.ok(txStart > 0 && txEnd > txStart);
  const inside = src.slice(txStart, txEnd);
  assert.ok(inside.includes('db.add comm_match_queue'), 'the queue row is written in the same transaction as the event');
  assert.ok(!src.includes('function.run "communication/match_event"'), 'the matcher never runs in the performer request');
  assert.ok(read('functions/communication/worker_drain_queue.xs').includes('function.run "communication/match_event"'), 'the worker matches queued events');
});

test('UT-COMM-05-C: a duplicate insert is caught and traced R-08, never raised', () => {
  const src = read('functions/communication/open_notification.xs');
  assert.ok(src.includes('try_catch'), 'the insert is guarded');
  assert.ok(src.includes('"R-08"'), 'the loser writes R-08');
});

test('UT-COMM-05-D: communication off stops at once with R-01', () => {
  const src = read('functions/communication/match_event.xs');
  const off = src.indexOf('"R-01"');
  const firstRules = src.indexOf('function.run "communication/rules_for_version"');
  assert.ok(off > 0 && off < firstRules, 'R-01 is decided before any rule is read');
});

test('UT-COMM-05-E: a job never published to live is not matched (R-13)', () => {
  assert.ok(read('functions/communication/match_event.xs').includes('"R-13"'));
});

test('UT-COMM-05-F: audiences become people in one place, inside the job\'s own account', () => {
  const src = read('functions/communication/resolve_audience.xs');
  assert.ok(src.includes('usr/account_rank') || src.includes('account_owner'), 'plan admins = owner + account admins');
  assert.ok(src.includes('$job.account_id'), 'everyone comes from the job\'s account');
});

test('UT-COMM-05-H: every "nothing sent" trace goes through write_trace, which writes each decision once', () => {
  const src = read('functions/communication/match_event.xs');
  assert.ok(!src.includes('db.add notification_trace'), 'match_event never writes a trace row directly');
  assert.ok(read('functions/communication/write_trace.xs').includes('return = {type: "count"}'), 'write_trace checks for the same line first');
});

test('UT-COMM-05-G: an exception is matched from endpoint 610 after its commit', () => {
  assert.ok(read('apis/planner/610_work-task_work_task_id_exception_POST.xs').includes('communication/match_event'));
});

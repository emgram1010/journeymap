// COMM-1 story 08 - close the loop. Written before the code (CLAUDE.md build protocol).
// closeFixtures.json is the closing table transcribed from the story; this file checks EVERY
// (expected action, trigger, event) combination against it (T-COMM-08-1), like LOG-1's 35 transition pairs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import fx from './closeFixtures.json' with {type: 'json'};
import {ackOutcome, closeDecision, escalationTargets} from './closeRules';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const acted = fx.acted as Record<string, string[]>;
const cancelled = fx.cancelled as Record<string, string[]>;

test('UT-COMM-08-1: every (action, trigger, event) combination closes exactly as the table says', () => {
  let checked = 0;
  for (const a of fx.actions) {
    for (const t of fx.triggers) {
      for (const e of fx.events) {
        const expect = acted[a].includes(e) ? 'acted' : cancelled[t].includes(e) ? 'cancelled' : '';
        assert.equal(closeDecision(a, t, e), expect, `${a} / ${t} / ${e}`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 5 * 7 * 7);
});

test('UT-COMM-08-1b: a note never closes anything', () => {
  for (const a of fx.actions) for (const t of fx.triggers) assert.equal(closeDecision(a, t, 'note'), '');
});

test('UT-COMM-08-1c: an unknown action or trigger closes nothing (never throws)', () => {
  assert.equal(closeDecision('made_up', 'made.up', 'completed'), '');
});

for (const c of fx.escalation_cases) {
  test(`UT-COMM-08 escalation: ${c.name}`, () => {
    assert.deepEqual(escalationTargets(c.level, c.admins, c.fallback, c.told), c.expect);
  });
}

for (const c of fx.ack_cases) {
  test(`UT-COMM-08 ack: ${c.name}`, () => {
    assert.equal(ackOutcome(c.action, c.state, c.extended), c.expect);
  });
}

// ── backend shape ────────────────────────────────────────────────────────────────────────────

test('UT-COMM-08-A: the engine queues every event except a note and no longer matches in the request (D-10)', () => {
  const src = read('functions/log/record_task_event.xs');
  assert.ok(!src.includes('function.run "communication/match_event"'), 'no matching inside the performer request');
  assert.ok(src.includes('db.add comm_match_queue'), 'the queue row is still written with the event');
  assert.ok(/\$comm_queue_event[\s\S]*?\$input\.event_type != "note"/.test(src), 'every event but a note is queued');
});

test('UT-COMM-08-B: the worker runs each part on its own, so one failing part never stops the others', () => {
  const src = read('functions/communication/worker_run.xs');
  for (const part of ['communication/worker_drain_queue', 'communication/worker_escalate', 'communication/worker_expire']) {
    const at = src.indexOf(part);
    assert.ok(at > 0, `${part} is called`);
    assert.ok(src.lastIndexOf('try_catch', at) > src.lastIndexOf('function.run', at - 1) - 400, `${part} is inside its own try_catch`);
  }
  assert.ok(src.includes('"worker.heartbeat"'), 'every run writes a heartbeat');
});

test('UT-COMM-08-C: draining closes old notices before matching new ones, for every queued event', () => {
  const src = read('functions/communication/worker_drain_queue.xs');
  const close = src.indexOf('communication/close_for_event');
  const match = src.indexOf('function.run "communication/match_event"');
  assert.ok(close > 0 && match > close, 'close first, then match');
});

test('UT-COMM-08-D: an escalation is a new notification row, deduplicated by the unique index', () => {
  const src = read('functions/communication/worker_escalate.xs');
  assert.ok(src.includes('"esc:"'), 'escalation rows carry an esc:<root>:<level> trigger id');
  assert.ok(src.includes('communication/open_notification'), 'opened through the one writer');
  assert.ok(src.includes('communication/escalation_targets'), 'who is next comes from the one rule');
});

test('UT-COMM-08-E: every state change writes a trace line', () => {
  for (const f of ['close_for_event', 'acknowledge', 'worker_escalate', 'worker_expire']) {
    assert.ok(read(`functions/communication/${f}.xs`).includes('communication/write_trace'), `${f} traces its changes`);
  }
});

test('UT-COMM-08-F: "Got it" is only for the recipient, from the login', () => {
  const api = fs.readdirSync(path.join(ROOT, 'apis/communication')).find((f) => f.includes('acknowledge')) ?? '';
  assert.ok(api, 'an acknowledge endpoint exists');
  const src = read(`apis/communication/${api}`);
  assert.ok(src.includes('$auth.id'), 'the person is the caller');
  assert.ok(!/query "[^"]*\{/.test(src), 'no dynamic route beside the notice list');
});

test('UT-COMM-08-G: fixtures use realistic epoch timestamps, never 0 (T-COMM-08-10)', () => {
  const raw = fs.readFileSync(path.join(HERE, 'closeFixtures.json'), 'utf8');
  assert.ok(!/"(opened_at|deadline_at|now)"\s*:\s*0\b/.test(raw));
});

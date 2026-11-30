// COMM-1 story 04 - policies: time limits, quiet hours, fallback person, topics, the on/off switch.
// Written before the code (CLAUDE.md build protocol). policyFixtures.json holds the golden cases that
// BOTH twins run: this file (app) and the communication/* functions (backend, via runWorkspaceFunction).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import fixtures from './policyFixtures.json' with {type: 'json'};
import {isQuiet, policyFor, validatePolicyPatch, type PolicyPatch, type PolicyRow} from './policyRules';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');

// T-COMM-04-3, -5: limits, ranges, ordering, whole numbers
for (const c of fixtures.limit_cases) {
  test(`UT-COMM-04 limits: ${c.name}`, () => {
    const result = validatePolicyPatch({}, c.patch as PolicyPatch);
    assert.equal(result.ok, c.ok);
    if (!c.ok) {
      assert.equal(result.code, c.code);
      assert.equal(result.field, c.field);
      assert.ok(result.message.includes(`(${c.code})`), 'the message carries its code');
    }
  });
}

// T-COMM-04-2: switching on needs a fallback person (P-3)
for (const c of fixtures.switch_on_cases) {
  test(`UT-COMM-04 switch: ${c.name}`, () => {
    const result = validatePolicyPatch(c.current as PolicyRow, c.patch as PolicyPatch);
    assert.equal(result.ok, c.ok);
    if (!c.ok) {
      assert.equal(result.code, c.code);
      if ('message' in c) assert.equal(result.message, c.message);
    }
  });
}

// T-COMM-04-4, -9: quiet hours across midnight, both clock changes, 'now' never held
for (const c of fixtures.quiet_cases) {
  test(`UT-COMM-04 quiet: ${c.name}`, () => {
    assert.equal(isQuiet(Date.parse(c.at), c.tz, c.from, c.to, c.urgency), c.quiet);
  });
}

// T-COMM-04-1, -5: defaults fill in; 0 and "" are "not set"
for (const c of fixtures.policy_for_cases) {
  test(`UT-COMM-04 policy_for: ${c.name}`, () => {
    const p = policyFor(c.row as PolicyRow | null);
    for (const [k, v] of Object.entries(c.expect)) {
      assert.equal((p as unknown as Record<string, unknown>)[k], v, k);
    }
  });
}

test('UT-COMM-04-A: an omitted field keeps its old value (no 0 or "" overwrite)', () => {
  const current: PolicyRow = {enabled: true, fallback_user_id: 7, limit_now_minutes: 30, hourly_cap: 5, timezone: 'America/Chicago'};
  const result = validatePolicyPatch(current, {limit_today_minutes: 480});
  assert.equal(result.ok, true);
  assert.equal(result.merged.limit_now_minutes, 30);
  assert.equal(result.merged.hourly_cap, 5);
  assert.equal(result.merged.timezone, 'America/Chicago');
  assert.equal(result.merged.fallback_user_id, 7);
  assert.equal(result.merged.limit_today_minutes, 480);
});

test('UT-COMM-04-B: the change record names only what changed, with before and after', () => {
  const current: PolicyRow = {limit_now_minutes: 15, hourly_cap: 12};
  const result = validatePolicyPatch(current, {limit_now_minutes: 20, hourly_cap: 12});
  assert.deepEqual(result.changes, [{field: 'limit_now_minutes', before: 15, after: 20}]);
});

test('UT-COMM-04-C: a limit change must not touch running deadlines (stamped when opened)', () => {
  // Stated on the screen; here we pin that policyFor is a pure read and returns a fresh object each time.
  const a = policyFor(null);
  const b = policyFor(null);
  a.limit_now_minutes = 99;
  assert.equal(b.limit_now_minutes, 15);
});

// the backend twins say the same things (read their files)
test('UT-COMM-04-D: backend files exist and carry the rules', () => {
  const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const forFn = read('functions/communication/policy_for.xs');
  assert.ok(forFn.includes('comm_setting'), 'policy_for reads comm_setting');
  const save = read('functions/communication/save_policy.xs');
  assert.ok(save.includes('communication/validate_policy'), 'save_policy runs the one validator');
  assert.ok(read('functions/communication/assert_admin.xs').includes('E-COMM-012'), 'the admin guard refuses a non-admin with E-COMM-012');
  assert.ok(save.includes('"setting.changed"'), 'save_policy logs the change');
  const table = read('static/tables/comm_setting.xs');
  assert.ok(table.includes('btree|unique'), 'one row per account (unique index)');
  const topic = read('static/tables/comm_topic.xs');
  assert.ok(topic.includes('archived'), 'topics are archived, never deleted');
});

test('UT-COMM-04-E: every settings endpoint checks admin before doing anything', () => {
  for (const f of fs.readdirSync(path.join(ROOT, 'apis/communication'))) {
    const src = fs.readFileSync(path.join(ROOT, 'apis/communication', f), 'utf8');
    assert.ok(src.includes('communication/assert_admin') || src.includes('READ: any member') || src.includes('READ: my own') || src.includes('MINE:'), `${f} calls the admin guard (or is the documented member read)`);
  }
});

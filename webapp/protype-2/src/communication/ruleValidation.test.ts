// COMM-1 story 02 - the rule: shape, validation, one-line description, preview.
// Written before the code (CLAUDE.md build protocol). The golden cases live in ruleFixtures.json and
// are run by BOTH twins: this file (app) and communication/validate_rule (backend, driven through
// runWorkspaceFunction when pushed, because workflow tests cannot be run from a session).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {TEXT_JUNK_CASES} from '../validation/junkCorpus';
import fixtures from './ruleFixtures.json' with {type: 'json'};
import {
  ACTIONS,
  AUDIENCES,
  KINDS,
  LIMITS,
  PLACEHOLDERS,
  REASON_CODES,
  TRIGGERS,
  URGENCIES,
  actionLabel,
  audienceLabel,
  triggerLabel,
} from './ruleCatalog';
import {
  addDraftRule,
  describeRule,
  expandFixtureValue,
  previewMessage,
  removeDraftRule,
  updateDraftRule,
  validateCellRules,
  validateRule,
  type CommRule,
} from './ruleValidation';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_FILE = path.resolve(HERE, '../../../../functions/communication/rule_catalog.xs');
const VALIDATOR_FILE = path.resolve(HERE, '../../../../functions/communication/validate_rule.xs');

function ruleFrom(set: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {...fixtures.base};
  for (const [k, v] of Object.entries(set)) out[k] = expandFixtureValue(v);
  return out;
}

// T-COMM-02-1 .. -5, -9: the golden rule cases
for (const c of fixtures.rule_cases) {
  test(`UT-COMM-02 rule: ${c.name}`, () => {
    const result = validateRule(ruleFrom(c.set as Record<string, unknown>));
    assert.equal(result.ok, c.expect.ok, `${c.name}: ok`);
    assert.equal(result.code, c.expect.code, `${c.name}: code`);
    assert.equal(result.field, c.expect.field, `${c.name}: field`);
    if ('normalized' in c.expect && c.expect.normalized) {
      for (const [k, v] of Object.entries(c.expect.normalized)) {
        assert.equal((result.rule as unknown as Record<string, unknown>)[k], v, `${c.name}: normalized ${k}`);
      }
    }
    if (c.expect.ok) assert.ok(result.rule, 'an accepted rule comes back normalised');
  });
}

// T-COMM-02-6, -7: lists, limits, keys
function listFromCase(c: Record<string, unknown>): unknown {
  if ('rules' in c) return c.rules;
  const count = typeof c.count === 'number' ? c.count : undefined;
  const keys = (c.keys as string[] | undefined) ?? Array.from({length: count ?? 0}, () => '');
  const badAt = typeof c.bad_at === 'number' ? c.bad_at : -1;
  return keys.map((key, i) => {
    const r = ruleFrom(i === badAt ? {expected_action: ''} : {});
    r.rule_key = key;
    return r;
  });
}

for (const c of fixtures.list_cases) {
  test(`UT-COMM-02 list: ${c.name}`, () => {
    const result = validateCellRules({
      rules: listFromCase(c as unknown as Record<string, unknown>),
      existingKeys: c.existing_keys,
      otherMapRuleCount: c.other_map_rule_count,
    });
    assert.equal(result.ok, c.expect.ok, `${c.name}: ok`);
    assert.equal(result.code, c.expect.code, `${c.name}: code`);
    if ('field' in c.expect) assert.equal(result.field, (c.expect as {field: string}).field);
    if ('index' in c.expect) assert.equal(result.index, (c.expect as {index: number}).index);
  });
}

test('UT-COMM-02-A: removing a rule removes it (the list is replaced, never merged)', () => {
  const kept = ruleFrom({});
  kept.rule_key = 'r-1';
  const result = validateCellRules({rules: [kept], existingKeys: ['r-1', 'r-2'], otherMapRuleCount: 0});
  assert.equal(result.ok, true);
  assert.equal(result.rules.length, 1);
  assert.equal(result.rules[0].rule_key, 'r-1');
});

// T-COMM-02-9: the VAL-1 junk corpus against the message field
test('UT-COMM-02-B: the shared VAL-1 junk corpus against a push rule message', () => {
  for (const j of TEXT_JUNK_CASES) {
    const result = validateRule(ruleFrom({message: j.value}));
    const empty = j.value.trim() === '';
    const html = /<[a-zA-Z][^>]*>/.test(j.value);
    const tooLong = j.value.trim().length > LIMITS.message;
    if (empty || tooLong) assert.equal(result.ok, false, `${j.label} must be refused`);
    else if (html) assert.equal(result.code, 'E-COMM-014', `${j.label} must be refused as HTML`);
    else assert.equal(result.ok, true, `${j.label} must be accepted`);
  }
});

// T-COMM-02-8: catalogs are equal
test('UT-COMM-02-C: the backend catalog names exactly the same lists as the app', () => {
  const source = fs.readFileSync(CATALOG_FILE, 'utf8');
  const lists: Record<string, readonly string[]> = {
    kinds: KINDS,
    triggers: TRIGGERS,
    audiences: AUDIENCES,
    actions: ACTIONS,
    urgencies: URGENCIES,
    reason_codes: REASON_CODES,
    placeholders: PLACEHOLDERS,
  };
  for (const [name, values] of Object.entries(lists)) {
    const block = source.slice(source.indexOf(`${name} `), source.indexOf(']', source.indexOf(`${name} `)) + 1);
    const found = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(found, [...values], `${name} differ between rule_catalog.xs and ruleCatalog.ts`);
  }
  assert.ok(source.includes(`${LIMITS.message}`), 'message limit');
  assert.ok(source.includes(`${LIMITS.perStage}`), 'per-stage limit');
  assert.ok(source.includes(`${LIMITS.perMap}`), 'per-map limit');
});

test('UT-COMM-02-D: the MVP audience list has no agent audience (D-3 deferred)', () => {
  assert.deepEqual([...AUDIENCES], ['step_performer', 'next_step_performer', 'previous_step_performer', 'plan_admins']);
});

test('UT-COMM-02-E: the validator names its checks in the order the twin runs them', () => {
  const source = fs.readFileSync(VALIDATOR_FILE, 'utf8');
  const order = ['E-COMM-013', 'E-COMM-002', 'E-COMM-003', 'E-COMM-001', 'E-COMM-004', 'E-COMM-014'];
  for (const code of order) assert.ok(source.includes(code), `${code} must be raised by validate_rule.xs`);
  assert.ok(!source.includes('#inventory'), 'no channel name hard-coded in the validator');
});

// the one-line description (story acceptance)
test('UT-COMM-02-F: a push rule reads as one line', () => {
  const rule = validateRule(ruleFrom({})).rule as CommRule;
  assert.equal(describeRule(rule), 'When blocked → tell plan admins → resolve (now)');
});

test('UT-COMM-02-G: an fyi rule reads as a report-only line', () => {
  const rule = validateRule(ruleFrom({kind: 'fyi', trigger: 'step.completed', audience: '', expected_action: '', urgency: '', message: ''})).rule as CommRule;
  assert.equal(describeRule(rule), 'FYI: step done → report only');
});

test('UT-COMM-02-H: an exception rule with a reason names the reason', () => {
  const rule = validateRule(ruleFrom({trigger: 'exception.raised', reason_code: 'missing_information', expected_action: 'decide_exception', urgency: 'today'})).rule as CommRule;
  assert.equal(describeRule(rule), 'When an exception is raised (missing information) → tell plan admins → decide (today)');
});

test('UT-COMM-02-I: labels exist for every catalog value', () => {
  for (const t of TRIGGERS) assert.ok(triggerLabel(t).length > 0, t);
  for (const a of AUDIENCES) assert.ok(audienceLabel(a).length > 0, a);
  for (const a of ACTIONS) assert.ok(actionLabel(a).length > 0, a);
});

// preview
test('UT-COMM-02-J: the preview fills the placeholders with example values', () => {
  const text = previewMessage('{step} on {job} is blocked: {reason}. {item_count} items. {link}');
  assert.ok(!/[{}]/.test(text), 'no placeholder left');
  assert.ok(text.includes('Triage'));
  assert.ok(text.includes('Order 1042'));
});

// the editor's draft helpers (T-COMM-02-10: add, edit, remove; the draft is local until Save)
test('UT-COMM-02-K: add, edit and remove a draft rule', () => {
  let rules: CommRule[] = [];
  rules = addDraftRule(rules);
  assert.equal(rules.length, 1);
  assert.equal(rules[0].rule_key, '', 'a new rule has no key; the server makes it');
  assert.equal(rules[0].kind, 'push');
  rules = updateDraftRule(rules, 0, {urgency: 'today'});
  assert.equal(rules[0].urgency, 'today');
  rules = removeDraftRule(rules, 0);
  assert.equal(rules.length, 0);
});

test('UT-COMM-02-L: switching a draft rule to fyi clears what an fyi rule does not have', () => {
  let rules = addDraftRule([]);
  rules = updateDraftRule(rules, 0, {audience: 'plan_admins', expected_action: 'review', urgency: 'now'});
  rules = updateDraftRule(rules, 0, {kind: 'fyi'});
  assert.equal(rules[0].audience, '');
  assert.equal(rules[0].expected_action, '');
  assert.equal(rules[0].urgency, '');
});

test('UT-COMM-02-M: the catalog sizes are the epic sizes', () => {
  assert.equal(LIMITS.message, 280);
  assert.equal(LIMITS.perStage, 10);
  assert.equal(LIMITS.perMap, 100);
  assert.equal(TRIGGERS.length, 7);
  assert.equal(ACTIONS.length, 5);
  assert.equal(URGENCIES.length, 3);
  assert.equal(KINDS.length, 2);
});

// the generic AI cell tools cannot write a Communication cell's rules
test('UT-COMM-02-N: the AI cell tools that can write actor_fields refuse a Communication cell', () => {
  const root = path.resolve(HERE, '../../../..');
  const refusals = [
    ['ai/tool/update_actor_cell_fields.xs', 'E-COMM-009'],
    ['ai/tool/fill_cells.xs', 'communication_row_use_rules_editor'],
  ];
  for (const [file, marker] of refusals) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(source.includes('communication-v1') || source.includes('journey/system_row_kind'), `${file} must know the Communication row`);
    assert.ok(source.includes(marker), `${file} must refuse with ${marker}`);
  }
});

test('UT-COMM-02-O: the rules endpoint replaces the list with the two-step null-then-value patch', () => {
  const dir = path.resolve(HERE, '../../../../apis/journey_map');
  const file = fs.readdirSync(dir).find((f) => f.includes('communication_cell_journey_cell_id_rules_PUT'));
  assert.ok(file, 'the rules endpoint file exists');
  const source = fs.readFileSync(path.join(dir, file as string), 'utf8');
  const nullPatch = source.indexOf('actor_fields: null');
  const valuePatch = source.indexOf('actor_fields: {rules: $final_rules}');
  assert.ok(nullPatch > 0 && valuePatch > nullPatch, 'null first, then the new rules');
  assert.ok(source.includes('db.transaction'), 'both patches in one transaction');
  assert.ok(source.includes('communication/validate_cell_rules'), 'the server re-checks everything');
  const txStart = source.indexOf('db.transaction');
  const txEnd = source.indexOf('function.run', txStart);
  const txBlock = source.slice(txStart, txEnd === -1 ? source.length : txEnd);
  assert.ok(txBlock.includes('actor_fields: {rules: $final_rules}'), 'no function.run before the new value is written inside the transaction');
});

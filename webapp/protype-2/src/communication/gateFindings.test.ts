// COMM-1 story 03 - the publish check on rules, and freezing rules into the version.
// Written before the code (CLAUDE.md build protocol). The gate cases live in gateFixtures.json and are run
// by BOTH twins: this file (app) and communication/gate_findings (backend, through runWorkspaceFunction).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import fixtures from './gateFixtures.json' with {type: 'json'};
import {communicationFindings, type FrozenRule} from './gateFindings';
import {buildCommunicationBlock} from './snapshotBlock';
import {canonicalizeSnapshot, type MapSnapshot} from '../versionHash';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');

function rulesFor(list: Array<Record<string, unknown>>): FrozenRule[] {
  return list.map((patch) => ({...(fixtures.rule as FrozenRule), ...(patch as Partial<FrozenRule>)}));
}

// T-COMM-03-4, -5, -6, -9: the golden gate cases
for (const c of fixtures.cases) {
  test(`UT-COMM-03 gate: ${c.name}`, () => {
    const result = communicationFindings({
      stages: fixtures.stages,
      rules: rulesFor(c.rules as Array<Record<string, unknown>>),
      communicationRowCount: c.row_count,
      kind: c.kind,
    });
    assert.deepEqual(
      result.blockers.map((b) => ({code: b.code, error_code: b.error_code, stage_key: b.stage_key, rule_key: b.rule_key})),
      c.blockers,
      `${c.name}: blockers`,
    );
    assert.deepEqual(
      result.warnings.map((w) => ({code: w.code, stage_key: w.stage_key, count: w.count})),
      c.warnings,
      `${c.name}: warnings`,
    );
    for (const b of result.blockers) {
      assert.ok(b.message.includes(`(${b.error_code})`), 'every blocker message carries its code');
      assert.equal(b.lens_key, 'communication', 'every finding points at the Communication row');
    }
  });
}

test('UT-COMM-03-A: the next-step message says so in plain words', () => {
  const r = communicationFindings({
    stages: fixtures.stages,
    rules: rulesFor([{stage_key: 's3', audience: 'next_step_performer'}]),
    communicationRowCount: 1,
    kind: 'action',
  });
  assert.ok(r.blockers[0].message.startsWith('There is no next step after this one.'));
});

// ── freezing: the snapshot block and the hash ─────────────────────────────────────────────

const BASE_SNAPSHOT: MapSnapshot = {
  schema_version: 1,
  title: 'Freeze fixture',
  stages: [
    {key: 's1', label: 'Receive', owner_lens_key: 'lens-2'},
    {key: 's2', label: 'Wash', owner_lens_key: 'lens-2'},
  ],
  lenses: [{key: 'lens-2', label: 'Ops', actor_type: 'internal', does_planned_work: true}],
  cells: [{stage_key: 's1', lens_key: 'lens-2', task: 'Count', done_when: 'Counted', duration_minutes: 10}],
  links: [],
};

// T-COMM-03-1, -2: no rules = byte-for-byte what it was
test('UT-COMM-03-B: a snapshot with no communication block canonicalises exactly as before', () => {
  const before = canonicalizeSnapshot(BASE_SNAPSHOT);
  const withUndefined = canonicalizeSnapshot({...BASE_SNAPSHOT, communication: undefined});
  assert.equal(withUndefined, before);
  assert.ok(!before.includes('crule|'));
});

test('UT-COMM-03-C: an empty rule list builds NO block at all (so the hash cannot move)', () => {
  assert.equal(buildCommunicationBlock(['s1', 's2'], []), undefined);
});

// T-COMM-03-3, -8: rules frozen in a fixed order, whatever order they arrive in
const RULE_A: FrozenRule = {...(fixtures.rule as FrozenRule), stage_key: 's2', rule_key: 'r-b'};
const RULE_B: FrozenRule = {...(fixtures.rule as FrozenRule), stage_key: 's1', rule_key: 'r-z'};
const RULE_C: FrozenRule = {...(fixtures.rule as FrozenRule), stage_key: 's1', rule_key: 'r-a', kind: 'fyi', trigger: 'step.completed', audience: '', expected_action: '', urgency: '', message: ''};

test('UT-COMM-03-D: the block is sorted by stage order, then rule key', () => {
  const block = buildCommunicationBlock(['s1', 's2'], [RULE_A, RULE_B, RULE_C]) ?? [];
  assert.deepEqual(block.map((r) => `${r.stage_key}/${r.rule_key}`), ['s1/r-a', 's1/r-z', 's2/r-b']);
});

test('UT-COMM-03-E: the same rules in a different order give the same canonical text', () => {
  const one = canonicalizeSnapshot({...BASE_SNAPSHOT, communication: buildCommunicationBlock(['s1', 's2'], [RULE_A, RULE_B, RULE_C])});
  const two = canonicalizeSnapshot({...BASE_SNAPSHOT, communication: buildCommunicationBlock(['s1', 's2'], [RULE_C, RULE_A, RULE_B])});
  assert.equal(one, two);
});

test('UT-COMM-03-F: the frozen lines are exact (pinned bytes both twins must produce)', () => {
  const canonical = canonicalizeSnapshot({...BASE_SNAPSHOT, communication: buildCommunicationBlock(['s1', 's2'], [RULE_A, RULE_B, RULE_C])});
  const lines = canonical.split('\n').filter((l) => l.startsWith('crule|'));
  assert.deepEqual(lines, [
    'crule|s1|r-a|fyi|step.completed||||||',
    'crule|s1|r-z|push|step.blocked||plan_admins|resolve_block|now||Check {job}',
    'crule|s2|r-b|push|step.blocked||plan_admins|resolve_block|now||Check {job}',
  ]);
  assert.ok(canonical.endsWith('crule|s2|r-b|push|step.blocked||plan_admins|resolve_block|now||Check {job}\n'), 'rules are the last lines');
});

test('UT-COMM-03-F2: the sha256 matches the one the live backend produced for the same snapshot (pinned 2026-11-29)', async () => {
  const {createHash} = await import('node:crypto');
  const rules: FrozenRule[] = [
    {...RULE_C},
    {...RULE_B},
    {...RULE_A, message: 'a|b\nc'},
  ];
  const canonical = canonicalizeSnapshot({...BASE_SNAPSHOT, communication: buildCommunicationBlock(['s1', 's2'], rules)});
  assert.equal(
    createHash('sha256').update(canonical).digest('hex'),
    'f7e382a77d6de5380f90b8537e493a3cbca159733168b4d5f10786f8f88f5046',
    'pub/canonical_hash returned this hash live; if this fails, the twins have drifted',
  );
});

test('UT-COMM-03-G: a pipe or newline inside a message is escaped like every other field', () => {
  const r: FrozenRule = {...RULE_B, message: 'a|b\nc'};
  const canonical = canonicalizeSnapshot({...BASE_SNAPSHOT, communication: buildCommunicationBlock(['s1', 's2'], [r])});
  assert.ok(canonical.includes('|a\\pb\\nc\n'));
});

test('UT-COMM-03-H: a draft edit after publishing cannot reach the frozen copy', () => {
  const draft = [{...RULE_B}];
  const frozen = buildCommunicationBlock(['s1', 's2'], draft) ?? [];
  draft[0].message = 'changed later';
  assert.equal(frozen[0].message, 'Check {job}', 'the block holds copies, not references to the draft');
});

// the backend twins say the same things (read their files)
test('UT-COMM-03-I: the backend hash and snapshot carry the communication block, presence-gated', () => {
  const hash = fs.readFileSync(path.join(ROOT, 'functions/pub/canonical_hash.xs'), 'utf8');
  assert.ok(hash.includes('"crule|"'), 'canonical_hash.xs writes crule lines');
  assert.ok(hash.includes('$input.snapshot.communication ?? []'), 'read through ?? so an old snapshot is unchanged');
  const snap = fs.readFileSync(path.join(ROOT, 'functions/pub/build_map_snapshot.xs'), 'utf8');
  assert.ok(snap.includes('|set:"communication":'), 'build_map_snapshot adds the block');
  assert.ok(/comm_rule_count > 0/.test(snap), 'only when there is at least one rule (counted, never compared to null)');
  assert.ok(snap.includes('communication-v1'), 'the Communication row is kept out of lenses[]');
});

test('UT-COMM-03-J: the gate runs the one rules check, and the check tool shares the gate', () => {
  const gate = fs.readFileSync(path.join(ROOT, 'functions/pub/evaluate_gate.xs'), 'utf8');
  assert.ok(gate.includes('communication/gate_findings'), 'evaluate_gate calls communication/gate_findings');
  const findings = fs.readFileSync(path.join(ROOT, 'functions/communication/gate_findings.xs'), 'utf8');
  assert.ok(findings.includes('communication/validate_rule'), 'the gate re-runs the story 02 checker on every rule');
  const tool = fs.readFileSync(path.join(ROOT, 'functions/pub/check_map_ready.xs'), 'utf8');
  assert.ok(tool.includes('pub/evaluate_gate'), 'check_publish_ready uses the same gate (T-COMM-03-7)');
});

test('UT-COMM-03-K: run time reads rules from a version only', () => {
  const src = fs.readFileSync(path.join(ROOT, 'functions/communication/rules_for_version.xs'), 'utf8');
  assert.ok(src.includes('journey_map_version'), 'reads the frozen version');
  assert.ok(!src.includes('db.query journey_cell') && !src.includes('db.get journey_cell'), 'never reads the draft');
});

test('UT-COMM-03-L: a knowledge map cannot get a Communication row', () => {
  const src = fs.readFileSync(path.join(ROOT, 'functions/communication/ensure_communication_row.xs'), 'utf8');
  assert.ok(src.includes('map/kind_of'), 'asks the one kind rule');
  assert.ok(src.includes('E-COMM-017'), 'refuses with E-COMM-017');
});

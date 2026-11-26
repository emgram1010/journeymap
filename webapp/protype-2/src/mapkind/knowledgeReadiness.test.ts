import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {computeKnowledgeReadiness, type KnowledgeStageInput} from '../readiness';

// MAPKIND-1 story 02: a knowledge map's publish check. The app twin is tested over the shared golden
// file; the server gate is checked by reading its source (the live run over the same file is in the
// epic's Test Results).

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const GATE = 'functions/pub/evaluate_gate.xs';

interface GoldenCase {
  name: string;
  title: string;
  stages: KnowledgeStageInput[];
  expect: {ready: boolean; ready_count: number; total: number; blockers: {code: string; stage_key: string | null}[]};
}
const golden: {cases: GoldenCase[]} = JSON.parse(read('webapp/protype-2/src/fixtures/knowledge-readiness-golden.json'));

const asSet = (list: {code: string; stage_key: string | null}[]) =>
  list.map((b) => `${b.stage_key ?? '-'}:${b.code}`).sort();

test('UT-MAPKIND-04-a: the app twin matches every golden case', () => {
  assert.ok(golden.cases.length >= 8);
  for (const c of golden.cases) {
    const r = computeKnowledgeReadiness({workTypeName: c.title}, c.stages);
    assert.equal(r.ready, c.expect.ready, `${c.name}: ready`);
    assert.equal(r.readyCount, c.expect.ready_count, `${c.name}: ready_count`);
    assert.equal(r.total, c.expect.total, `${c.name}: total`);
    const got = [
      ...r.mapReasons.map((code) => ({code, stage_key: null})),
      ...r.perStage.flatMap((s) => s.reasons.map((code) => ({code, stage_key: s.stageKey}))),
    ];
    assert.deepEqual(asSet(got), asSet(c.expect.blockers), `${c.name}: blockers`);
  }
});

test('UT-MAPKIND-04-b: a knowledge map never gets a work rule', () => {
  const r = computeKnowledgeReadiness({workTypeName: 'X'}, [{key: 's1', label: 'A', texts: []}]);
  const codes = r.perStage.flatMap((s) => s.reasons);
  for (const work of ['NO_OWNER', 'OWNER_NOT_WORK_ROLE', 'NO_TASK', 'NO_DURATION', 'PARTIAL_WORK_CELL']) {
    assert.ok(!codes.includes(work as never), work);
  }
});

test('UT-MAPKIND-04-c: pure, never mutates its input', () => {
  const stages = Object.freeze([Object.freeze({key: 's1', label: 'A', texts: Object.freeze(['t'])})]);
  assert.doesNotThrow(() => computeKnowledgeReadiness(Object.freeze({workTypeName: 'X'}), stages));
});

test('UT-MAPKIND-05-a: the gate asks kind_of only when given a map id, and an empty id takes the old path', () => {
  const src = read(GATE);
  assert.match(src, /int journey_map_id\?/);
  assert.match(src, /if \(\$input\.journey_map_id != 0\) \{\s*function\.run "map\/kind_of"/);
  assert.match(src, /var \$kind \{\s*value = "action"\s*\}/, 'no id = action = today');
  assert.match(src, /kind\s*: \$kind/, 'the answer says which check ran');
});

test('UT-MAPKIND-05-b: the knowledge branch keeps exactly the title and stage rules and adds STAGE_HAS_NO_TEXT', () => {
  const src = read(GATE);
  for (const keep of ['"NO_WORK_TYPE_NAME"', '"NO_STAGES"', '"NO_STAGE_NAME"']) assert.ok(src.includes(keep), keep);
  for (const work of ['NO_OWNER', 'OWNER_NOT_WORK_ROLE', 'NO_TASK', 'NO_DURATION', 'PARTIAL_WORK_CELL']) {
    assert.ok(!src.includes(`"${work}"`), `${work} is never named in the gate: the knowledge branch keeps an allow-list`);
  }
  assert.match(src, /code\s*: "STAGE_HAS_NO_TEXT"/);
  assert.match(src, /"PLACEHOLDER_TITLE"/, 'the real-title rule still applies to both kinds');
  assert.match(src, /\$r\.text_len == 0/, 'branches on the loop item (CLAUDE.md)');
  assert.doesNotMatch(src, /\|contains:/);
  assert.doesNotMatch(src, /\$[\w.]+\[/, 'no positional indexing');
});

test('UT-MAPKIND-05-c: evaluate_readiness, the pure mirror, is untouched', () => {
  assert.doesNotMatch(read('functions/pub/evaluate_readiness.xs'), /kind|knowledge/i);
});

test('UT-MAPKIND-05-d: every caller of the gate passes the map id', () => {
  for (const file of [
    'apis/journey_map/201_journey_map_journey_map_id_publish_POST.xs',
    'apis/journey_map/520_journey_map_journey_map_id_readiness_GET.xs',
    'functions/pub/check_map_ready.xs',
  ]) {
    const src = read(file);
    const call = src.slice(src.indexOf('function.run "pub/evaluate_gate"'));
    assert.match(call.slice(0, 400), /journey_map_id\s*:\s*\$input\.journey_map_id/, file);
  }
});

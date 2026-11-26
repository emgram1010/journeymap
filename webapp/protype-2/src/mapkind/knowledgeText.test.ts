import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {canonicalizeSnapshot, hashSnapshot, type MapSnapshot} from '../versionHash';
import goldenKnowledgeJson from '../fixtures/version-hash-golden-knowledge.json';
import goldenBriefJson from '../fixtures/version-hash-golden-brief.json';
import goldenV2Json from '../fixtures/version-hash-golden-v2.json';

// MAPKIND-1 story 03: a knowledge map's version freezes every word that was signed off, in
// `knowledge_text`. Presence-gated like BRIEF-1 (no schema bump), so every existing hash is unchanged.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
type Golden = {snapshot: MapSnapshot; expected_canonical: string; expected_hash: string};
const goldenKnowledge = goldenKnowledgeJson as unknown as Golden;
const goldenBrief = goldenBriefJson as unknown as Golden;
const goldenV2 = goldenV2Json as unknown as Golden;
const clone = (s: MapSnapshot): MapSnapshot => JSON.parse(JSON.stringify(s)) as MapSnapshot;

test('UT-MAPKIND-07-a: the knowledge golden canonicalises and hashes as pinned', async () => {
  assert.equal(canonicalizeSnapshot(goldenKnowledge.snapshot), goldenKnowledge.expected_canonical);
  assert.match(goldenKnowledge.expected_hash, /^[0-9a-f]{64}$/, 'hash pinned');
  assert.equal(await hashSnapshot(goldenKnowledge.snapshot), goldenKnowledge.expected_hash);
});

test('UT-MAPKIND-07-b: every older golden keeps its exact hash', async () => {
  assert.equal(await hashSnapshot(goldenBrief.snapshot), goldenBrief.expected_hash);
  assert.equal(await hashSnapshot(goldenV2.snapshot), goldenV2.expected_hash);
});

test('UT-MAPKIND-07-c: absent or empty knowledge_text adds nothing', () => {
  const without = clone(goldenKnowledge.snapshot);
  delete (without as {knowledge_text?: unknown}).knowledge_text;
  const empty = clone(goldenKnowledge.snapshot);
  empty.knowledge_text = [];
  assert.equal(canonicalizeSnapshot(empty), canonicalizeSnapshot(without));
  assert.doesNotMatch(canonicalizeSnapshot(without), /ktext\|/);
});

test('UT-MAPKIND-07-d: any changed word changes the hash', async () => {
  const changed = clone(goldenKnowledge.snapshot);
  changed.knowledge_text![1].text = 'A plan exists';
  assert.notEqual(await hashSnapshot(changed), goldenKnowledge.expected_hash);
});

test('UT-MAPKIND-07-e: the server hash emits the same ktext line, after the brief lines', () => {
  const src = read('functions/pub/canonical_hash.xs');
  assert.match(src, /\$input\.snapshot\.knowledge_text \?\? \[\]/);
  assert.match(src, /"ktext\|" ~ \$kt_stage ~ "\|" ~ \$kt_lens ~ "\|" ~ \$kt_text ~ "\\n"/);
  assert.ok(src.indexOf('"ktext|"') > src.indexOf('"bfield|"'), 'ktext lines come last, as in versionHash.ts');
});

test('UT-MAPKIND-07-f: the snapshot freezes knowledge text only for a knowledge map, ignoring display checkboxes', () => {
  const src = read('functions/pub/build_map_snapshot.xs');
  const start = src.indexOf('// ── MAPKIND-1');
  assert.ok(start > -1, 'MAPKIND-1 block present');
  const block = src.slice(start, src.indexOf('// ── RATE-1', start));
  assert.match(block, /function\.run "map\/kind_of"/);
  assert.match(block, /"_goal"/, 'stage goals are frozen too');
  assert.doesNotMatch(block, /hidden/, 'a sign-off freezes what was signed, not what is displayed');
  assert.match(src, /\|set:"knowledge_text":\$knowledge_text/);
  assert.match(src, /\$knowledge_text_count > 0/, 'presence-gated: an action map keeps its old snapshot');
});

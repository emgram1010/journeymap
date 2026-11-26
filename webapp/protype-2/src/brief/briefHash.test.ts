// BRIEF-1 story 03 — the task brief frozen inside a map version, and its hash.
// Written before the code (CLAUDE.md build protocol).
//
// DESIGN (differs from the epic's "schema v3", see Epic-28 S-9): every
// reader in the codebase treats `schema_version >= 2` as "this map has an
// Items row". Bumping to 3 would make a map with no Items row look like it
// has one. So schema_version is NOT changed. The brief rides in two new
// arrays, stage_briefs and cell_briefs, and the hash emits them only when
// they are present and non-empty. A stored snapshot without them
// re-serialises to exactly its old bytes.
import assert from 'node:assert/strict';
import test from 'node:test';
import {canonicalizeSnapshot, hashSnapshot} from '../versionHash';
import type {MapSnapshot} from '../versionHash';
import goldenBriefJson from '../fixtures/version-hash-golden-brief.json';
import goldenV2Json from '../fixtures/version-hash-golden-v2.json';

const goldenBrief = goldenBriefJson as unknown as {snapshot: MapSnapshot; expected_canonical: string; expected_hash: string};
const goldenV2 = goldenV2Json as unknown as {snapshot: MapSnapshot; expected_canonical: string; expected_hash: string};
const clone = (s: MapSnapshot): MapSnapshot => JSON.parse(JSON.stringify(s)) as MapSnapshot;

const V1_BASE: MapSnapshot = {
  schema_version: 1,
  title: 'Leads to sales',
  stages: [
    {key: 's1', label: 'Initial contact', owner_lens_key: 'lens-2'},
    {key: 's2', label: 'Quote', owner_lens_key: 'lens-2'},
  ],
  lenses: [
    {key: 'lens-1', label: 'Customer', actor_type: 'customer', does_planned_work: false},
    {key: 'lens-2', label: 'Sales Coordinator', actor_type: 'internal', does_planned_work: true},
  ],
  cells: [
    {stage_key: 's1', lens_key: 'lens-2', task: 'Log the lead', done_when: 'CRM record exists', duration_minutes: 15},
    {stage_key: 's2', lens_key: 'lens-2', task: 'Draft the quote', done_when: null, duration_minutes: 90},
  ],
  links: [{stage_key: 's2', lens_key: 'lens-2', link_type: 'exception', target_map_id: 42}],
};
const V1_PINNED = '0c62343204f24db1f11a906693f342101ee41122eaa7402f25cb3d3db9c97109';

test('UT-BRIEF-1-20: a version with no brief keeps its old hash (v1 pin)', async () => {
  assert.equal(await hashSnapshot(V1_BASE), V1_PINNED);
});

test('UT-BRIEF-1-21: empty brief arrays add nothing — same bytes as no arrays', async () => {
  const empty: MapSnapshot = {...clone(V1_BASE), stage_briefs: [], cell_briefs: []};
  assert.equal(canonicalizeSnapshot(empty), canonicalizeSnapshot(V1_BASE));
  assert.equal(await hashSnapshot(empty), V1_PINNED);
});

test('UT-BRIEF-1-22: the v2 golden is untouched by the brief serialiser', async () => {
  assert.equal(canonicalizeSnapshot(goldenV2.snapshot), goldenV2.expected_canonical);
  assert.equal(await hashSnapshot(goldenV2.snapshot), goldenV2.expected_hash);
});

test('UT-BRIEF-1-23: schema_version is not changed by a brief', () => {
  assert.equal(goldenBrief.snapshot.schema_version, 1);
  assert.match(goldenBrief.expected_canonical, /^v1\n/);
});

test('UT-BRIEF-1-24: the brief golden is pinned (Xano must match byte for byte)', async () => {
  assert.equal(canonicalizeSnapshot(goldenBrief.snapshot), goldenBrief.expected_canonical);
  assert.equal(await hashSnapshot(goldenBrief.snapshot), goldenBrief.expected_hash);
});

test('UT-BRIEF-1-25: brief lines come after every older line, in a fixed order', () => {
  const lines = goldenBrief.expected_canonical.trimEnd().split('\n');
  const firstBrief = lines.findIndex((l) => /^(sbrief|cbrief|bfield)\|/.test(l));
  assert.ok(firstBrief > 0);
  for (const l of lines.slice(0, firstBrief)) assert.ok(!/^(sbrief|cbrief|bfield)\|/.test(l));
  for (const l of lines.slice(firstBrief)) assert.match(l, /^(sbrief|cbrief|bfield)\|/);
  // Each cell brief is followed by its own fields, before the next cell brief.
  const tags = lines.slice(firstBrief).map((l) => l.split('|')[0]);
  assert.deepEqual(tags, ['sbrief', 'sbrief', 'cbrief', 'bfield', 'bfield', 'cbrief', 'bfield']);
});

test('UT-BRIEF-1-26: changing any brief text changes the hash', async () => {
  const goal = clone(goldenBrief.snapshot);
  goal.stage_briefs![0].goal += '!';
  const desc = clone(goldenBrief.snapshot);
  desc.stage_briefs![1].description = 'other';
  const note = clone(goldenBrief.snapshot);
  note.cell_briefs![0].note = 'other';
  const field = clone(goldenBrief.snapshot);
  field.cell_briefs![0].fields[0].value += ' too';
  const audience = clone(goldenBrief.snapshot);
  audience.cell_briefs![0].fields[0].audience = 'plan';
  const dropped = clone(goldenBrief.snapshot);
  dropped.cell_briefs![1].fields = [];
  for (const changed of [goal, desc, note, field, audience, dropped]) {
    assert.notEqual(await hashSnapshot(changed), goldenBrief.expected_hash);
  }
});

test('UT-BRIEF-1-27: text that looks like structure is escaped, not mistaken for a new line or field', () => {
  const tricky = clone(goldenBrief.snapshot);
  tricky.stage_briefs![0].goal = 'a|b\nsbrief|s9|fake|x\\y';
  const out = canonicalizeSnapshot(tricky);
  assert.ok(out.includes('sbrief|s1|a\\pb\\nsbrief\\ps9\\pfake\\px\\\\y|'));
  assert.equal(out.split('\n').filter((l) => l.startsWith('sbrief|')).length, 2);
});

test('UT-BRIEF-1-28: a missing piece of a brief renders like an empty one (old or hand-built rows never crash)', () => {
  const partial = clone(goldenBrief.snapshot) as unknown as {
    stage_briefs: Array<Record<string, unknown>>;
    cell_briefs: Array<Record<string, unknown>>;
  };
  partial.stage_briefs[0] = {stage_key: 's1'};
  partial.cell_briefs[1] = {stage_key: 's2', lens_key: 'lens-2'};
  const out = canonicalizeSnapshot(partial as unknown as MapSnapshot);
  assert.ok(out.includes('sbrief|s1||\n'));
  assert.ok(out.includes('cbrief|s2|lens-2|\n'));
});

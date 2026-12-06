// LINK-1 story 07 — links reach the running work. Written before the code (CLAUDE.md build protocol).
// The label is frozen into the published version WITHOUT being hashed (decision L-2); running work and
// list_my_tasks read links from the job's PINNED version only. XanoScript cannot run here, so the backend rules
// are checked by the shape of the files; the live behaviour is recorded in the story's Test Results.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {canonicalizeSnapshot, hashSnapshot, type MapSnapshot} from '../versionHash';
import {childTitle, exceptionLinksForStage} from '../exceptions/exceptionLinks';
import {sendOptionName, type SendOption} from '../exceptions/exceptionSheet';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const code = (src: string): string => src.replace(/\/\/.*$/gm, '');

const SNAPSHOT = 'functions/pub/build_map_snapshot.xs';
const HASH_XS = 'functions/pub/canonical_hash.xs';
const HASH_TS = 'webapp/protype-2/src/versionHash.ts';
const JOB_LINKS = 'functions/exceptions/job_links.xs';
const SPAWN = 'apis/planner/610_work-task_work_task_id_exception_POST.xs';
const MY_TASKS = 'ai/tool/list_my_tasks.xs';

// ── T-LINK-07-1: the label is frozen at Publish version ──

test('T-LINK-07-1: the snapshot links entry carries the label, read through ?? from a var', () => {
  const s = code(read(SNAPSHOT));
  const block = s.slice(s.indexOf('db.query journey_link'), s.indexOf('BRIEF-1') > 0 ? s.indexOf('BRIEF-1') : undefined);
  assert.ok(/\$link_row\.label \?\? ""/.test(block), 'old rows without a label read as ""');
  assert.ok(/label\s*:\s*\$link_label/.test(block), 'label comes from a var, not an inline expression');
});

// ── T-LINK-07-2: no stored hash changes ──

test('T-LINK-07-2: neither hash side reads the label', () => {
  const xs = code(read(HASH_XS));
  const linkPart = xs.slice(xs.indexOf('snapshot.links'));
  assert.ok(!/\$link\.label/.test(linkPart), 'canonical_hash.xs must not read link.label');
  const ts = read(HASH_TS);
  const line = ts.slice(ts.indexOf('for (const link of snapshot.links)'));
  assert.ok(!/link\.label/.test(line.slice(0, 300)), 'versionHash.ts must not read link.label');
});

const base = (): MapSnapshot =>
  ({
    schema_version: 1,
    title: 'Order',
    stages: [{key: 's1', label: 'Quote', position: 0}],
    lenses: [{key: 'l1', label: 'Rep', position: 0}],
    cells: [],
    links: [{stage_key: 's1', lens_key: 'l1', link_type: 'exception', target_map_id: 42}],
  }) as unknown as MapSnapshot;

test('T-LINK-07-2: the hash is identical with and without the label key', async () => {
  const without = base();
  const withLabel = base();
  (withLabel.links[0] as {label?: string}).label = 'Customer ghosted';
  assert.equal(canonicalizeSnapshot(withLabel), canonicalizeSnapshot(without));
  assert.equal(await hashSnapshot(withLabel), await hashSnapshot(without));
});

// ── T-LINK-07-4 / 07-5: old snapshots and the send-work screen ──

test('T-LINK-07-4: an old snapshot (no label key) reads as an empty label, no error', () => {
  const links = exceptionLinksForStage({links: [{stage_key: 's1', lens_key: 'l1', link_type: 'exception', target_map_id: 42}]}, 's1');
  assert.equal(links.length, 1);
  assert.equal(links[0].label, '');
});

test('T-LINK-07-5: a snapshot label reaches the step\'s exception choice', () => {
  const links = exceptionLinksForStage(
    {links: [{stage_key: 's1', lens_key: 'l1', link_type: 'exception', target_map_id: 42, label: 'Customer ghosted'}]},
    's1',
  );
  assert.equal(links[0].label, 'Customer ghosted');
});

test('T-LINK-07-5: two rows linking the same target: one choice, named by the last non-empty label (same as the server)', () => {
  const links = exceptionLinksForStage(
    {
      links: [
        {stage_key: 's1', lens_key: 'l1', link_type: 'exception', target_map_id: 42, label: 'Customer ghosted'},
        {stage_key: 's1', lens_key: 'l2', link_type: 'exception', target_map_id: 42, label: ''},
        {stage_key: 's1', lens_key: 'l3', link_type: 'exception', target_map_id: 42, label: 'No reply'},
      ],
    },
    's1',
  );
  assert.equal(links.length, 1);
  assert.equal(links[0].label, 'No reply');
  assert.equal(links[0].lens_key, 'l1');
});

test('T-LINK-07-5: the child title uses the label, and the target title when there is none', () => {
  assert.equal(childTitle('Order 12', 'Customer ghosted', 'Win-back', []), 'Order 12 · Customer ghosted');
  assert.equal(childTitle('Order 12', '', 'Win-back', []), 'Order 12 · Win-back');
});

const option = (over: Partial<SendOption>): SendOption => ({
  work_task_id: 1,
  stage_key: 's1',
  stage_label: 'Quote',
  target_map_id: 42,
  target_map_title: 'Win-back',
  published: true,
  ...over,
});

test('T-LINK-07-5: the send button names the label; an old version falls back to the map title', () => {
  assert.equal(sendOptionName(option({link_label: 'Customer ghosted'})), 'Customer ghosted');
  assert.equal(sendOptionName(option({link_label: ''})), 'Win-back');
  assert.equal(sendOptionName(option({})), 'Win-back');
});

test('T-LINK-07-5: job_links returns each option\'s label from the pinned snapshot', () => {
  const s = code(read(JOB_LINKS));
  assert.ok(/\.label \?\? ""/.test(s), 'reads the label through ??');
  assert.ok(/link_label\s*:/.test(s));
});

test('T-LINK-07-5: the spawn endpoint names the child after the label (same rule as childTitle)', () => {
  const s = code(read(SPAWN));
  assert.ok(/\.label \?\? ""/.test(s), 'reads the label through ??');
  assert.ok(/\$link_label/.test(s));
  assert.ok(/\$title_name/.test(s), 'title uses label-or-target');
});

// ── T-LINK-07-6 / 07-7: list_my_tasks, from the pinned version ──

test('T-LINK-07-6: list_my_tasks returns each task\'s links from its job\'s pinned version', () => {
  const s = code(read(MY_TASKS));
  assert.ok(/journey_map_version_id/.test(s), 'knows each job\'s pinned version');
  assert.ok(/snapshot/.test(s), 'reads the version snapshot');
  assert.ok(!/db\.query journey_link\b/.test(s), 'never reads live links (T-LINK-07-7)');
  assert.ok(/links\s*:/.test(s), 'each task has links');
  assert.ok(/"v:"/.test(s) && /"::"/.test(s), 'lookup keyed v:<version>::<stage>, no | in keys');
});

test('T-LINK-07-6: every type is listed; only exception can start a job, decided in one place', () => {
  const s = code(read(MY_TASKS));
  assert.equal((s.match(/== "exception"/g) ?? []).length, 1, 'one rule');
  assert.ok(/can_start_job/.test(s));
  assert.ok(/target_map_title/.test(s) && /missing/.test(s), 'a missing target is reported, never an error');
});

test('T-LINK-07-6: one snapshot read per distinct version, not per task', () => {
  const s = code(read(MY_TASKS));
  const reads = s.match(/db\.(query|get) journey_map_version/g) ?? [];
  assert.equal(reads.length, 2, 'the existing id list plus ONE snapshot query');
});

// ── Opus review of story 07 ──

test('review: the sent toast names the choice like the button did (label, else map)', () => {
  const s = read('webapp/protype-2/src/exceptions/ExceptionSendPanel.tsx');
  assert.ok(s.includes('const target = chosen ? sendOptionName(chosen)'));
});

test("review: list_my_tasks reads target titles from the caller's own account only", () => {
  const s = code(read(MY_TASKS));
  assert.ok(s.includes('$db.journey_map.id in $target_ids && $db.journey_map.account_id == $cop1_gate.account_id'));
});

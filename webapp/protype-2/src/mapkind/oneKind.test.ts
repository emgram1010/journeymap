import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {legacyKindToKind} from './kindModel';
import {mapLabelChips} from '../copilot/copilotMemoryModel';

// MAPKIND-1 decision 6 (founder, 2026-11-27): Action / Knowledge is the ONE kind. The older COP-4 label
// (insight / runnable) is retired: insight = Knowledge, runnable = Action. The old column is left
// untouched (frozen, never read, never written); nothing is dropped.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');

// ── the words ───────────────────────────────────────────────────────────────

test('UT-MAPKIND-10-a: the old words still mean something, mapped onto the one kind', () => {
  assert.equal(legacyKindToKind('insight'), 'knowledge');
  assert.equal(legacyKindToKind('runnable'), 'action');
  assert.equal(legacyKindToKind('knowledge'), 'knowledge');
  assert.equal(legacyKindToKind('action'), 'action');
  assert.equal(legacyKindToKind(''), null, 'no word = no kind to show');
  assert.equal(legacyKindToKind(undefined), null);
  assert.equal(legacyKindToKind('recipe'), null);
});

test('UT-MAPKIND-10-b: the label chips say Action / Knowledge, for new and old values alike', () => {
  const chip = (kind: string) => mapLabelChips({journey_map_id: 1, kind, made_by: '', tested_since: 0}).map((c) => c.text);
  assert.deepEqual(chip('knowledge'), ['Knowledge']);
  assert.deepEqual(chip('action'), ['Action']);
  assert.deepEqual(chip('insight'), ['Knowledge']);
  assert.deepEqual(chip('runnable'), ['Action']);
  assert.deepEqual(chip(''), []);
});

// ── the one word-mapping function ───────────────────────────────────────────

test('UT-MAPKIND-10-c: map/kind_word maps the words in one place, and is pure', () => {
  const src = read('functions/map/kind_word.xs');
  assert.match(src, /function "map\/kind_word"/);
  for (const w of ['"action"', '"runnable"', '"knowledge"', '"insight"']) assert.ok(src.includes(w), w);
  assert.doesNotMatch(src, /db\.|function\.run/, 'pure: no database, no other function');
  assert.match(src, /response = \{kind: \$kind, ok: /);
});

// ── the two writers ─────────────────────────────────────────────────────────

for (const [name, file, isAi] of [
  ['the copilot tool label_map', 'ai/tool/label_map.xs', 'true'],
  ['the owner endpoint copilot/map_label_set', 'apis/journey_map/652_copilot_map_label_set_POST.xs', 'false'],
] as const) {
  test(`UT-MAPKIND-10-d: ${name} sets the kind through the one setter, and never writes the old column`, () => {
    const src = read(file);
    assert.match(src, /function\.run "map\/kind_word"/, 'words mapped in one place');
    assert.match(src, /function\.run "map\/set_kind"/, 'the one writer');
    assert.match(src, new RegExp(`is_ai\\s*: ${isAi}`));
    const writes = src.match(/db\.(add|patch) copilot_map_profile \{[\s\S]*?\} as/g) ?? [];
    assert.ok(writes.length >= 2, 'the profile is still written (made by, sources, note, tested)');
    for (const w of writes) assert.doesNotMatch(w, /\bkind\s*:/, 'the old kind column is never written');
    assert.match(src, /function\.run "map\/kind_of"/, 'the answer reads the one kind back');
    const setAt = src.indexOf('function.run "map/set_kind"');
    const firstWrite = src.search(/db\.(add|patch) copilot_map_profile/);
    assert.ok(setAt > -1 && setAt < firstWrite, 'a refused kind change stops the label before anything is written');
  });
}

test('UT-MAPKIND-10-e: the copilot is told the new words', () => {
  const src = read('ai/tool/label_map.xs');
  assert.match(src, /kind \('knowledge'[^)]*'action'/);
  assert.doesNotMatch(src.split('\n').find((l) => l.includes('instructions')) ?? '', /'insight' for/);
});

// ── the two readers ─────────────────────────────────────────────────────────

for (const [name, file] of [
  ['business memory endpoint', 'apis/journey_map/648_copilot_business_memory_GET.xs'],
  ['the get_business_memory tool', 'ai/tool/get_business_memory.xs'],
] as const) {
  test(`UT-MAPKIND-10-f: the ${name} answers each map's kind from the one kind`, () => {
    const src = read(file);
    assert.match(src, /function\.run "map\/kind_of"/);
    assert.match(src, /\|set:"kind":\$pk_val/, "each row's kind is replaced by the one kind");
    assert.doesNotMatch(src, /map_profiles\s*:\s*\$profiles\b|map_labels\s*:\s*\$profiles\b/, 'the raw rows are never returned as they are');
  });
}

// ── the screens ─────────────────────────────────────────────────────────────

test('UT-MAPKIND-10-g: the label editor and the memory panel use Action / Knowledge', () => {
  const ed = read('webapp/protype-2/src/ArchitectureDetail.tsx');
  assert.match(ed, /<option value="action">Action<\/option>/);
  assert.match(ed, /<option value="knowledge">Knowledge<\/option>/);
  assert.doesNotMatch(ed, /<option value="insight">|<option value="runnable">/);
  const panel = read('webapp/protype-2/src/copilot/CopilotPanel.tsx');
  assert.match(panel, /legacyKindToKind\(p\.kind\) !== null/);
});

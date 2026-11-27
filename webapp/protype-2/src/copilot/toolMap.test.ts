import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

// TOOLMAP-1 story 01: the binding table (one approved "how to use this tool" map per write tool)
// and THE one rule that answers "may this tool write now?". These read the XanoScript source;
// the live proof (every reason on real rows) is in the epic's Test Results.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const TABLE = 'static/tables/189_ai_tool_map.xs';
const CHECK = 'functions/aim/tool_map_check.xs';

test('UT-TOOLMAP-01-a: one row per tool, pointing at one map', () => {
  const t = read(TABLE);
  assert.match(t, /table ai_tool_map \{/);
  assert.match(t, /text tool_name/);
  assert.match(t, /int journey_map_id\?\s*\{\s*table = "journey_map"/);
  assert.match(t, /\{type: "btree\|unique", field: \[\{name: "tool_name", op: "asc"\}\]\}/, 'the database refuses a second row for a tool');
  assert.match(t, /updated_at/, 'GOV-1 S2: a re-bind edits the row in place');
});

test('UT-TOOLMAP-01-b: the rule answers every reason, in a fixed order', () => {
  const src = read(CHECK);
  assert.match(src, /function "aim\/tool_map_check"/);
  for (const r of ['"ok"', '"no_map"', '"deleted"', '"archived"', '"not_published"']) assert.ok(src.includes(r), `reason ${r}`);
  const order = ['"no_map"', '"deleted"', '"archived"', '"not_published"'].map((r) => src.indexOf(r));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'no_map, then deleted, then archived, then not_published');
  assert.match(src, /response = \{ok: \$ok, reason: \$reason, journey_map_id: \$map_id, version_id: \$version_id, tool: \$input\.tool\}/);
});

test('UT-TOOLMAP-01-c: approved means a published version on a map that is not archived or deleted', () => {
  const src = read(CHECK);
  assert.match(src, /db\.query journey_map_version \{/, 'published = has a version');
  assert.match(src, /function\.run "journey\/deleted_map_ids"/, 'soft delete is read through the one function that reads it');
  assert.match(src, /status == "archived"/);
  assert.doesNotMatch(src, /\|contains:/, '|contains is false for every array (CLAUDE.md)');
  assert.doesNotMatch(src, /\$[\w.]+\[/, 'no positional indexing (CLAUDE.md)');
});

test('UT-TOOLMAP-01-f: the exempt list (founder, 2026-11-26) holds only record_my_task_event and is checked first', () => {
  const src = read(CHECK);
  assert.match(src, /value = \{"t::record_my_task_event": 1\}/, 'exactly one exempt tool');
  assert.ok(src.indexOf('"exempt"') > 0 && src.indexOf('"exempt"') < src.indexOf('"no_map"'), 'exempt is decided before no_map');
  assert.match(src, /value = \(\$reason == "ok" \|\| \$reason == "exempt"\)/, 'an exempt tool is ok');
});

test('UT-TOOLMAP-01-d: the rule only reads', () => {
  const src = read(CHECK);
  assert.doesNotMatch(src, /db\.(add|patch|del|edit)\b/);
});

test('UT-TOOLMAP-01-e: the schema audit knows the new table', () => {
  assert.match(read('webapp/protype-2/src/ops/schemaAudit.ts'), /ai_tool_map: \{naturalKeys: \[\['tool_name'\]\]\}/);
});

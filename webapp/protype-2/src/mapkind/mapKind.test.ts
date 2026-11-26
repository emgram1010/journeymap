import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

// MAPKIND-1 stories 01 and 04: a map is Action (default) or Knowledge; one rule reads the kind;
// plans accept action maps only. These read the XanoScript source; the live proof is in the epic's
// Test Results.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const TABLE = 'static/tables/190_journey_map_kind.xs';
const KIND_OF = 'functions/map/kind_of.xs';
const SET_KIND = 'functions/map/set_kind.xs';
const ENDPOINT = 'apis/journey_map/mapkind_journey_map_journey_map_id_kind_PATCH.xs';
const PLAN_CHECK = 'functions/planner/assert_maps_publishable.xs';
const PLAN_CALLERS = [
  'functions/planner_ops/accept_maps.xs',
  'apis/planner/550_template_POST.xs',
  'apis/planner/552_template_template_id_PATCH.xs',
];
const CASCADE = 'functions/journey/delete_map_cascade.xs';

// ── Story 01 ────────────────────────────────────────────────────────────────

test('UT-MAPKIND-01-a: one row per map, exactly two kinds', () => {
  const t = read(TABLE);
  assert.match(t, /table journey_map_kind \{/);
  assert.match(t, /int journey_map_id\?\s*\{\s*table = "journey_map"/);
  assert.match(t, /enum kind\?\s*\{\s*values = \["action", "knowledge"\]/);
  assert.match(t, /\{type: "btree\|unique", field: \[\{name: "journey_map_id", op: "asc"\}\]\}/, 'one row per map');
  assert.match(t, /updated_at/, 'GOV-1: a change edits the row in place');
  assert.doesNotMatch(read('static/tables/6_journey_map.xs'), /kind/, 'no column added to journey_map');
});

test('UT-MAPKIND-01-b: the schema audit knows the new table', () => {
  assert.match(read('webapp/protype-2/src/ops/schemaAudit.ts'), /journey_map_kind: \{naturalKeys: \[\['journey_map_id'\]\]\}/);
});

test('UT-MAPKIND-01-c: a hard delete removes the kind row, by its own id', () => {
  const src = read(CASCADE);
  assert.match(src, /db\.query journey_map_kind \{/);
  assert.match(src, /db\.del journey_map_kind \{\s*field_name = "id"/);
});

test('UT-MAPKIND-02: kind_of only reads, seeds every id with action, answers every id', () => {
  const src = read(KIND_OF);
  assert.match(src, /function "map\/kind_of"/);
  assert.doesNotMatch(src, /db\.(add|patch|del|edit)\b/, 'read-only');
  assert.match(src, /\|set:\$k:"action"/, 'every requested id starts as action (no row = action)');
  const seed = src.indexOf('|set:$k:"action"');
  const query = src.indexOf('db.query journey_map_kind');
  assert.ok(seed > -1 && query > -1 && seed < query, 'seeded before the rows are read');
  assert.match(src, /response = \{kinds: \$kinds\}/);
  assert.doesNotMatch(src, /\|contains:/, '|contains is false for every array (CLAUDE.md)');
  assert.doesNotMatch(src, /\$[\w.]+\[/, 'no positional indexing (CLAUDE.md)');
});

test('UT-MAPKIND-03-a: set_kind refuses a published map before writing, and logs both outcomes', () => {
  const src = read(SET_KIND);
  assert.match(src, /function "map\/set_kind"/);
  assert.match(src, /db\.query journey_map_version \{/, 'published = has a version');
  for (const code of ['E-MAPKIND-001', 'E-MAPKIND-002', 'E-VAL-001']) assert.ok(src.includes(code), code);
  const refuse = src.indexOf('precondition ($reject_code == "")');
  const firstWrite = src.search(/db\.(add|patch|edit) journey_map_kind/);
  assert.ok(refuse > -1 && firstWrite > refuse, 'every refusal is raised before the first write');
  assert.match(src, /outcome\s*: "rejected"/);
  assert.match(src, /outcome\s*: "success"/);
  assert.match(src, /feature\s*: "MAPKIND-1"/);
});

test('UT-MAPKIND-03-b: only action or knowledge, owner-scoped, deleted maps are not found', () => {
  const src = read(SET_KIND);
  assert.match(src, /\$input\.kind != "action" && \$input\.kind != "knowledge"/);
  assert.match(src, /\$db\.journey_map\.account_id == \$input\.actor\.account_id/, 'only this account\'s maps');
  assert.match(src, /function\.run "journey\/deleted_map_ids"/);
});

test('UT-MAPKIND-03-c: the endpoint is a thin door to set_kind, signed-in only', () => {
  const src = read(ENDPOINT);
  assert.match(src, /query "journey_map\/\{journey_map_id\}\/kind" verb=PATCH/);
  assert.match(src, /auth = "user"/);
  assert.match(src, /function\.run "map\/set_kind"/);
  assert.match(src, /is_ai\s*: false/, 'a person, never the AI, through this door');
  assert.doesNotMatch(src, /db\.(add|patch|edit|del) journey_map_kind/, 'the rule lives in set_kind only');
});

// ── Story 04 ────────────────────────────────────────────────────────────────

test('UT-MAPKIND-06-a: the plan check asks kind_of and answers knowledge_map', () => {
  const src = read(PLAN_CHECK);
  assert.match(src, /function\.run "map\/kind_of"/);
  assert.match(src, /"knowledge_map"/);
  const notFound = src.indexOf('"not_found"');
  const knowledge = src.indexOf('"knowledge_map"');
  const notPublished = src.indexOf('"not_published"');
  assert.ok(notFound < knowledge && knowledge < notPublished, 'not_found, then knowledge_map, then not_published');
  assert.match(src, /\$c\.kind == "knowledge"/, 'branches on the loop item (CLAUDE.md)');
});

test('UT-MAPKIND-06-b: every way into a plan turns knowledge_map into E-PLAN-017, before E-PLAN-015', () => {
  for (const file of PLAN_CALLERS) {
    const src = read(file);
    assert.match(src, /\$maps_check\.reason == "knowledge_map"/, file);
    const e17 = src.indexOf('value = "E-PLAN-017"');
    const e15 = src.indexOf('value = "E-PLAN-015"');
    assert.ok(e17 > -1 && e17 < e15, `${file}: E-PLAN-017 is decided before the generic E-PLAN-015`);
  }
});

test('UT-MAPKIND-08: the new codes are in both catalogs', () => {
  const json = JSON.parse(read('webapp/protype-2/src/ops/errorCatalog.json'));
  const xs = read('functions/ops/error_catalog.xs');
  for (const code of ['E-MAPKIND-001', 'E-MAPKIND-002', 'E-PLAN-017']) {
    assert.equal(json[code]?.code, code, `${code} in errorCatalog.json`);
    assert.ok(xs.includes(`|set:"${code}"`), `${code} in ops/error_catalog`);
  }
});

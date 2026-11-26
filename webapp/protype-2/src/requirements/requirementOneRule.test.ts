import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

// AIREQ-1 story 01: one rule, one function. The screen's endpoint and the AI tool call the SAME
// function for adding a requirement, listing requirements and applying a need to a row, so they can
// never disagree. These read the XanoScript source; live proof is in the epic's Test Results.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const files = (dir: string) => readdirSync(repo(dir)).filter((f) => f.endsWith('.xs'));

const ADD = 'apis/catalog/req_requirement_POST.xs';
const LIST = 'apis/catalog/req_requirement_GET.xs';
const ROW = 'apis/journey_map/req_journey_map_journey_map_id_row_requirement_POST.xs';

test('UT-AIREQ-1-01-a: the three shared functions exist and take the account in', () => {
  for (const name of ['add_requirement', 'list_requirements', 'apply_row_need']) {
    const src = read(`functions/req/${name}.xs`);
    assert.match(src, new RegExp(`function "req/${name}"`));
    assert.match(src, /int account_id filters=min:1/, `${name} must take the account as an input`);
    assert.doesNotMatch(src, /\$auth\b/, `${name} must not read the signed-in user: callers differ`);
  }
});

test('UT-AIREQ-1-01-b: each endpoint calls its function and holds no copy of the rule', () => {
  assert.match(read(ADD), /function\.run "req\/add_requirement"/);
  assert.match(read(LIST), /function\.run "req\/list_requirements"/);
  assert.match(read(ROW), /function\.run "req\/apply_row_need"/);
  assert.doesNotMatch(read(ADD), /db\.add requirement/, 'adding a requirement lives in req/add_requirement only');
  assert.doesNotMatch(read(ADD), /req\/validate_name|req\/similar/);
  assert.doesNotMatch(read(LIST), /db\.query (requirement|journey_cell_requirement|agent_profile_requirement)/);
  assert.doesNotMatch(read(ROW), /req\/set_need|db\.transaction/, 'the row loop lives in req/apply_row_need only');
});

test('UT-AIREQ-1-01-c: the endpoints still prove who the caller is', () => {
  assert.match(read(ADD), /usr\/assert_team_admin/, 'adding stays admin-only');
  assert.match(read(ROW), /journey\/assert_map_owner/, 'the map must still belong to the caller');
  assert.match(read(LIST), /catalog\/resolve_actor/, 'the list is still scoped to the caller account');
});

test('UT-AIREQ-1-01-d: add_requirement keeps its refusals and never throws on a bad name', () => {
  const src = read('functions/req/add_requirement.xs');
  for (const code of ['E-REQ-005', 'E-REQ-009']) assert.ok(src.includes(code), `${code} stays in the rule`);
  assert.match(src, /req\/validate_name/);
  assert.match(src, /req\/similar/);
  assert.match(src, /confirm_similar != true/, 'a near match creates nothing until asked again');
  assert.doesNotMatch(src, /precondition/, 'a refusal is returned in reject_code for the caller to raise');
  assert.match(src, /reject_code: \$reject_code, reject_msg: \$reject_msg/);
});

test('UT-AIREQ-1-01-e: apply_row_need keeps its guards and re-counts from the database', () => {
  const src = read('functions/req/apply_row_need.xs');
  assert.match(src, /req\/assert_requirement/);
  assert.match(src, /does_planned_work/);
  assert.match(src, /E-REQ-031/);
  assert.match(src, /req\/set_need/, 'one rule for a single step');
  assert.match(src, /db\.transaction/);
  assert.match(src, /return = \{type: "count"\}/, 'the answer counts what is now in the database');
});

test('UT-AIREQ-1-01-f: every input is passed to function.run explicitly', () => {
  assert.match(read(ADD), /name: \$input\.name, description: \$input\.description, confirm_similar: \$input\.confirm_similar, correlation_id: \$input\.correlation_id/);
  assert.match(read(ROW), /journey_map_id: \$input\.journey_map_id, journey_lens_id: \$input\.journey_lens_id, requirement_id: \$input\.requirement_id, strength: \$input\.strength, correlation_id: \$input\.correlation_id/);
});

test('UT-AIREQ-1-01-g: no other endpoint or tool writes a requirement row', () => {
  const dirs = ['apis/catalog', 'apis/journey_map', 'apis/planner', 'ai/tool'];
  for (const d of dirs) {
    for (const f of files(d)) {
      if (!/db\.add requirement\b/.test(read(`${d}/${f}`))) continue;
      assert.fail(`${d}/${f} writes the requirement table directly; call req/add_requirement`);
    }
  }
});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {KIND_CHOICES, KIND_LOCKED_MESSAGE, knowledgeStagesFromMap, normalizeKind, publishNote} from './kindModel';
import {computeKnowledgeReadiness} from '../readiness';

// MAPKIND-1 story 05: the app side of the kind. A pure model (choices, locking, the stage inputs for a
// knowledge map's checklist) plus source checks that the screens and the server doors are wired to it.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');

test('UT-MAPKIND-09-a: anything but knowledge is action (no value = action)', () => {
  assert.equal(normalizeKind('knowledge'), 'knowledge');
  for (const v of ['action', '', null, undefined, 'recipe', 7]) assert.equal(normalizeKind(v), 'action');
});

test('UT-MAPKIND-09-b: two choices, each with one plain line', () => {
  assert.deepEqual(KIND_CHOICES.map((c) => c.value), ['action', 'knowledge']);
  assert.match(KIND_CHOICES[0].help, /can go in a plan/i);
  assert.match(KIND_CHOICES[1].help, /sign-off/i);
  assert.match(KIND_LOCKED_MESSAGE, /Clone this map to change its kind/);
});

test('UT-MAPKIND-09-c: the publish note says sign-off for a knowledge map only', () => {
  assert.equal(publishNote('action'), null);
  assert.match(publishNote('knowledge') ?? '', /signs this off/i);
});

test('UT-MAPKIND-09-d: a knowledge stage input holds the goal and every cell text on that stage, in any row', () => {
  const stages = [
    {id: 'a', key: 's1', label: 'When to call', stageGoal: ''},
    {id: 'b', key: undefined, label: 'What to check', stageGoal: 'The plan is not archived'},
  ];
  const cells = [
    {stageId: 'a', lensId: 'x', content: 'Call before you create a plan.'},
    {stageId: 'a', lensId: 'y', content: ''},
    {stageId: 'b', lensId: 'x', content: null},
  ];
  const inputs = knowledgeStagesFromMap(stages, cells);
  assert.deepEqual(inputs.map((i) => i.key), ['s1', 'b'], 'key falls back to the id');
  assert.ok(inputs[0].texts.includes('Call before you create a plan.'));
  assert.ok(inputs[1].texts.includes('The plan is not archived'));
  const r = computeKnowledgeReadiness({workTypeName: 'How to'}, inputs);
  assert.equal(r.ready, true, 'both stages have text: ready, with no owners or durations');
});

test('UT-MAPKIND-09-e: a stage with nothing written is not ready', () => {
  const inputs = knowledgeStagesFromMap([{id: 'a', key: 's1', label: 'Empty', stageGoal: ''}], [{stageId: 'a', lensId: 'x', content: '  '}]);
  const r = computeKnowledgeReadiness({workTypeName: 'How to'}, inputs);
  assert.equal(r.ready, false);
  assert.deepEqual(r.perStage[0].reasons, ['STAGE_HAS_NO_TEXT']);
});

test('UT-MAPKIND-09-f: the app reads and sets the kind through the two doors', () => {
  const x = read('webapp/protype-2/src/xano.ts');
  assert.match(x, /export const getMapKind = .*`\/journey_map\/\$\{journeyMapId\}\/kind`/s);
  assert.match(x, /export const setMapKind = /);
  assert.match(x, /method: 'PATCH'/);
});

test('UT-MAPKIND-09-g: the map screen shows the choice, locks it after publish, and uses the knowledge checklist', () => {
  const app = read('webapp/protype-2/src/App.tsx');
  assert.match(app, /KIND_CHOICES\.map/, 'the choice is drawn from the model');
  assert.match(app, /KIND_LOCKED_MESSAGE/, 'locked once published');
  assert.match(app, /computeKnowledgeReadiness\(/, 'a knowledge map gets the knowledge checklist');
  assert.match(app, /knowledgeStagesFromMap\(stages, cells\)/);
  assert.match(app, /STAGE_HAS_NO_TEXT:/, 'the new reason has plain words');
  assert.match(app, /publishNote\(/);
});

test('UT-MAPKIND-09-h: the server door for reading a kind is account-scoped and read-only', () => {
  const src = read('apis/journey_map/mapkind_journey_map_journey_map_id_kind_GET.xs');
  assert.match(src, /query "journey_map\/\{journey_map_id\}\/kind" verb=GET/);
  assert.match(src, /function\.run "planner\/resolve_actor"/);
  assert.match(src, /\$db\.journey_map\.account_id == \$actor\.account_id/);
  assert.match(src, /function\.run "map\/kind_of"/, 'one rule');
  assert.doesNotMatch(src, /db\.(add|patch|edit|del)\b/);
});

test('UT-MAPKIND-09-i: the planner pickers never offer a knowledge map (one function feeds both)', () => {
  const src = read('functions/journey/attachable_maps.xs');
  assert.match(src, /function\.run "map\/kind_of"/, 'the kind comes from the one rule');
  assert.match(src, /\$is_knowledge == null/, 'knowledge maps are left out of the list');
  assert.match(src, /if \(\$kr\.is_knowledge == true\)/, 'branches on the loop item (CLAUDE.md)');
});

// COMM-1 story 01 — the "system row" idea. Written before the code (CLAUDE.md build protocol).
//
// A system row belongs to the map, does no work and is never a person. Today the only one is the
// Items row; story 01 adds the Communication row. ONE function answers "is this a system row?"
// (backend: functions/journey/system_row_kind.xs, this file's twin: systemRow.ts).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {doesPlannedWork} from '../stageOwnerModel';
import {tasksFromVersion} from '../jobModel';
import {
  COMMUNICATION_ROW_KEY,
  COMMUNICATION_ROW_LABEL,
  COMMUNICATION_TEMPLATE_KEY,
  ITEMS_TEMPLATE_KEY,
  SYSTEM_ROW_TEMPLATES,
  canOwnStage,
  hasCommunicationRow,
  isSystemRow,
  systemRowKind,
} from './systemRow';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_FILE = path.resolve(HERE, '../../../../functions/journey/system_row_kind.xs');

// T-COMM-01-7 — one answer for every row kind
test('UT-COMM-01-01: every row kind gets one answer', () => {
  assert.equal(systemRowKind('items-v1'), 'items');
  assert.equal(systemRowKind('communication-v1'), 'communication');
  assert.equal(systemRowKind('internal-v1'), '');
  assert.equal(systemRowKind('metrics-v1'), '');
  assert.equal(systemRowKind(''), '');
  assert.equal(systemRowKind(null), '');
  assert.equal(systemRowKind(undefined), '');
});

test('UT-COMM-01-02: isSystemRow is true for both system rows and nothing else', () => {
  assert.equal(isSystemRow('items-v1'), true);
  assert.equal(isSystemRow('communication-v1'), true);
  assert.equal(isSystemRow('internal-v1'), false);
  assert.equal(isSystemRow(''), false);
  assert.equal(isSystemRow(null), false);
});

test('UT-COMM-01-03: the Items row gets the same answer it gets today', () => {
  assert.equal(ITEMS_TEMPLATE_KEY, 'items-v1');
  assert.equal(systemRowKind(ITEMS_TEMPLATE_KEY), 'items');
});

test('UT-COMM-01-04: the Communication row has a fixed key, label and template', () => {
  assert.equal(COMMUNICATION_TEMPLATE_KEY, 'communication-v1');
  assert.equal(COMMUNICATION_ROW_KEY, 'communication');
  assert.equal(COMMUNICATION_ROW_LABEL, 'Communication');
});

test('UT-COMM-01-05: a system row can never own a stage', () => {
  assert.equal(canOwnStage({template_key: 'communication-v1'}), false);
  assert.equal(canOwnStage({template_key: 'items-v1'}), false);
  assert.equal(canOwnStage({template_key: 'internal-v1'}), true);
  assert.equal(canOwnStage({template_key: ''}), true);
  assert.equal(canOwnStage({}), true);
});

test('UT-COMM-01-06: only one Communication row per map', () => {
  assert.equal(hasCommunicationRow([]), false);
  assert.equal(hasCommunicationRow([{templateKey: 'internal-v1'}, {templateKey: 'items-v1'}]), false);
  assert.equal(hasCommunicationRow([{templateKey: 'internal-v1'}, {templateKey: 'communication-v1'}]), true);
});

// T-COMM-01-3 / -4 — it never does work
test('UT-COMM-01-07: the Communication row never does planned work, with or without an override', () => {
  assert.equal(doesPlannedWork('' as never, null), false);
  assert.equal(doesPlannedWork('' as never, undefined), false);
  assert.equal(doesPlannedWork('' as never, false), false);
});

test('UT-COMM-01-08: the Communication row produces no task, even if a cell leaked in', () => {
  const snapshot = {
    schema_version: 1,
    title: 'COMM-1 guard fixture',
    stages: [{key: 's1', label: 'Receive', owner_lens_key: 'lens-2'}],
    lenses: [
      {key: 'lens-2', label: 'Warehouse Operations', actor_type: 'internal', does_planned_work: true},
      {key: 'communication', label: 'Communication', actor_type: '', does_planned_work: false},
    ],
    cells: [
      {stage_key: 's1', lens_key: 'lens-2', task: 'Count the load', done_when: 'Counted', duration_minutes: 60},
      {stage_key: 's1', lens_key: 'communication', task: 'tell someone', done_when: null, duration_minutes: 30},
    ],
    links: [],
  };
  const result = tasksFromVersion(snapshot as never);
  assert.equal(result.tasks.filter((t) => t.lens_key === 'communication').length, 0);
  assert.equal(result.tasks.length, 1);
  assert.deepEqual(result.skipped, []);
});

// T-COMM-01-6 — Items-only maps are unchanged
test('UT-COMM-01-09: an Items-only map is read exactly as before', () => {
  const snapshot = {
    schema_version: 2,
    title: 'Items only',
    stages: [{key: 's1', label: 'Receive', owner_lens_key: 'lens-2'}],
    lenses: [
      {key: 'lens-2', label: 'Warehouse Operations', actor_type: 'internal', does_planned_work: true},
      {key: 'items', label: 'Items', actor_type: '', does_planned_work: false},
    ],
    cells: [{stage_key: 's1', lens_key: 'lens-2', task: 'Count the load', done_when: 'Counted', duration_minutes: 60}],
    links: [],
  };
  const result = tasksFromVersion(snapshot as never);
  assert.equal(result.tasks.length, 1);
  assert.equal(result.tasks[0].lens_key, 'lens-2');
});

// T-COMM-01-7 — backend and twin agree (reads the real file)
test('UT-COMM-01-10: the backend function and this twin list the same rows', () => {
  const source = fs.readFileSync(SERVER_FILE, 'utf8');
  for (const [templateKey, kind] of Object.entries(SYSTEM_ROW_TEMPLATES)) {
    assert.ok(source.includes(`"${templateKey}"`), `system_row_kind.xs must name ${templateKey}`);
    assert.ok(source.includes(`"${kind}"`), `system_row_kind.xs must return ${kind}`);
  }
  assert.equal(Object.keys(SYSTEM_ROW_TEMPLATES).length, 2, 'a third system row needs the backend function and tests updated too');
});

test('UT-COMM-01-11: the backend guards ask the one function, not their own copy of the key', () => {
  const root = path.resolve(HERE, '../../../..');
  const mustAsk = [
    'ai/tool/get_gaps.xs',
    'ai/tool/update_stage_contract.xs',
    'apis/journey_map/211_journey_stage_update_journey_stage_id_PATCH.xs',
    'functions/set_lens_planned_work.xs',
  ];
  for (const file of mustAsk) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(source.includes('journey/system_row_kind'), `${file} must call journey/system_row_kind`);
    assert.ok(!source.includes('"communication-v1"'), `${file} must not hold its own copy of the Communication key`);
  }
});

// T-COMM-01-1 — it shows on the grid as a system row, with none of an actor row's controls
import {formatLensCellMarkup, formatMatrixCellMarkup} from '../journeyMatrixTabulatorHelpers';

test('UT-COMM-01-12: the Communication row header is a system row: no edit, no planned-work toggle, no ordering arrows', () => {
  const html = formatLensCellMarkup({
    label: 'Communication',
    lensId: '77',
    isCommunicationRow: true,
    position: {index: 2, count: 3},
    doesPlannedWork: true,
  });
  assert.ok(html.includes('jm-communication-row'));
  assert.ok(html.includes('Communication'));
  assert.ok(!html.includes('data-edit-lens-id'), 'no actor edit button');
  assert.ok(!html.includes('data-toggle-planned-work-lens-id'), 'no planned-work switch');
  assert.ok(!html.includes('data-remove-items-row-lens-id'), 'not the Items row controls');
});

test('UT-COMM-01-13: the Items row header is unchanged by the Communication branch', () => {
  const html = formatLensCellMarkup({label: 'Items', lensId: '9', isItemsRow: true});
  assert.ok(html.includes('jm-items-row'));
  assert.ok(html.includes('data-choose-items-lens-id'));
  assert.ok(html.includes('data-remove-items-row-lens-id'));
});

test('UT-COMM-01-14: a Communication cell shows how many rules it holds, never actor text', () => {
  const empty = formatMatrixCellMarkup({content: '', templateKey: 'communication-v1', selectedCellId: null, meta: {actorFields: {rules: []}} as never});
  assert.ok(empty.includes('no rules'));
  const two = formatMatrixCellMarkup({content: '', templateKey: 'communication-v1', selectedCellId: null, meta: {actorFields: {rules: [{}, {}]}} as never});
  assert.ok(two.includes('2 rules'));
  const one = formatMatrixCellMarkup({content: '', templateKey: 'communication-v1', selectedCellId: null, meta: {actorFields: {rules: [{}]}} as never});
  assert.ok(one.includes('1 rule'));
});

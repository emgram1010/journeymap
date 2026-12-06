// LINK-1 review findings 4, 5, 6 — every create rule lives in journey/link_create_guard; the app endpoint (71) and
// the link_map AI tool only load and authorise. A unique-index race gets the same friendly duplicate answer.
// update_link reads an explicit `label: null` as "not sent". XanoScript cannot run here, so the shape of the files is checked.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const code = (src: string): string => src.replace(/\/\/.*$/gm, '');

const GUARD = 'functions/journey/link_create_guard.xs';
const ENDPOINT = 'apis/journey_map/71_journey_architecture_journey_architecture_id_link_POST.xs';
const TOOL = 'ai/tool/link_map.xs';
const TOOL_COPY = 'tools/69_link_map.xs';
const UPDATE = 'ai/tool/update_link.xs';
const CODES = ['E-LINK-008', 'E-LINK-009', 'E-LINK-010', 'E-LINK-011'];

test('guard holds the four moved rules, each with its own code, log and message', () => {
  const g = code(read(GUARD));
  assert.ok(g.includes('int journey_architecture_id'));
  assert.ok(g.includes('$input.source_map_id == $input.target_map_id'), 'self-link');
  assert.ok(g.includes('$src_arch == $input.journey_architecture_id'), 'source map in architecture');
  assert.ok(g.includes('$tgt_arch == $input.journey_architecture_id'), 'target map in architecture');
  assert.ok(g.includes('$cell_map == $input.source_map_id'), 'cell on source map');
  assert.ok(g.includes('$db.journey_link.source_cell == $input.source_cell_id'), 'duplicate check');
  for (const c of CODES) {
    assert.ok(g.includes(`error_code: "${c}"`), `${c} is logged`);
    assert.ok(g.includes(`(${c})"`), `${c} ends a friendly message`);
  }
  assert.equal(g.split('step: "link.create_rejected"').length - 1, 6, 'six refusals, each logged');
});

test('guard refuses in a sensible order: self, architecture, cell, Items-managed, label, duplicate', () => {
  const g = code(read(GUARD));
  const order = ['E-LINK-008', 'E-LINK-009', 'E-LINK-010', 'E-LINK-006', 'E-LINK-007', 'E-LINK-011'].map(c => g.lastIndexOf(`(${c})"`));
  assert.ok(order.every(i => i > 0));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('guard keeps every precondition on one line and logs before it raises', () => {
  const g = code(read(GUARD));
  for (const line of g.split('\n').filter(l => l.includes('precondition ('))) assert.ok(line.trimEnd().endsWith('{'), line);
  assert.equal(g.split('precondition (').length - 1, 6);
});

test('endpoint 71 and link_map hold none of the four create rules themselves', () => {
  for (const f of [ENDPOINT, TOOL, TOOL_COPY]) {
    const s = code(read(f));
    assert.ok(!s.includes('$input.source_map_id != $input.target_map_id'), `${f}: self-link rule`);
    assert.ok(!s.includes('.journey_architecture == $input.journey_architecture_id'), `${f}: architecture rule`);
    assert.ok(!s.includes('.journey_map == $input.source_map_id'), `${f}: cell rule`);
    assert.ok(!s.includes('$link_exists') && !s.includes('$existing_link_count'), `${f}: duplicate rule`);
    assert.ok(s.includes('journey_architecture_id: $input.journey_architecture_id, source_cell_id'), `${f}: passes the architecture to the guard`);
  }
  assert.equal(read(TOOL), read(TOOL_COPY), 'tools/69 is the same as ai/tool');
});

test('both callers keep their own loading and access rules', () => {
  const e = code(read(ENDPOINT));
  assert.ok(e.includes('$architecture.owner_user == $auth.id || $same_account == true'));
  assert.ok(e.indexOf('accessdenied') < e.indexOf('function.run "journey/link_create_guard"'));
  const t = code(read(TOOL));
  assert.ok(t.includes('"journey/tool_gate"'));
});

test('both callers wrap the insert in try_catch and answer a lost race with the friendly duplicate code', () => {
  for (const f of [ENDPOINT, TOOL, TOOL_COPY]) {
    const s = code(read(f));
    const tc = s.indexOf('try_catch {');
    assert.ok(tc > 0, `${f}: try_catch`);
    assert.ok(tc < s.indexOf('db.add journey_link') && s.indexOf('db.add journey_link') < s.lastIndexOf('catch {'), `${f}: insert inside try`);
    assert.ok(s.includes('var.update $link {'), `${f}: link captured with var.update`);
    assert.ok(s.includes('error_code: "E-LINK-011"'), `${f}: race is logged`);
    assert.ok(s.includes('step: "link.create_rejected"'));
    assert.ok(s.includes('Edit the existing link instead. (E-LINK-011)'), `${f}: friendly duplicate message`);
  }
  assert.ok(code(read(ENDPOINT)).includes('response = $link'), 'endpoint response shape unchanged');
  assert.ok(code(read(TOOL)).includes('id                  : $link.id'), 'tool response shape unchanged');
});

test('the four new codes are in both catalogs with the guard\'s own message', () => {
  const json = JSON.parse(read('webapp/protype-2/src/ops/errorCatalog.json'));
  const xs = read('functions/ops/error_catalog.xs');
  const g = read(GUARD);
  for (const c of CODES) {
    assert.ok(json[c] && json[c].code === c, `${c} in errorCatalog.json`);
    assert.ok(xs.includes(`|set:"${c}":`), `${c} in error_catalog.xs`);
    assert.ok(xs.includes(json[c].user_message), `${c} message matches in both catalogs`);
    assert.ok(g.includes(`${json[c].user_message} (${c})`), `${c} message matches the guard`);
  }
});

test('update_link reads label null / link_type null as not sent (three-way check)', () => {
  const s = code(read(UPDATE));
  assert.ok(s.includes('$raw_input|get:"label":"__absent__"'));
  assert.ok(s.includes('$raw_input|get:"link_type":"__absent__"'));
  assert.ok(s.includes('$label_raw != "__absent__"') && s.includes('$label_json != "null"'));
  assert.ok(s.includes('$link_type_raw != "__absent__"') && s.includes('$link_type_json != "null"'));
  assert.ok(!s.includes('$raw_input|has:"label"') && !s.includes('$raw_input|has:"link_type"'));
});

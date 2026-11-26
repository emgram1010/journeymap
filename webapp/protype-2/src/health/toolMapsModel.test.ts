import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {toolMapRows, toolMapRowText, toolMapsSummary, type ToolMapsPanelData} from './toolMapsModel';

// TOOLMAP-1 story 02: the Health panel model, then source tests on the gate change itself.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');

const DATA: ToolMapsPanelData = {
  modes: {outside: 'report', inapp: 'report'},
  bound: [
    {tool: 'tag_map', journey_map_id: 10, ok: true, reason: 'ok', version_id: 3},
    {tool: 'fill_cells', journey_map_id: 11, ok: false, reason: 'not_published', version_id: 0},
  ],
  events: [
    {step: 'toolmap.would_refuse', tool: 'fill_cells', reason: 'not_published', at: 2},
    {step: 'toolmap.would_refuse', tool: 'plan_create', reason: 'no_map', at: 3},
    {step: 'toolmap.would_refuse', tool: 'plan_create', reason: 'no_map', at: 4},
    {step: 'toolmap.check_failed', tool: 'plan_create', reason: 'check_failed', at: 5},
    {step: 'toolmap.refused', tool: '', reason: 'no_map', at: 6},
  ],
  since_days: 7,
};

test('UT-TOOLMAP-02-a: bound tools and event-only tools merge into one row each, problems first', () => {
  const rows = toolMapRows(DATA);
  assert.deepEqual(rows.map((r) => r.tool), ['plan_create', 'fill_cells', 'tag_map']);
  const pc = rows[0];
  assert.equal(pc.approved, false);
  assert.equal(pc.reason, 'no_map', 'a tool never bound is shown through its events');
  assert.equal(pc.wouldRefuse, 2);
  assert.equal(pc.checkFailed, 1);
  assert.equal(rows[2].approved, true);
});

test('UT-TOOLMAP-02-b: plain words for the owner', () => {
  assert.equal(toolMapsSummary(DATA), '1 of 3 tools have an approved map. Last 7 days: 3 would have been refused, 0 refused (in-app: report, outside: report).');
  assert.equal(toolMapRowText(toolMapRows(DATA)[0]), 'plan_create: no map · 2 would refuse, 1 check failed');
  assert.equal(toolMapRowText(toolMapRows(DATA)[1]), 'fill_cells: map not published (map 11) · 1 would refuse');
  assert.match(toolMapsSummary({...DATA, bound: [], events: []}), /No tool is bound to a map yet/);
});

const GATE = read('functions/journey/tool_gate.xs');

test('UT-TOOLMAP-02-c: the gate checks writes only, and only through the one rule', () => {
  assert.match(GATE, /value = \(\$ok == true && \$kind == "write" && \$tm_mode != "off"\)/);
  assert.match(GATE, /function\.run "aim\/tool_map_check"/);
  assert.doesNotMatch(GATE, /db\.query ai_tool_map/, 'the gate never reads the binding itself');
});

test('UT-TOOLMAP-02-d: report mode never refuses; only enforce touches $ok', () => {
  const block = GATE.slice(GATE.indexOf('TOOLMAP-1 story 02'), GATE.indexOf('var $recent_logs'));
  const okWrites = block.split('var.update $ok {').length - 1;
  assert.equal(okWrites, 1, 'exactly one place sets $ok');
  const enforceAt = block.indexOf('if ($tm_mode == "enforce")');
  assert.ok(enforceAt > 0 && block.indexOf('var.update $ok {') > enforceAt, '...and it is inside the enforce branch');
  assert.match(GATE, /precondition \(\$tm_refused == false\)/);
});

test('UT-TOOLMAP-02-e: fail closed in enforce, events for every outcome', () => {
  assert.match(GATE, /value = "check_failed"/);
  for (const s of ['toolmap.refused', 'toolmap.would_refuse', 'toolmap.check_failed']) assert.ok(GATE.includes(`"${s}"`), s);
  assert.match(GATE, /E-TOOLMAP-001/);
  assert.match(GATE, /E-TOOLMAP-002/);
});

test('UT-TOOLMAP-02-f: the switches start on report for both surfaces', () => {
  const modes = read('functions/usr/tool_gate_mode.xs');
  assert.match(modes, /outside_toolmap: "report"/);
  assert.match(modes, /inapp_toolmap: "report"/);
  for (const k of ['outside_read', 'outside_write', 'inapp_read', 'inapp_write']) assert.match(modes, new RegExp(`${k}: "enforce"`), `${k} unchanged`);
});

test('UT-TOOLMAP-02-g: the Health panel is admin-only and reads through the one rule', () => {
  assert.match(read('apis/ops/toolmap_ops_tool_maps_GET.xs'), /ops\/require_platform_admin/);
  const panel = read('functions/ops/tool_maps_panel.xs');
  assert.match(panel, /function\.run "aim\/tool_map_check"/);
  assert.doesNotMatch(panel, /db\.(add|patch|del)\b/);
});

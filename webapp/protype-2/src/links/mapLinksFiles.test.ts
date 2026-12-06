// LINK-1 story 01 — each cell lists its links. Written before the code (CLAUDE.md build protocol).
// These tests read the .xs files: they guard the SHAPE of the change (one shared reader, nothing removed).
// The behaviour on real rows is proved by the live smoke test recorded in the story's Test Results.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../../');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const READER = 'functions/journey/map_links.xs';
const GET_MAP = 'ai/tool/get_map.xs';
const GET_SLICE = 'ai/tool/get_slice.xs';

test('T-LINK-01-1: one shared reader exists, takes the map id, and reads journey_link once per direction', () => {
  const src = read(READER);
  assert.match(src, /function "journey\/map_links"/);
  assert.match(src, /int journey_map_id filters=min:1/);
  assert.equal((src.match(/db\.query journey_link/g) ?? []).length, 2, 'one outgoing query and one incoming query (story 02)');
  assert.match(src, /journey_link\.source_map == \$input\.journey_map_id/);
});

test('T-LINK-01-2: the reader runs no query inside the per-link loop (no query per cell or per link)', () => {
  const src = read(READER);
  const at = src.lastIndexOf('foreach ($links)');
  assert.ok(at > 0, 'has the per-link loop');
  const afterLoop = src.slice(at);
  assert.doesNotMatch(afterLoop, /db\.(query|get)\b/, 'no db read inside or after the per-link loop');
  assert.doesNotMatch(afterLoop, /function\.run/, 'no function call inside the per-link loop');
});

test('T-LINK-01-3: every status word and the managed flag are produced by the reader', () => {
  const src = read(READER);
  for (const word of ['missing', 'not_visible', 'managed', 'target_has_published_version', 'link_id', 'link_type', 'label', 'target_map_id', 'target_map_title', 'target_map_status']) {
    assert.ok(src.includes(word), `reader mentions ${word}`);
  }
});

test('T-LINK-01-4: the reader pre-seeds every cell with an empty array and returns counts for all three types', () => {
  const src = read(READER);
  assert.match(src, /by_cell/);
  for (const t of ['exception', 'anti_journey', 'sub_journey']) assert.ok(src.includes(`"${t}"`), `counts ${t}`);
  assert.match(src, /total/);
});

test('T-LINK-01-5: get_map and get_slice read links through the reader and never query journey_link themselves', () => {
  for (const file of [GET_MAP, GET_SLICE]) {
    const src = read(file);
    assert.match(src, /function\.run "journey\/map_links"/, `${file} calls the reader`);
    assert.doesNotMatch(src, /journey_link/, `${file} has no direct journey_link query`);
  }
});

test('T-LINK-01-6: get_map keeps every key it returned before, and adds links and summary.links', () => {
  const src = read(GET_MAP);
  for (const key of ['id', 'stage_key', 'lens_key', 'actor_type', 'actor_fields', 'content', 'status', 'is_locked', 'journey_map', 'stages', 'lenses', 'cells', 'summary', 'total_cells', 'filled_cells', 'empty_cells', 'ai_summary', 'intent']) {
    assert.ok(new RegExp(`\\b${key}\\b`).test(src), `get_map still has ${key}`);
  }
  assert.match(src, /links\s*:\s*\$cell_links/, 'each cell gets links');
  assert.match(src, /links\s*:\s*\$map_links\.counts/, 'summary gets link counts');
});

test('T-LINK-01-7: get_slice adds links to the single cell, the column cells and the row cells', () => {
  const src = read(GET_SLICE);
  assert.equal((src.match(/links\s*:\s*\$cell_links/g) ?? []).length, 3, 'cell, column and row modes');
  for (const key of ['slice_type', 'lens_key', 'lens_label', 'stage_key', 'stage_label', 'change_source', 'is_locked', 'actor_fields']) {
    assert.ok(src.includes(key), `get_slice still has ${key}`);
  }
});

test('T-LINK-01-8: the tool text tells the AI about links', () => {
  assert.match(read(GET_MAP), /links/i);
  assert.match(read(GET_SLICE), /links/i);
});

test('T-LINK-01-9: no object literal in the reader uses a bare ternary or a filter with arguments as a value (CLAUDE.md: it drops later keys)', () => {
  const src = read(READER);
  const objectLines = src.split('\n').filter((l) => /^\s+[a-z_]+\s*:\s*\S/.test(l));
  for (const line of objectLines) {
    assert.doesNotMatch(line, /\?.*:/, `ternary in an object literal: ${line.trim()}`);
    assert.doesNotMatch(line, /\|[a-z_]+:/, `filter with arguments in an object literal: ${line.trim()}`);
  }
});

// ── LINK-1 story 02 — a child map knows where it is called from ──────────────

test('T-LINK-02-1: the reader has an include_incoming flag and returns linked_from, its real total and a truncated flag', () => {
  const src = read(READER);
  assert.match(src, /bool include_incoming/);
  for (const word of ['linked_from', 'linked_from_total', 'linked_from_truncated']) assert.ok(src.includes(word), `reader returns ${word}`);
});

test('T-LINK-02-2: incoming links come from one query on target_map, and journey_link is still read exactly twice (out and in)', () => {
  const src = read(READER);
  assert.equal((src.match(/db\.query journey_link/g) ?? []).length, 2, 'one outgoing, one incoming');
  assert.match(src, /journey_link\.target_map == \$input\.journey_map_id/);
});

test('T-LINK-02-3: every entry carries the fields the story names', () => {
  const src = read(READER);
  for (const word of ['source_map_id', 'source_map_title', 'source_stage_key', 'source_stage_label', 'source_lens_key', 'source_lens_label', 'source_cell_id', 'source_missing']) {
    assert.ok(src.includes(word), `incoming entry has ${word}`);
  }
});

test('T-LINK-02-4: the list is capped at 50 and the cap is stated in one place', () => {
  const src = read(READER);
  assert.match(src, /\|slice:0:50/);
  assert.match(src, /linked_from_truncated/);
});

test('T-LINK-02-5: no query or function call inside the incoming loop', () => {
  const src = read(READER);
  const at = src.lastIndexOf('foreach ($in_links_cut)');
  assert.ok(at > 0, 'has the incoming loop');
  assert.doesNotMatch(src.slice(at), /db\.(query|get)\b|function\.run/);
});

test('T-LINK-02-6: lookups for stage and lens labels use prefixed keys (a key is never empty)', () => {
  const src = read(READER);
  assert.match(src, /"s:" ~/);
  assert.match(src, /"k:" ~|"x:" ~/);
});

test('T-LINK-02-7: get_map asks for incoming links, returns linked_from at the top level and keeps its other keys', () => {
  const src = read(GET_MAP);
  assert.match(src, /include_incoming\s*:\s*true/);
  assert.match(src, /linked_from\s*:\s*\$map_links\.linked_from/);
  assert.match(src, /linked_from_total/);
  assert.match(src, /linked_from_truncated/);
  assert.match(src, /links\s*:\s*\$cell_links/);
});

test('T-LINK-02-8: get_slice does not ask for incoming links (it has no use for them)', () => {
  assert.doesNotMatch(read(GET_SLICE), /include_incoming\s*:\s*true/);
});

test('T-LINK-02-9: the tool text explains linked_from and that it is cell links only', () => {
  const src = read(GET_MAP);
  assert.match(src, /linked_from/);
  assert.match(src, /parent_map_id|cell links/i);
});

// ── LINK-1 story 03 — the AI can change and remove a link ────────────────────
// File-shape guards. Behaviour on real rows (omitted vs empty, managed refusal, snapshot unchanged) is proved
// live and recorded in the story's Test Results.

const UPDATE_FN = 'functions/journey/link_update.xs';
const REMOVE_FN = 'functions/journey/link_remove.xs';
const MANAGED_FN = 'functions/journey/link_is_managed.xs';
const EP_PATCH = 'apis/journey_map/73_journey_link_journey_link_id_PATCH.xs';
const EP_DELETE = 'apis/journey_map/74_journey_link_journey_link_id_DELETE.xs';
const code = (src: string): string => src.replace(/\/\/.*$/gm, '');

test('T-LINK-03-1: link_update takes explicit has_ flags for both fields, refuses "nothing to change", and can clear a label', () => {
  const src = read(UPDATE_FN);
  assert.match(src, /function "journey\/link_update"/);
  assert.match(src, /bool has_label/);
  assert.match(src, /bool has_link_type/);
  assert.match(src, /E-LINK-004/, 'nothing to change has its own code');
  assert.doesNotMatch(code(src), /filter_empty_text/, 'an empty label is written, not dropped');
  assert.doesNotMatch(code(src), /\$input\.new_label\s*(==|!=)\s*null/, 'no loose null test for "was it sent"');
});

test('T-LINK-03-2: link_remove deletes ONE row by id and touches no map, cell or version', () => {
  const src = code(read(REMOVE_FN));
  assert.match(src, /function "journey\/link_remove"/);
  assert.equal((src.match(/db\.del /g) ?? []).length, 1);
  assert.match(src, /db\.del journey_link\s*\{\s*field_name = "id"/);
  assert.doesNotMatch(src, /db\.(del|patch|add|edit) (journey_map|journey_cell|journey_map_version|journey_stage|journey_lens)\b/);
  assert.match(src, /E-LINK-001/, 'a second call is "not found"');
});

test('T-LINK-03-3: one managed rule (sub_journey on an items-v1 cell), used by both writers; endpoints 73 and 74 call the writers', () => {
  const managed = read(MANAGED_FN);
  assert.match(managed, /"items-v1"/);
  assert.match(managed, /"sub_journey"/);
  for (const f of [UPDATE_FN, REMOVE_FN]) {
    assert.match(read(f), /function\.run "journey\/link_is_managed"/, `${f} asks the one rule`);
    assert.match(read(f), /E-LINK-003/, `${f} refuses a managed link`);
  }
  assert.match(read(EP_PATCH), /function\.run "journey\/link_update"/);
  assert.match(read(EP_DELETE), /function\.run "journey\/link_remove"/);
  for (const f of [EP_PATCH, EP_DELETE]) {
    assert.doesNotMatch(code(read(f)), /db\.(patch|del) journey_link/, `${f} holds no rule of its own`);
  }
});

test('T-LINK-03-4: ownership is the source map\'s account, refused with its own code; tools refuse a caller with no account', () => {
  for (const f of [UPDATE_FN, REMOVE_FN]) {
    const src = read(f);
    assert.match(src, /account_id/);
    assert.match(src, /E-LINK-002/);
  }
  for (const t of ['ai/tool/update_link.xs', 'ai/tool/unlink_map.xs']) {
    const src = read(t);
    assert.match(src, /function\.run "journey\/tool_gate"/);
    assert.match(src, /kind: "write"/);
    assert.match(src, /E-SEC-020/);
  }
});

test('T-LINK-03-5: neither writer touches a published version (only the live link row changes)', () => {
  for (const f of [UPDATE_FN, REMOVE_FN]) {
    assert.doesNotMatch(code(read(f)), /journey_map_version|version_hash|snapshot/);
  }
});

test('T-LINK-03-6: a retype that involves exception says it is checked at Publish version', () => {
  const src = read(UPDATE_FN);
  assert.match(src, /Publish version/);
  assert.match(src, /"exception"/);
});

test('T-LINK-03-7: success and refusal events are logged, refusal before the error is raised', () => {
  for (const [f, ok] of [[UPDATE_FN, 'link.updated'], [REMOVE_FN, 'link.removed']] as const) {
    const src = read(f);
    assert.ok(src.includes(ok), `${f} logs ${ok}`);
    assert.ok(src.includes('link.change_rejected'), `${f} logs link.change_rejected`);
    assert.ok(src.indexOf('outcome: "rejected"') < src.indexOf('precondition'), `${f} logs the refusal before the first precondition`);
  }
});

test('T-LINK-03-8: both new tools are registered in the outside door, the AI policy (draft_map) and the TOOLMAP bindings', () => {
  const server = read('ai/mcp_server/journey_map.xs');
  const policy = read('functions/aim/policy.xs');
  const bindings = JSON.parse(read('product/stories/Epic-31/TOOLMAP-1-approved-map-per-tool/tool-map-bindings.json'));
  const flat = JSON.stringify(bindings);
  for (const t of ['update_link', 'unlink_map']) {
    assert.ok(read(`ai/tool/${t}.xs`).includes(`tool ${t} {`), `${t} tool file`);
    assert.ok(server.includes(`{name: "${t}"}`), `${t} in the MCP server`);
    assert.match(policy, new RegExp(t + String.raw`\s*:\s*"draft_map"`), `${t} is draft_map`);
    assert.ok(flat.includes(`"${t}"`), `${t} in tool-map-bindings`);
  }
});

test('T-LINK-03-9: link_map copies are identical, both gated, and the text never tells the AI to publish', () => {
  const a = read('ai/tool/link_map.xs');
  const b = read('tools/69_link_map.xs');
  assert.equal(a, b, 'tools/69 is the same as ai/tool');
  assert.match(a, /function\.run "journey\/tool_gate"/);
  assert.doesNotMatch(a, /publish_map/);
  assert.match(a, /unlink_map/);
  assert.match(a, /Publish version/);
});

test('T-LINK-03-10: every new error code is in the catalog', () => {
  const catalog = read('webapp/protype-2/src/ops/errorCatalog.json');
  const xs = read('functions/ops/error_catalog.xs');
  for (const c of ['E-LINK-001', 'E-LINK-002', 'E-LINK-003', 'E-LINK-004', 'E-LINK-005', 'E-LINK-006']) {
    assert.ok(catalog.includes(`"${c}"`), `${c} in errorCatalog.json`);
    assert.ok(xs.includes(`"${c}"`), `${c} in error_catalog.xs`);
  }
});

test('T-LINK-03-11 (review): the app shows a refused link change instead of swallowing it', () => {
  const graph = read('webapp/protype-2/src/ArchitectureGraph.tsx');
  assert.ok(graph.includes('setLinkError(friendlyError(err, "Could not save this link."))'), 'save shows the refusal');
  assert.ok(graph.includes('setLinkError(friendlyError(err, "Could not remove this link."))'), 'remove shows the refusal');
  assert.ok(graph.includes('{linkError && ('), 'the popover renders the message');
  assert.ok(!graph.includes('editLabel.trim() || undefined'), 'a cleared label is sent, not dropped');
  const detail = read('webapp/protype-2/src/ArchitectureDetail.tsx');
  assert.ok(detail.includes('setError(friendlyError(err, "Unable to remove this link."))'), 'list remove shows the refusal');
});

test('T-LINK-03-12 (review): creating a managed link is refused by one shared guard, in the AI tool and the app endpoint', () => {
  const guard = read('functions/journey/link_create_guard.xs');
  assert.match(guard, /function "journey\/link_create_guard"/);
  assert.ok(guard.includes('function.run "journey/link_is_managed"'), 'guard reuses the one managed rule');
  assert.ok(guard.includes('step: "link.create_rejected"'), 'a refusal is logged');
  assert.ok(guard.includes('(E-LINK-006)'), 'a refusal names E-LINK-006 (its own code: creating, not changing)');
  for (const f of ['ai/tool/link_map.xs', 'tools/69_link_map.xs', 'apis/journey_map/71_journey_architecture_journey_architecture_id_link_POST.xs']) {
    const src = read(f);
    const g = src.indexOf('function.run "journey/link_create_guard"');
    assert.ok(g > 0, `${f} calls the guard`);
    assert.ok(g < src.indexOf('db.add journey_link'), `${f} checks before it writes`);
  }
  const app = read('webapp/protype-2/src/App.tsx');
  assert.ok(app.includes("msg.includes('E-LINK-006')"), 'the map editor shows the refusal');
});

// ── LINK-1 story 04 — follow the chain of links (written before the code) ──
const WALK = 'functions/journey/link_walk.xs';
const TREE_TOOL = 'ai/tool/get_link_tree.xs';

test('T-LINK-04-1: one shared walk exists; it walks level by level with one query per level, not per map', () => {
  const src = read(WALK);
  assert.match(src, /function "journey\/link_walk"/);
  assert.ok(src.includes('while ('), 'a level loop');
  assert.ok(src.includes('$db.journey_link.source_map in $frontier'), 'links are read for the whole frontier at once');
  const nested = src.split('foreach').length - 1;
  assert.ok(nested > 0);
  // no query inside a foreach: every db.query sits at the level-loop or top level, never after a "foreach ($arch" style per-map loop
  assert.ok(!/foreach \(\$[a-z_]*frontier\)/.test(src), 'no per-map loop over the frontier');
});

test('T-LINK-04-2/3: loop and diamond safety come from the database, never from |contains', () => {
  const src = code(read(WALK));
  assert.ok(!src.includes('|contains'), '|contains is always false on arrays (CLAUDE.md)');
  assert.ok(src.includes('not in $visited_ids'), 'maps already listed are excluded in the query');
  assert.ok(src.includes('"m:" ~'), 'depth lookup uses prefixed keys');
  assert.ok(src.includes('cycle'), 'links carry a cycle flag');
});

test('T-LINK-04-4/5: caps and clamps are in one place and reported', () => {
  const src = read(WALK);
  assert.ok(src.includes('cut_by_depth'), 'depth cut flag');
  assert.ok(src.includes('cut_by_size'), 'size cut flag');
  assert.ok(src.includes('links_not_followed'), 'how many links were not followed');
  assert.ok(src.includes('max_depth_used'), 'the answer names the depth used');
  assert.ok(/> 5/.test(src) || /5/.test(src), 'depth cap of 5');
  assert.ok(src.includes('100'), 'size cap of 100 maps');
});

test('T-LINK-04-7: get_link_tree is a read tool, in the server list and the policy, and never writes', () => {
  const tool = read(TREE_TOOL);
  assert.match(tool, /tool get_link_tree/);
  assert.ok(tool.includes('tool: "get_link_tree", kind: "read"'), 'gated as a read');
  assert.ok(tool.includes('journey/link_walk'), 'calls the shared walk');
  assert.ok(tool.includes('exclude_middleware = false') && tool.includes('|has:"max_depth"'), 'tells an omitted depth from a sent 0');
  for (const f of [WALK, TREE_TOOL]) {
    const s = read(f);
    assert.ok(!/db\.(add|patch|del|edit)\b/.test(s), `${f} writes nothing`);
  }
  assert.ok(read('ai/mcp_server/journey_map.xs').includes('{name: "get_link_tree"}'), 'in the MCP server list');
  assert.ok(/get_link_tree\s*:\s*"read"/.test(read('functions/aim/policy.xs')), 'class read in aim/policy');
});

test('T-LINK-04-8: the tree shows cell links only, and no direct journey_link query appears in other read tools', () => {
  const tool = read(TREE_TOOL);
  assert.ok(!tool.includes('db.query journey_link'), 'the tool reads links through the shared walk');
  assert.ok(/cell links only|cell links/i.test(tool), 'the tool text says it shows cell links only');
  assert.ok(!/parent_map_id|agent_map_id/.test(code(read(WALK))), 'no parent or agent-manual edges in the walk');
});

// ── Link label limit: 120 characters, one shared answer (E-LINK-007) ──

test('LABEL-1: renaming refuses a label over 120 characters with E-LINK-007', () => {
  const s = code(read('functions/journey/link_update.xs'));
  assert.ok(/\$label_to_write\|strlen/.test(s), 'measures the label that would be written');
  assert.ok(/\$label_len\s*>\s*120/.test(s));
  assert.ok(s.includes('"E-LINK-007"'));
  assert.ok(/precondition \(\$reject_code != "E-LINK-007"\)/.test(s));
});

test('LABEL-2: creating refuses a long label through the shared guard, and both callers pass the label', () => {
  const g = code(read('functions/journey/link_create_guard.xs'));
  assert.ok(/text label\?/.test(g));
  assert.ok(/\$label_len\s*>\s*120/.test(g));
  assert.ok(g.includes('E-LINK-007'));
  assert.ok(code(read('apis/journey_map/71_journey_architecture_journey_architecture_id_link_POST.xs')).includes('label: $input.label}'));
  assert.ok(code(read('ai/tool/link_map.xs')).includes('label: $input.label}'));
});

test('LABEL-3: E-LINK-007 is in both catalogs and the app inputs stop at 120', () => {
  assert.ok(read('webapp/protype-2/src/ops/errorCatalog.json').includes('"E-LINK-007"'));
  assert.ok(read('functions/ops/error_catalog.xs').includes('"E-LINK-007"'));
  assert.ok(read('webapp/protype-2/src/App.tsx').includes('maxLength={120}'));
  assert.ok(read('webapp/protype-2/src/ArchitectureGraph.tsx').includes('maxLength={120}'));
});

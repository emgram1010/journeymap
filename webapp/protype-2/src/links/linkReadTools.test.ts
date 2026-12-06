// LINK-1 story 08 fixes 9, 10, 11 — one visibility rule for linked maps, honest get_link_tree labels, and a
// tidy list_my_tasks. XanoScript cannot run here, so the rules are checked by the shape of the files; the
// live behaviour is recorded in the story's Test Results.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const code = (src: string): string => src.replace(/\/\/.*$/gm, '');

const MAP_LINKS = 'functions/journey/map_links.xs';
const WALK = 'functions/journey/link_walk.xs';
const TREE = 'ai/tool/get_link_tree.xs';
const MY_TASKS = 'ai/tool/list_my_tasks.xs';

// ── Finding 9: one visibility rule ──

test('F9: map_links decides visibility by account, not by owner', () => {
  const s = code(read(MAP_LINKS));
  assert.ok(!s.includes('owner_user'), 'the owner no longer matters');
  assert.ok(s.includes('$source.account_id ?? 0'));
  assert.ok(s.includes('($src_account == 0) || ($l_account != $src_account)'), 'outgoing links');
  assert.ok(s.includes('($src_account == 0) || (($i_map|get:"account_id":0) != $src_account)'), 'incoming links');
});

test('F9: map_links reads soft-deleted maps as missing (they never reach the target list)', () => {
  const s = code(read(MAP_LINKS));
  assert.ok(s.includes('function.run "journey/deleted_map_ids"'));
  assert.ok(s.includes('($db.journey_map.id in $target_ids) && ($db.journey_map.id not in $deleted_ids)'));
  assert.ok(s.includes('($db.journey_map.id in $in_map_ids) && ($db.journey_map.id not in $deleted_ids)'));
});

test('F9: link_walk lists only maps of the root\'s account that are not soft-deleted', () => {
  const s = code(read(WALK));
  assert.ok(s.includes('$root.account_id ?? 0'));
  assert.ok(s.includes('($account_ok == true)'));
  assert.ok(s.includes('($db.journey_map.account_id == $root_account)'));
  assert.ok(s.includes('($db.journey_map.id not in $deleted_ids)'));
  assert.ok(s.includes('function.run "journey/deleted_map_ids"'));
});

// ── Finding 10: labels ──

test('F10: a self-link or a link back to an ancestor is a cycle', () => {
  const s = code(read(WALK));
  assert.ok(s.includes('$lnk.source_map == $l_tgt'));
  assert.ok(s.includes('$l_listed && ($l_above || $l_self)'));
});

test('F10: shared_target = listed, not a cycle, and not the link that first listed the map', () => {
  const s = code(read(WALK));
  assert.ok(s.includes('$l_listed && ($l_cycle == false) && ($l_is_disc == false)'));
  assert.ok(s.includes('$disc_link_of|set:$nm_key:$nm_lnk'), 'the listing link is remembered per new map');
  assert.ok(s.includes('$lvl_lnk|set:$lk_tk:$lk_id'));
  assert.ok(!s.includes('$l_td <= $l_sd'), 'the old depth comparison is gone');
});

test('F10: links not followed counts only links to maps not yet listed', () => {
  const s = code(read(WALK));
  assert.ok(s.includes('($db.journey_link.target_map not in $visited_ids)'));
  assert.ok(!s.includes('$db.journey_link.source_map in $frontier) && ($db.journey_link.target_map in'), 'no positive filter');
});

test('F10: nothing is walked twice (visited ids still exclude listed maps)', () => {
  const s = code(read(WALK));
  assert.ok(s.includes('($db.journey_map.id not in $visited_ids)'));
});

test('F10: the tool tells the caller exactly what the flags mean', () => {
  const s = read(TREE);
  assert.ok(s.includes('is not a cycle, and this link is not the one that first listed it'));
  assert.ok(s.includes('each once; links back to maps already listed are not counted'));
  assert.ok(s.includes('target_listed false'));
});

// ── Finding 11: list_my_tasks ──

test('F11a: missing means the map row was not found, not that its title is empty', () => {
  const s = code(read(MY_TASKS));
  assert.ok(s.includes('$target_found|set:$tm_key:$tm_one'));
  assert.ok(s.includes('var $sl_missing {\n              value = $sl_found == 0'));
  assert.ok(!s.includes('$sl_title_raw == null'), 'no null test on the title');
});

test('F11b: one entry per (link_type, target) per stage, last non-empty label wins', () => {
  const s = code(read(MY_TASKS));
  assert.ok(s.includes('$sl_type ~ "::" ~ ($sl_target|to_text)'));
  assert.ok(s.includes('(($sl_label != "") ? $sl_label : $sl_prev_label)'), 'ternary wrapped in its own parentheses');
  assert.ok(s.includes('$sl_cur|set:$sl_entry_key:$sl_entry'));
  assert.ok(s.includes('$t_links_obj|values'));
  assert.ok(!s.includes('array.push $sl_list'), 'no append that could duplicate');
});

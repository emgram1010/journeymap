// LINK-1 story 06 — deletes leave nothing dangling. Written before the code (CLAUDE.md build protocol).
// XanoScript cannot run here, so the backend rules are checked by the shape of the files; the live behaviour is
// smoke-tested on Xano and recorded in the story's Test Results. The delete warning text is real logic and is
// unit-tested directly.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {mapDeleteLinkWarning} from './linkBadges';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const code = (src: string): string => src.replace(/\/\/.*$/gm, '');

const UNUSED = 'functions/journey/assert_map_unused.xs';
const MAP_DELETE = 'apis/journey_map/22_journey_map_journey_map_id_DELETE.xs';
const ARCH_DELETE = 'apis/journey_map/69_journey_architecture_journey_architecture_id_DELETE.xs';
const CELL_LINKS = 'functions/journey/delete_cell_links.xs';
const REMOVE_STAGE = 'functions/journey/remove_stage.xs';
const REMOVE_LENS = 'functions/journey/remove_lens.xs';
const DEDUPE = 'apis/journey_map/213_journey_cell_dedupe_apply_POST.xs';
const ORPHANS = 'functions/ops/link_orphans.xs';
const CLEAN = 'functions/ops/clean_link_orphans.xs';
const AUDIT = 'functions/ops/audit_integrity.xs';

// ── T-LINK-06-1: the one "in use" rule learns about links ──

test('T-LINK-06-1: assert_map_unused counts live links into the map and names their maps', () => {
  const s = code(read(UNUSED));
  assert.ok(/db\.query journey_link/.test(s), 'reads inbound links');
  assert.ok(/\$db\.journey_link\.target_map == \$input\.journey_map_id/.test(s));
  assert.ok(/linked_from_count/.test(s) && /linked_from_names/.test(s), 'returns how many and which maps');
});

test('T-LINK-06-1: a published version of another map that links here refuses the delete, by name', () => {
  const s = code(read(UNUSED));
  assert.ok(/db\.query journey_map_version/.test(s));
  assert.ok(/target_map_id/.test(s), 'reads links[] of the snapshot');
  assert.ok(s.includes('"linked_by_published_version"'));
  assert.ok(/published_link_names/.test(s));
});

test('T-LINK-06-1: the architecture delete ignores only links from inside itself (story 08 fix), the map delete checks all', () => {
  assert.ok(/bool skip_link_check\?/.test(read(UNUSED)));
  assert.ok(!/skip_link_check\s*:\s*true/.test(code(read(ARCH_DELETE))), 'architecture no longer skips the whole check');
  assert.ok(code(read(ARCH_DELETE)).includes('ignore_sources_in_architecture_id: $input.journey_architecture_id'));
  assert.ok(/skip_link_check\s*:\s*false/.test(code(read(MAP_DELETE))), 'map delete passes false explicitly');
});

test('T-LINK-06-1: the map delete refusal for a published link has its own code, in both catalogs', () => {
  const s = code(read(MAP_DELETE));
  assert.ok(s.includes('E-DEL-003'));
  assert.ok(/Publish version/.test(s), 'tells the person to Publish version after removing the link');
  assert.ok(read('webapp/protype-2/src/ops/errorCatalog.json').includes('"E-DEL-003"'));
  assert.ok(read('functions/ops/error_catalog.xs').includes('"E-DEL-003"'));
});

// ── T-LINK-06-2 / 06-3: map delete records what went; architecture delete unchanged ──

test('T-LINK-06-2: deleting a map logs link.removed_with_map', () => {
  const s = code(read(MAP_DELETE));
  assert.ok(s.includes('"link.removed_with_map"'));
  assert.ok(/links_deleted/.test(s));
});

test('T-LINK-06-3: the architecture delete still removes its own links and cascades every map', () => {
  const s = code(read(ARCH_DELETE));
  assert.ok(/db\.del journey_link/.test(s));
  assert.ok(/journey\/delete_map_cascade/.test(s));
});

// ── T-LINK-06-4 / 06-5: stage, row, cell and de-dupe never leave a link behind ──

test('T-LINK-06-4: one shared helper deletes a cell\'s links, each by its own id, and writes no log', () => {
  const s = code(read(CELL_LINKS));
  assert.ok(/\$db\.journey_link\.source_cell == \$input\.journey_cell_id/.test(s));
  assert.ok(/db\.del journey_link \{\s*field_name = "id"/.test(s), 'deletes by id, never "where"');
  assert.ok(!/ops\/log_event/.test(s), 'safe inside a transaction: the caller logs');
});

for (const [file, event] of [[REMOVE_STAGE, 'link.removed_with_stage'], [REMOVE_LENS, 'link.removed_with_row']] as const) {
  test(`T-LINK-06-4: ${path.basename(file)} removes links inside the same transaction as the cells, and logs ${event}`, () => {
    const s = code(read(file));
    const tx = s.slice(s.indexOf('db.transaction'));
    const txEnd = tx.indexOf('db.del journey_cell');
    assert.ok(txEnd > 0);
    assert.ok(tx.slice(0, txEnd).includes('journey/delete_cell_links'), 'links go before their cell, in the transaction');
    assert.ok(s.includes(`"${event}"`));
    assert.ok(/links_removed/.test(s));
  });
}

// T-LINK-06-5: there is no single-cell delete endpoint live (the local file 37 is stale; listAPIs on group 4 has no
// journey_cell DELETE), so cells only go through remove_stage / remove_lens / the de-dupe, all covered here.

test('T-LINK-06-5: the de-dupe moves a removed cell\'s links to the kept cell, or drops them when the kept cell already has that link', () => {
  const s = code(read(DEDUPE));
  assert.ok(/db\.query journey_link/.test(s));
  assert.ok(/db\.patch journey_link/.test(s), 'moves');
  assert.ok(/source_cell\s*:\s*\$\w+\.kept_id/.test(s), 'onto the kept cell');
  assert.ok(/db\.del journey_link/.test(s), 'drops a duplicate');
  assert.ok(!/\|contains/.test(s), 'no |contains (always false on arrays)');
});

// ── T-LINK-06-6: orphans ──

test('T-LINK-06-6: one function finds orphan links (missing source map, target map or source cell), read-only', () => {
  const s = code(read(ORPHANS));
  for (const f of ['source_map', 'target_map', 'source_cell']) assert.ok(s.includes(f), f);
  assert.ok(!/db\.(add|patch|del|edit)\b/.test(s), 'writes nothing');
});

test('T-LINK-06-6: the cleanup is a dry run unless confirmed, deletes by id, and logs link.orphans_removed', () => {
  const s = code(read(CLEAN));
  assert.ok(/ops\/link_orphans/.test(s), 'uses the one orphan rule');
  assert.ok(/bool dry_run\?=true/.test(s));
  assert.ok(/confirm/.test(s));
  assert.ok(/db\.del journey_link \{\s*field_name = "id"/.test(s));
  assert.ok(s.includes('"link.orphans_removed"'));
});

test('T-LINK-06-6: the nightly integrity audit (Health) counts orphan links through the same function', () => {
  const s = code(read(AUDIT));
  assert.ok(/ops\/link_orphans/.test(s));
  assert.ok(/journey_link_orphans/.test(s));
});

// ── T-LINK-06-8: no version row is ever deleted ──

test('T-LINK-06-8: nothing in this story deletes a journey_map_version row', () => {
  for (const f of [UNUSED, MAP_DELETE, CELL_LINKS, REMOVE_STAGE, REMOVE_LENS, DEDUPE, ORPHANS, CLEAN]) {
    assert.ok(!/db\.del journey_map_version/.test(read(f)), f);
  }
});

// ── The delete confirm in the app names the maps that link here ──

test('the delete warning names one parent map', () => {
  const t = mapDeleteLinkWarning(['Operating rhythm'], 1);
  assert.ok(t.includes('Operating rhythm'));
  assert.ok(/link.*removed/i.test(t));
});

test('the delete warning names several and counts the rest', () => {
  const t = mapDeleteLinkWarning(['A', 'B', 'C', 'D'], 6);
  assert.ok(t.includes('A') && t.includes('B') && t.includes('C'));
  assert.ok(t.includes('3 more'), t);
});

test('a list the server cut short says "and other maps", never an inflated number (Opus review)', () => {
  const t = mapDeleteLinkWarning(['A', 'B', 'C'], 3, true);
  assert.ok(t.includes('and other maps'), t);
  assert.ok(!/\d+ more/.test(t), t);
});

test('Opus review: a published link from a map in ANOTHER architecture is still checked (inbound maps join the version check)', () => {
  const s = code(read(UNUSED));
  assert.ok(/foreach \(\$inbound_maps\)[\s\S]*array\.push \$arch_map_ids/.test(s));
  assert.ok(/\$published_set\|set:\$nv_key/.test(s), 'one name per map, not per link');
});

test('Opus review: an admin of the map\'s account can read its links (the delete confirm needs them)', () => {
  const s = code(read('apis/journey_map/749_journey_map_journey_map_id_links_GET.xs'));
  assert.ok(s.includes('$model.owner_user == $auth.id || $same_account == true'));
});

// ── Story 08 fixes ──

test('story 08 fix: links are readable by anyone in the account that owns the map, never by account 0', () => {
  const s = code(read('apis/journey_map/749_journey_map_journey_map_id_links_GET.xs'));
  assert.ok(s.includes('($actor_account != 0 && $model.account_id == $actor_account)'));
  assert.ok(!s.includes('role == "admin"'), 'no admin-only door: the rule is the account');
});

test('story 08 fix: creating a link in the app uses the same account rule as changing or removing one', () => {
  const s = code(read('apis/journey_map/71_journey_architecture_journey_architecture_id_link_POST.xs'));
  assert.ok(s.includes('($actor_account != 0 && $source_account == $actor_account)'));
  assert.ok(s.includes('$architecture.owner_user == $auth.id || $same_account == true'));
  assert.ok(s.indexOf('accessdenied') < s.indexOf('function.run "journey/link_create_guard"'), 'access is decided before the guard says anything about the maps');
});

test('story 08 fix: the published-link check covers every map of the account, one snapshot per map', () => {
  const s = code(read(UNUSED));
  assert.ok(s.includes('$db.journey_map.account_id == $scope_account'));
  assert.ok(s.includes('output = ["id", "journey_map_id", "version_no"]'), 'newest version found without loading snapshots');
  assert.ok(s.includes('$db.journey_map_version.id in $newest_ids'));
});

test('story 08 fix: an architecture delete still refuses a published link from OUTSIDE it, with E-DEL-003', () => {
  const u = code(read(UNUSED));
  assert.ok(u.includes('int ignore_sources_in_architecture_id?'));
  assert.equal(u.split('$ignoring == false || ').length - 1, 2, 'both candidate loops leave out maps inside the architecture');
  const a = code(read(ARCH_DELETE));
  assert.ok(a.includes('$blocked_reason == "linked_by_published_version"'));
  assert.ok(a.includes('E-DEL-003') && a.includes('Publish version'));
  assert.ok(a.includes('error_code    : $reject_code'));
});

test('Opus review: the audit lists each orphan link and survives a failure in the check', () => {
  const s = code(read(AUDIT));
  assert.ok(/try_catch/.test(s));
  assert.ok(s.includes('"journey_link.orphan"'));
});

test('Opus review: the de-dupe moves links inside one transaction', () => {
  const s = code(read(DEDUPE));
  const tx = s.slice(s.lastIndexOf('db.transaction'));
  assert.ok(/db\.patch journey_link/.test(tx) && /db\.del journey_link/.test(tx));
});

test('no parents means no warning', () => {
  assert.equal(mapDeleteLinkWarning([], 0), '');
});

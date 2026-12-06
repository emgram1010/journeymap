// LINK-1 story 08 finding 13: the de-dupe keeps a label, and the orphan check sees a cell on another map.
// XanoScript cannot run here, so the rules are checked by the shape of the files (same as linkDeletes.test.ts).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const code = (src: string): string => src.replace(/\/\/.*$/gm, '');

const DEDUPE = 'apis/journey_map/213_journey_cell_dedupe_apply_POST.xs';
const ORPHANS = 'functions/ops/link_orphans.xs';
const CLEAN = 'functions/ops/clean_link_orphans.xs';
const AUDIT = 'functions/ops/audit_integrity.xs';

test('de-dupe: a dropped link\'s label is copied onto a kept link that has none, decided in pass 1', () => {
  const s = code(read(DEDUPE));
  const pass1 = s.slice(0, s.lastIndexOf('db.transaction'));
  assert.ok(pass1.includes('var $copy_it'));
  assert.ok(pass1.includes('($tgt_label == "") && ($my_label != "")'), 'only when kept label is empty and dropped one is not');
  assert.ok(pass1.includes('copy: $copy_it, copy_to: $tgt_id, copy_label: $my_label'), 'recorded on the row');
});

test('de-dupe: the label patch is by id, inside the transaction, before the delete, and branches on the row\'s own field', () => {
  const s = code(read(DEDUPE));
  const tx = s.slice(s.lastIndexOf('db.transaction'));
  assert.ok(tx.includes('if ($mv.copy == true)'));
  assert.ok(tx.includes('field_value = $mv.copy_to'));
  assert.ok(tx.includes('data = {label: $mv.copy_label}'));
  assert.ok(tx.indexOf('$mv.copy == true') < tx.indexOf('db.del journey_link'), 'label first, then the delete');
  assert.ok(!tx.includes('link_type'), 'the kept link type is never touched');
});

test('de-dupe: labels_kept is counted, returned and logged; existing keys stay', () => {
  const s = code(read(DEDUPE));
  assert.ok(s.includes('labels_kept      : $labels_kept'));
  assert.ok(s.includes('labels_kept: $labels_kept}'));
  assert.ok(s.includes('links_moved      : $links_moved') && s.includes('links_dropped    : $links_dropped'));
  assert.ok(!s.includes('|contains'));
});

test('orphans: a link whose cell is on a different map is a new reason, report only', () => {
  const s = code(read(ORPHANS));
  assert.ok(s.includes('cell_on_other_map: $on_other_map'));
  assert.ok(s.includes('$cell_map_id != $lk.source_map'));
  assert.ok(s.includes('|| $on_other_map'), 'counts as an orphan');
  assert.ok(s.includes('cell_on_other_map  : $cell_on_other_map_count'));
  assert.ok(!/db\.(add|patch|del|edit)\b/.test(s), 'still read-only');
});

test('cleanup never deletes the new reason and reports how many it left', () => {
  const s = code(read(CLEAN));
  assert.ok(s.includes('if ($o.cell_on_other_map == true)'));
  const skip = s.indexOf('if ($o.cell_on_other_map == true)');
  assert.ok(s.indexOf('db.del journey_link') > skip, 'the delete sits in the else branch');
  assert.ok(s.includes('review_only_count: $review_only_count'));
});

test('audit explains the new reason in the finding', () => {
  const s = code(read(AUDIT));
  assert.ok(s.includes('the source cell belongs to a different map'));
});

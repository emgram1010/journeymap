// LINK-1 story 08 review, findings 7 and 8.
import assert from 'node:assert/strict';
import test from 'node:test';
import {buildStripView, removeLinkFailureText, type ParentCellContext} from './linkAppFixes';
import {buildCalledFrom, type LinkedFromEntry} from './linkBadges';

const entry = (o: Partial<LinkedFromEntry> = {}): LinkedFromEntry => ({
  link_id: 1, link_type: 'exception', label: '', source_map_id: 10, source_map_title: 'Order a part',
  source_stage_key: 's1', source_stage_label: 'Find', source_lens_key: 'l1', source_lens_label: 'Actions',
  source_cell_id: 5, source_missing: false, source_not_visible: false, ...o,
});
const ctx = (o: Partial<ParentCellContext> = {}): ParentCellContext => ({
  link_type: 'exception', parent_map_id: 10, parent_map_title: 'Order a part (full)', source_stage_label: 'Find',
  source_lens_label: 'Actions', trigger_content: 'Part not in stock', ...o,
});

test('remove failure: server sentence is shown, with a fallback', () => {
  assert.equal(removeLinkFailureText('This link is managed by an Items cell.'), 'The link was not removed. This link is managed by an Items cell.');
  assert.equal(removeLinkFailureText('  '), 'The link was not removed. Please try again.');
  assert.equal(removeLinkFailureText(null), 'The link was not removed. Please try again.');
});

test('strip renders from linked_from alone when the parent cell could not be read', () => {
  const v = buildStripView(buildCalledFrom([entry()], 1), null);
  assert.ok(v);
  assert.equal(v.parentTitle, 'Order a part');
  assert.equal(v.where, 'Find × Actions');
  assert.equal(v.trigger, null);
  assert.equal(v.parentMapId, 10);
  assert.equal(v.openable, true);
});

test('strip is empty when nothing links here', () => {
  assert.equal(buildStripView(buildCalledFrom([], 0), ctx()), null);
});

test('strip uses the newest link and adds the cell text only for the same parent', () => {
  const called = buildCalledFrom([entry({link_id: 1, source_map_id: 10}), entry({link_id: 7, source_map_id: 20, source_map_title: 'Newer'})], 2);
  const other = buildStripView(called, ctx({parent_map_id: 10}));
  assert.equal(other?.parentMapId, 20);
  assert.equal(other?.trigger, null);
  const same = buildStripView(called, ctx({parent_map_id: 20, trigger_content: 'Hello'}));
  assert.equal(same?.trigger, 'Hello');
});

test('strip degrades for a missing or hidden parent', () => {
  const gone = buildStripView(buildCalledFrom([entry({source_missing: true, source_map_title: '', source_stage_label: '', source_lens_label: ''})], 1), null);
  assert.equal(gone?.openable, false);
  assert.equal(gone?.where, '');
  assert.equal(gone?.parentTitle, 'Map #10');
  const hidden = buildStripView(buildCalledFrom([entry({source_not_visible: true, source_map_title: ''})], 1), null);
  assert.equal(hidden?.parentTitle, 'A map you cannot open');
  assert.equal(hidden?.openable, false);
});

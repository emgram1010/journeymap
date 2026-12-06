// LINK-1 story 05 — the app shows every link on the cell. Written before the code (CLAUDE.md build protocol).
// Pure logic only: badges for a cell, the "called from" strip, the cell panel's per-link rules, the confirm text.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BADGE_MAX_SHOWN,
  badgesHtml,
  buildBadges,
  buildCalledFrom,
  cellLinksFor,
  panelLinkRules,
  removeConfirmText,
  type CellLink,
  type LinkedFromEntry,
  type MapLinksAnswer,
} from './linkBadges';
import {escapeHtml, formatMatrixCellMarkup} from '../journeyMatrixTabulatorHelpers';

const link = (over: Partial<CellLink> = {}): CellLink => ({
  link_id: 1,
  link_type: 'exception',
  label: 'Customer ghosted',
  target_map_id: 403,
  target_map_title: 'Customer ghosted (exception)',
  target_map_status: 'draft',
  target_has_published_version: false,
  managed: false,
  ...over,
});

const from = (over: Partial<LinkedFromEntry> = {}): LinkedFromEntry => ({
  link_id: 9,
  link_type: 'sub_journey',
  label: 'Weekly review',
  source_map_id: 295,
  source_map_title: 'Operating rhythm',
  source_stage_key: 's2',
  source_stage_label: 'Follow up',
  source_lens_key: 'l1',
  source_lens_label: 'Description',
  source_cell_id: 12675,
  source_missing: false,
  source_not_visible: false,
  ...over,
});

// ── T-LINK-05-1: badges for 0, 1, 2, 3 links, "+N more", label fallback ──

test('T-LINK-05-1: no links gives no badges and no markup', () => {
  const b = buildBadges([]);
  assert.equal(b.shown.length, 0);
  assert.equal(b.moreCount, 0);
  assert.equal(badgesHtml([], escapeHtml), '');
});

test('T-LINK-05-1: one link shows its type icon and its label', () => {
  const b = buildBadges([link()]);
  assert.equal(b.shown.length, 1);
  assert.equal(b.shown[0]!.icon, '⚠');
  assert.equal(b.shown[0]!.text, 'Customer ghosted');
  assert.equal(b.moreCount, 0);
});

test('T-LINK-05-1: a link with no label shows the target map title', () => {
  const b = buildBadges([link({label: '', target_map_title: 'Approval gate'})]);
  assert.equal(b.shown[0]!.text, 'Approval gate');
  const blank = buildBadges([link({label: '   ', target_map_title: 'Approval gate'})]);
  assert.equal(blank.shown[0]!.text, 'Approval gate');
});

test('T-LINK-05-1: no label and no title falls back to the map number, never an empty badge', () => {
  const b = buildBadges([link({label: '', target_map_title: '', target_map_id: 77})]);
  assert.equal(b.shown[0]!.text, 'map #77');
});

test('T-LINK-05-1: three links show two badges and "+1 more", and all three are available behind it', () => {
  assert.equal(BADGE_MAX_SHOWN, 2);
  const links = [link({link_id: 1}), link({link_id: 2, link_type: 'anti_journey'}), link({link_id: 3, link_type: 'sub_journey'})];
  const b = buildBadges(links);
  assert.equal(b.shown.length, 2);
  assert.equal(b.moreCount, 1);
  assert.equal(b.all.length, 3);
  const html = badgesHtml(links, escapeHtml);
  assert.ok(html.includes('+1 more'));
  assert.equal((html.match(/jm-link-badge /g) ?? []).length, 2);
});

test('T-LINK-05-1: a long label is cut with an ellipsis and the full text is in the tooltip', () => {
  const long = 'Customer ghosted us after the second quote and never replied';
  const b = buildBadges([link({label: long})]);
  assert.ok(b.shown[0]!.text.length <= 20);
  assert.ok(b.shown[0]!.text.endsWith('…'));
  assert.ok(b.shown[0]!.tooltip.includes(long));
});

test('T-LINK-05-1: the cell lookup is cell to LIST (three links on one cell all come back)', () => {
  const answer: MapLinksAnswer = {
    by_cell: {'c:10': [link({link_id: 1}), link({link_id: 2}), link({link_id: 3})], 'c:11': []},
    counts: {total: 3, exception: 3, anti_journey: 0, sub_journey: 0},
    linked_from: [],
    linked_from_total: 0,
    linked_from_truncated: false,
  };
  assert.equal(cellLinksFor(answer, 10).length, 3);
  assert.deepEqual(cellLinksFor(answer, 11), []);
  assert.deepEqual(cellLinksFor(answer, 999), []);
  assert.deepEqual(cellLinksFor(null, 10), []);
});

test('T-LINK-05-1: a badge is clickable (target + link id) and the cell editor is not started by it', () => {
  const html = badgesHtml([link({link_id: 5, target_map_id: 403})], escapeHtml);
  assert.ok(html.includes('data-link-target="403"'));
  assert.ok(html.includes('data-link-id="5"'));
  assert.ok(html.includes('jm-link-badge'));
});

// ── T-LINK-05-2: escaping ──

test('T-LINK-05-2: a label or title that carries HTML is escaped, never rendered', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = badgesHtml([link({label: evil}), link({link_id: 2, label: '', target_map_title: evil})], escapeHtml);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
  const inCell = formatMatrixCellMarkup({
    content: 'x',
    meta: {id: 'c1', xanoId: 10, status: 'open'} as never,
    selectedCellId: null,
    cellLinks: new Map([[10, [link({label: evil})]]]),
  });
  assert.ok(!inCell.includes('<img'));
});

test('T-LINK-05-2: a quote in a label cannot break out of an attribute', () => {
  const html = badgesHtml([link({label: '" onmouseover="alert(1)'})], escapeHtml);
  assert.ok(!html.includes('" onmouseover='));
});

test('T-LINK-05-2: the cell markup shows badges when the new lookup has them, and the old marker otherwise', () => {
  const withBadges = formatMatrixCellMarkup({
    content: 'x',
    meta: {id: 'c1', xanoId: 10, status: 'open'} as never,
    selectedCellId: null,
    cellLinks: new Map([[10, [link()]]]),
    linkedCells: new Map([[10, {linkType: 'exception', targetMapId: 403}]]),
  });
  assert.ok(withBadges.includes('jm-link-badge'));
  assert.ok(!withBadges.includes('jm-link-indicator'));
  const fallback = formatMatrixCellMarkup({
    content: 'x',
    meta: {id: 'c1', xanoId: 10, status: 'open'} as never,
    selectedCellId: null,
    linkedCells: new Map([[10, {linkType: 'exception', targetMapId: 403}]]),
  });
  assert.ok(fallback.includes('jm-link-indicator'));
});

// ── T-LINK-05-3: the "called from" strip ──

test('T-LINK-05-3: no parents gives no strip', () => {
  assert.equal(buildCalledFrom([], 0).first, null);
  assert.equal(buildCalledFrom([], 0).moreCount, 0);
});

test('T-LINK-05-3: one parent names the map, the stage and the row', () => {
  const s = buildCalledFrom([from()], 1);
  assert.equal(s.first!.mapTitle, 'Operating rhythm');
  assert.equal(s.first!.where, 'Follow up × Description');
  assert.equal(s.first!.mapId, 295);
  assert.equal(s.moreCount, 0);
});

test('T-LINK-05-3: three parents show the first and "+2 more", all three clickable', () => {
  const s = buildCalledFrom([from({link_id: 1}), from({link_id: 2, source_map_id: 296}), from({link_id: 3, source_map_id: 297})], 3);
  assert.equal(s.moreCount, 2);
  assert.equal(s.all.length, 3);
  assert.deepEqual(s.all.map((e) => e.mapId), [295, 296, 297]);
});

test('T-LINK-05-3: when the server cut the list, the count still tells the truth', () => {
  const s = buildCalledFrom([from()], 56);
  assert.equal(s.moreCount, 55);
});

test('T-LINK-05-3: a parent whose source is gone or hidden is shown plainly and cannot be opened', () => {
  const gone = buildCalledFrom([from({source_missing: true, source_map_title: '', source_stage_label: '', source_lens_label: ''})], 1).first!;
  assert.equal(gone.openable, false);
  assert.ok(gone.mapTitle.length > 0);
  const hidden = buildCalledFrom([from({source_not_visible: true, source_map_title: ''})], 1).first!;
  assert.equal(hidden.openable, false);
});

// ── T-LINK-05-4: panel rules (managed read-only, archived and missing greyed, viewers) ──

test('T-LINK-05-4: a managed link is read-only with the Items-cell reason, and cannot be removed', () => {
  const r = panelLinkRules(link({link_type: 'sub_journey', managed: true}), true);
  assert.equal(r.canEdit, false);
  assert.equal(r.canRemove, false);
  assert.equal(r.readOnlyReason, 'Set by a method in the Items cell');
});

test('T-LINK-05-4: an ordinary link is editable and removable for someone who can edit the map', () => {
  const r = panelLinkRules(link(), true);
  assert.equal(r.canEdit, true);
  assert.equal(r.canRemove, true);
  assert.equal(r.readOnlyReason, '');
});

test('T-LINK-05-4: a viewer who cannot edit the map sees links but no rename or remove', () => {
  const r = panelLinkRules(link(), false);
  assert.equal(r.canEdit, false);
  assert.equal(r.canRemove, false);
});

test('T-LINK-05-4: an archived target is greyed with "archived"; a missing one with "broken link"; a broken link can still be removed', () => {
  const archived = buildBadges([link({target_map_status: 'archived'})]).shown[0]!;
  assert.equal(archived.state, 'archived');
  assert.ok(archived.tooltip.includes('archived'));
  const missing = buildBadges([link({target_map_status: 'missing', target_map_title: ''})]).shown[0]!;
  assert.equal(missing.state, 'broken');
  assert.ok(missing.tooltip.includes('broken link'));
  const hidden = buildBadges([link({target_map_status: 'not_visible', target_map_title: ''})]).shown[0]!;
  assert.equal(hidden.state, 'broken');
  const rules = panelLinkRules(link({target_map_status: 'missing'}), true);
  assert.equal(rules.canRemove, true);
  assert.equal(rules.canOpen, false);
  const html = badgesHtml([link({target_map_status: 'missing'})], escapeHtml);
  assert.ok(html.includes('is-broken'));
  assert.ok(!html.includes('data-link-target='), 'a broken link has nowhere to go');
});

test('T-LINK-05-4: a managed link still shows its badge and says so in the tooltip', () => {
  const b = buildBadges([link({link_type: 'sub_journey', managed: true})]).shown[0]!;
  assert.equal(b.managed, true);
  assert.ok(b.tooltip.includes('Items cell'));
});

test('T-LINK-05-4: the remove confirm names both maps and says neither is deleted', () => {
  const t = removeConfirmText('Operating rhythm', 'Customer ghosted (exception)');
  assert.ok(t.includes('Operating rhythm'));
  assert.ok(t.includes('Customer ghosted (exception)'));
  assert.ok(/neither map is deleted/i.test(t));
});

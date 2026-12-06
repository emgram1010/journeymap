// LINK-1 story 05 — what the app shows for a cell's links.
// Pure functions only (no React, no network), so every rule is unit-tested.
// The data comes from ONE place on the server (journey/map_links, via GET journey_map/{id}/links), the
// same function the AI's get_map reads, so the app and the AI cannot disagree about which links a cell has.

export type LinkTypeName = 'exception' | 'anti_journey' | 'sub_journey';

/** One link on a cell, exactly as journey/map_links returns it. */
export interface CellLink {
  link_id: number;
  link_type: string;
  label: string;
  target_map_id: number;
  target_map_title: string;
  /** The map's own word (draft / active / archived), or "missing" / "not_visible". */
  target_map_status: string;
  target_has_published_version: boolean;
  /** True when an Items cell owns this link (story 03): it is rewritten on every save of that cell. */
  managed: boolean;
}

/** One map that links TO the map on screen. */
export interface LinkedFromEntry {
  link_id: number;
  link_type: string;
  label: string;
  source_map_id: number;
  source_map_title: string;
  source_stage_key: string;
  source_stage_label: string;
  source_lens_key: string;
  source_lens_label: string;
  source_cell_id: number;
  source_missing: boolean;
  source_not_visible: boolean;
}

export interface MapLinksAnswer {
  /** Keyed "c:<cell id>". Every cell of the map has a key; an empty array when it has no link. */
  by_cell: Record<string, CellLink[]>;
  counts: {total: number; exception: number; anti_journey: number; sub_journey: number};
  linked_from: LinkedFromEntry[];
  linked_from_total: number;
  linked_from_truncated: boolean;
}

export const BADGE_MAX_SHOWN = 2;
/** A badge's text is cut to this many characters (with an ellipsis); the full text is in the tooltip. */
export const BADGE_TEXT_MAX = 18;

const TYPE_ICON: Record<string, string> = {exception: '⚠', anti_journey: '↩', sub_journey: '⤵'};
const TYPE_NAME: Record<string, string> = {exception: 'Exception', anti_journey: 'Anti-journey', sub_journey: 'Sub-journey'};

export type TargetState = 'ok' | 'archived' | 'broken';

export const targetState = (status: string): TargetState => {
  if (status === 'archived') return 'archived';
  if (status === 'missing' || status === 'not_visible') return 'broken';
  return 'ok';
};

export interface Badge {
  linkId: number;
  linkType: string;
  icon: string;
  /** What the badge shows (cut to BADGE_TEXT_MAX). */
  text: string;
  /** The same words, uncut. */
  fullText: string;
  tooltip: string;
  targetMapId: number;
  state: TargetState;
  managed: boolean;
}

const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The words a link goes by: its label, else the target map's title, else the map's number (never empty). */
export const linkDisplayText = (l: CellLink): string => {
  const label = (l.label ?? '').trim();
  if (label) return label;
  const title = (l.target_map_title ?? '').trim();
  if (title) return title;
  return `map #${l.target_map_id}`;
};

export const toBadge = (l: CellLink): Badge => {
  const fullText = linkDisplayText(l);
  const state = targetState(l.target_map_status);
  const typeName = TYPE_NAME[l.link_type] ?? l.link_type;
  const title = (l.target_map_title ?? '').trim();
  let tooltip = `${typeName}: ${fullText}`;
  if (title && title !== fullText) tooltip += ` → ${title}`;
  if (state === 'archived') tooltip += ' (archived)';
  if (state === 'broken') tooltip += ' (broken link: the target map is not available)';
  if (l.managed) tooltip += '. Set by a method in the Items cell';
  return {
    linkId: l.link_id,
    linkType: l.link_type,
    icon: TYPE_ICON[l.link_type] ?? '→',
    text: cut(fullText, BADGE_TEXT_MAX),
    fullText,
    tooltip,
    targetMapId: l.target_map_id,
    state,
    managed: l.managed === true,
  };
};

export interface BadgeSet {
  shown: Badge[];
  moreCount: number;
  all: Badge[];
}

export const buildBadges = (links: CellLink[]): BadgeSet => {
  const all = links.map(toBadge);
  return {shown: all.slice(0, BADGE_MAX_SHOWN), moreCount: Math.max(0, all.length - BADGE_MAX_SHOWN), all};
};

/** The links of one cell. Never null: a cell with no link (or no data yet) answers an empty list. */
export const cellLinksFor = (answer: MapLinksAnswer | null | undefined, cellXanoId: number): CellLink[] =>
  answer?.by_cell?.[`c:${cellXanoId}`] ?? [];

/** cell id -> its links, for the matrix. Cells with no link are left out. */
export const buildCellLinkMap = (answer: MapLinksAnswer | null | undefined): Map<number, CellLink[]> => {
  const out = new Map<number, CellLink[]>();
  if (!answer?.by_cell) return out;
  for (const [key, list] of Object.entries(answer.by_cell)) {
    if (!key.startsWith('c:') || !Array.isArray(list) || list.length === 0) continue;
    const id = Number(key.slice(2));
    if (Number.isFinite(id)) out.set(id, list);
  }
  return out;
};

const BADGE_BG: Record<string, string> = {exception: '#fef2f2', anti_journey: '#fffbeb', sub_journey: '#eef2ff'};
const BADGE_FG: Record<string, string> = {exception: '#b91c1c', anti_journey: '#b45309', sub_journey: '#4338ca'};

/**
 * The badge strip inside a matrix cell. The cell is built as an HTML string, so EVERY value that came from a
 * person (label, map title) goes through `esc`. Two badges at most, one line, fixed height; the rest sit
 * behind "+N more". A badge for a broken link has no target, so a click on it goes nowhere.
 */
export const badgesHtml = (links: CellLink[], esc: (v: unknown) => string, cellXanoId?: number): string => {
  if (links.length === 0) return '';
  const set = buildBadges(links);
  const parts = set.shown.map((b) => {
    const cls = `jm-link-badge is-${esc(b.linkType)}${b.state === 'archived' ? ' is-archived' : ''}${b.state === 'broken' ? ' is-broken' : ''}${b.managed ? ' is-managed' : ''}`;
    const target = b.state === 'broken' ? '' : ` data-link-target="${esc(b.targetMapId)}"`;
    const grey = b.state === 'ok' ? '' : 'opacity:0.55;';
    const strike = b.state === 'broken' ? 'text-decoration:line-through;' : '';
    const style = `flex:0 1 auto;min-width:0;max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;line-height:14px;height:14px;padding:0 4px;border-radius:7px;cursor:${b.state === 'broken' ? 'default' : 'pointer'};background:${BADGE_BG[b.linkType] ?? '#f4f4f5'};color:${BADGE_FG[b.linkType] ?? '#3f3f46'};${grey}${strike}`;
    return `<span class="${cls}" data-link-id="${esc(b.linkId)}"${target} title="${esc(b.tooltip)}" style="${style}">${esc(b.icon)} ${esc(b.text)}</span>`;
  });
  if (set.moreCount > 0) {
    const cellAttr = cellXanoId != null ? ` data-link-more-cell="${esc(cellXanoId)}"` : '';
    parts.push(
      `<span class="jm-link-more"${cellAttr} title="${esc(`Show all ${set.all.length} links in the cell panel`)}" style="flex:0 0 auto;font-size:10px;line-height:14px;height:14px;padding:0 4px;color:#52525b;cursor:pointer">+${set.moreCount} more</span>`,
    );
  }
  return `<div class="jm-link-badges" style="position:absolute;left:4px;right:20px;bottom:3px;height:14px;display:flex;gap:3px;align-items:center;overflow:hidden;pointer-events:auto">${parts.join('')}</div>`;
};

// ── The "called from" strip on a child map ──

export interface CalledFromItem {
  linkId: number;
  linkType: string;
  mapId: number;
  mapTitle: string;
  /** "Stage × row", or empty when the source cell is gone. */
  where: string;
  /** False when the parent map or its cell is gone, or belongs to someone else: shown plainly, never a dead button. */
  openable: boolean;
  note: string;
}

export interface CalledFromSet {
  first: CalledFromItem | null;
  /** How many MORE parents there are than the one shown (the server's real count, which can exceed the list). */
  moreCount: number;
  all: CalledFromItem[];
}

const toCalledFromItem = (e: LinkedFromEntry): CalledFromItem => {
  const hidden = e.source_not_visible === true;
  const gone = e.source_missing === true;
  const stage = (e.source_stage_label ?? '').trim();
  const lens = (e.source_lens_label ?? '').trim();
  const title = (e.source_map_title ?? '').trim();
  const mapTitle = title || (hidden ? 'A map you cannot open' : `Map #${e.source_map_id}`);
  return {
    linkId: e.link_id,
    linkType: e.link_type,
    mapId: e.source_map_id,
    mapTitle,
    where: stage && lens ? `${stage} × ${lens}` : stage || lens,
    openable: !hidden && !gone,
    note: gone ? 'The map or cell that linked here no longer exists.' : hidden ? 'This map belongs to someone else.' : '',
  };
};

export const buildCalledFrom = (entries: LinkedFromEntry[], total: number): CalledFromSet => {
  const all = entries.map(toCalledFromItem);
  const count = Math.max(total, all.length);
  return {first: all[0] ?? null, moreCount: Math.max(0, count - (all.length > 0 ? 1 : 0)), all};
};

// ── The cell panel's rules for one link ──

export interface PanelLinkRules {
  canEdit: boolean;
  canRemove: boolean;
  canOpen: boolean;
  /** Empty when nothing is locked. */
  readOnlyReason: string;
}

export const panelLinkRules = (l: CellLink, canEditMap: boolean): PanelLinkRules => {
  const canOpen = targetState(l.target_map_status) !== 'broken';
  if (l.managed === true) {
    return {canEdit: false, canRemove: false, canOpen, readOnlyReason: 'Set by a method in the Items cell'};
  }
  if (!canEditMap) {
    return {canEdit: false, canRemove: false, canOpen, readOnlyReason: 'You can view this link but not change it'};
  }
  // A broken link (target gone) can still be removed.
  return {canEdit: true, canRemove: true, canOpen, readOnlyReason: ''};
};

export const removeConfirmText = (sourceTitle: string, targetTitle: string): string =>
  `Remove the link from "${sourceTitle}" to "${targetTitle}"? Neither map is deleted; only the link goes.`;

// ── LINK-1 story 06: the map delete confirm names the maps that link here ──

/** How many parent maps the confirm names before it says "and N more". */
export const DELETE_WARNING_NAMES = 3;

/**
 * The extra sentence for a map delete confirm. Deleting the map removes every link INTO it (decision L-1), so the
 * person is told which maps lose a link. Empty when nothing links here. `total` counts MAPS, not links. When the
 * server cut its list short (`truncated`), the exact number of other maps is unknown, so it says "and other maps".
 */
export const mapDeleteLinkWarning = (parentTitles: string[], total: number, truncated = false): string => {
  const names = parentTitles.map((t) => (t ?? '').trim()).filter((t) => t.length > 0);
  const count = Math.max(total, names.length);
  if (count === 0) return '';
  const shown = names.slice(0, DELETE_WARNING_NAMES).map((t) => `"${t}"`);
  const rest = count - shown.length;
  const list =
    shown.length === 0
      ? `${count} map${count === 1 ? '' : 's'}`
      : truncated
        ? `${shown.join(', ')} and other maps`
        : rest > 0
          ? `${shown.join(', ')} and ${rest} more`
          : shown.join(', ');
  return `${list} link${count === 1 && shown.length <= 1 && !truncated ? 's' : ''} to this map. Those links will be removed; the maps themselves stay.`;
};

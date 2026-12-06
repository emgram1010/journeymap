// LINK-1 story 08 review, findings 7 and 8 — small pure rules behind the link fixes in App.tsx.
import type {CalledFromItem, CalledFromSet} from './linkBadges';

/** What the person sees when the server refuses to remove a link. Never empty; the server's own sentence wins. */
export const removeLinkFailureText = (serverMessage: string | null | undefined): string => {
  const msg = (serverMessage ?? '').trim();
  return msg ? `The link was not removed. ${msg}` : 'The link was not removed. Please try again.';
};

/** The richer parent details the app can read from the parent map's cell. Every part is optional. */
export interface ParentCellContext {
  link_type: string;
  parent_map_id: number;
  parent_map_title: string;
  source_stage_label: string;
  source_lens_label: string;
  trigger_content: string | null;
}

/** What the "called from" strip shows. */
export interface StripView {
  linkType: string;
  parentMapId: number;
  parentTitle: string;
  /** "Stage × row", or empty when unknown. */
  where: string;
  /** The parent cell's text, or null when it could not be read (the strip then just leaves it out). */
  trigger: string | null;
  /** False when the parent map is gone or not the person's: no "View source" button. */
  openable: boolean;
}

const newestFirst = (a: CalledFromItem, b: CalledFromItem): number => b.linkId - a.linkId;

/**
 * The strip comes from `linked_from` alone. The parent's cell (`ctx`) only adds detail when it was read and it
 * is for the same parent map as the newest link; otherwise the strip still shows from `linked_from`.
 */
export const buildStripView = (called: CalledFromSet, ctx: ParentCellContext | null): StripView | null => {
  const newest = [...called.all].sort(newestFirst)[0];
  if (!newest) return null;
  const richer = ctx != null && ctx.parent_map_id === newest.mapId ? ctx : null;
  const stage = (richer?.source_stage_label ?? '').trim();
  const lens = (richer?.source_lens_label ?? '').trim();
  const richerWhere = stage && lens ? `${stage} × ${lens}` : stage || lens;
  const content = (richer?.trigger_content ?? '').trim();
  return {
    linkType: newest.linkType,
    parentMapId: newest.mapId,
    parentTitle: (richer?.parent_map_title ?? '').trim() || newest.mapTitle,
    where: newest.where || richerWhere,
    trigger: richer ? (content || null) : null,
    openable: newest.openable,
  };
};

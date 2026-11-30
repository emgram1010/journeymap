/**
 * COMM-1 story 01 — the "system row" idea. Frontend twin of functions/journey/system_row_kind.xs.
 *
 * A system row belongs to the map, does no work and is never a person. Today: the Items row and the
 * Communication row. Callers whose meaning is "not an actor" ask here; callers that truly mean
 * "the Items row" (estimates, rates) keep their own specific check.
 *
 * Pure; never throws. UT-COMM-01-10 reads the backend file and fails if the two lists differ.
 */
export type SystemRowKind = 'items' | 'communication' | '';

export const ITEMS_TEMPLATE_KEY = 'items-v1';
export const COMMUNICATION_TEMPLATE_KEY = 'communication-v1';
/** Fixed on purpose: the row cannot be renamed into something that looks like an actor. */
export const COMMUNICATION_ROW_KEY = 'communication';
export const COMMUNICATION_ROW_LABEL = 'Communication';

export const SYSTEM_ROW_TEMPLATES: Record<string, Exclude<SystemRowKind, ''>> = {
  [ITEMS_TEMPLATE_KEY]: 'items',
  [COMMUNICATION_TEMPLATE_KEY]: 'communication',
};

export function systemRowKind(templateKey: string | null | undefined): SystemRowKind {
  if (templateKey == null || templateKey === '') return '';
  return SYSTEM_ROW_TEMPLATES[templateKey] ?? '';
}

export function isSystemRow(templateKey: string | null | undefined): boolean {
  return systemRowKind(templateKey) !== '';
}

/** A system row can never own a stage (E-ITM-007 for Items, E-COMM-007 for Communication). */
export function canOwnStage(lens: {template_key?: string | null; templateKey?: string | null}): boolean {
  return !isSystemRow(lens.template_key ?? lens.templateKey);
}

/** At most one Communication row per map (E-COMM-008). */
export function hasCommunicationRow(lenses: Array<{templateKey?: string | null}>): boolean {
  return lenses.some((l) => l.templateKey === COMMUNICATION_TEMPLATE_KEY);
}

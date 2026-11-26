// BRIEF-1 (US-BRIEF-1-02) — which map fields travel to the Planner and
// Execution, and to whom.
//
// THE ONE RULE: a field travels only if it is listed here. A field that
// is missing does NOT travel. So a field added to a template next year
// stays on the map until someone decides it is an instruction — it can
// never leak by being forgotten.
//
// Founder decisions (product/stories/Epic-28):
//   D-2  working fields travel by default; the architect can uncheck any
//   D-3  private fields never travel and offer no checkbox
//   D-4  a cell's free text shows in the brief (it never creates tasks)
//   D-6  an uncheck covers the field for the whole row
//
// The server holds the SAME list in functions/pub/brief_fields.xs. The
// test UT-BRIEF-1-15 reads that file and fails if the two drift apart.
import {ACTOR_TEMPLATES} from '../constants';

export type BriefAudience = 'plan' | 'execution' | 'both' | 'none';
export type BriefSeat = 'plan' | 'execution';

/** Notes about problems or people. Never shown to the team, on any row. */
export const PRIVATE_FIELD_KEYS: readonly string[] = [
  'pain_points',
  'friction_points',
  'assumptions',
  'employee_constraints',
];

/**
 * The task line and its done-when. Tasks are BUILT from these two
 * (jobs/tasks_from_version), so they always travel and offer no checkbox:
 * unchecking the task line would silently change how many tasks a
 * version produces, which this epic must never do.
 */
export const LOCKED_FIELD_KEYS: readonly string[] = ['task_objective', 'success_criteria'];

/**
 * actor type → field key → who sees it.
 * Keys starting with "_" are not actor types: they are the row-level
 * pieces of a brief (a cell's free text; the Description row and the stage goal).
 */
export const BRIEF_FIELD_AUDIENCE: Readonly<Record<string, Readonly<Record<string, BriefAudience>>>> = {
  internal: {
    task_objective: 'both',
    entry_trigger: 'both',
    tools_systems: 'execution',
    information_needs: 'execution',
    decisions_required: 'execution',
    handoff_dependencies: 'both',
    success_criteria: 'both',
    output_deliverable: 'both',
  },
  ai_agent: {
    ai_model_agent: 'both',
    input_data: 'execution',
    decision_output: 'both',
    confidence_threshold: 'execution',
    escalation_logic: 'both',
    model_owner: 'plan',
  },
  handoff: {
    trigger_event: 'both',
    prerequisite_data: 'execution',
    upstream_dependencies: 'both',
    handoff_output: 'both',
    handoff_timing: 'both',
    downstream_actor: 'both',
  },
  vendor: {
    role_at_step: 'both',
    engagement_trigger: 'both',
    information_needs: 'execution',
    information_returned: 'execution',
    dependency_on_internal: 'both',
  },
  _cell: {content: 'both'},
  // The stage goal is a field OF the Description row (Epic-28 S-7): its
  // checkbox is stored on that row, so one uncheck hides it map-wide.
  _description: {content: 'both', stage_goal: 'both'},
};

/** Who sees one field. Anything not listed, and anything private, is 'none'. */
export function briefAudience(actorType: string, fieldKey: string): BriefAudience {
  if (!actorType || !fieldKey) return 'none';
  if (PRIVATE_FIELD_KEYS.includes(fieldKey)) return 'none';
  const fields = Object.prototype.hasOwnProperty.call(BRIEF_FIELD_AUDIENCE, actorType)
    ? BRIEF_FIELD_AUDIENCE[actorType]
    : undefined;
  if (!fields || !Object.prototype.hasOwnProperty.call(fields, fieldKey)) return 'none';
  return fields[fieldKey];
}

/** Always shown, no checkbox: the task line and its done-when, where the actor type lists them. */
export function isLocked(actorType: string, fieldKey: string): boolean {
  return LOCKED_FIELD_KEYS.includes(fieldKey) && briefAudience(actorType, fieldKey) !== 'none';
}

/** True when the architect is offered a checkbox for this field. Private, unlisted and locked fields are not. */
export function canUncheck(actorType: string, fieldKey: string): boolean {
  return briefAudience(actorType, fieldKey) !== 'none' && !isLocked(actorType, fieldKey);
}

/** Does a field with this audience appear on that screen? */
export function showsIn(audience: BriefAudience, seat: BriefSeat): boolean {
  return audience === 'both' || audience === seat;
}

/**
 * The stored exception list for one row, cleaned: only real, checkable
 * fields, no duplicates, sorted so two saves of the same choice are identical.
 */
export function normalizeHidden(actorType: string, hidden: readonly string[] | null | undefined): string[] {
  if (!Array.isArray(hidden)) return [];
  const out = new Set<string>();
  for (const key of hidden) {
    if (typeof key === 'string' && canUncheck(actorType, key)) out.add(key);
  }
  return [...out].sort();
}

/** Will this field be in the brief? Listed, and not unchecked on this row. */
export function travels(actorType: string, fieldKey: string, hidden: readonly string[] | null | undefined): boolean {
  if (isLocked(actorType, fieldKey)) return true;
  if (!canUncheck(actorType, fieldKey)) return false;
  return !normalizeHidden(actorType, hidden).includes(fieldKey);
}

/** The new exception list after the architect ticks or clears one checkbox. */
export function toggleHidden(
  actorType: string,
  hidden: readonly string[] | null | undefined,
  fieldKey: string,
  checked: boolean,
): string[] {
  const current = normalizeHidden(actorType, hidden);
  if (!canUncheck(actorType, fieldKey)) return current;
  const next = new Set(current);
  if (checked) next.delete(fieldKey);
  else next.add(fieldKey);
  return [...next].sort();
}

/** The words on the mark. Words, not colour alone. */
export function briefMarkLabel(audience: BriefAudience): string {
  if (audience === 'both') return 'Shows in Plan and Execution';
  if (audience === 'plan') return 'Shows in Plan';
  if (audience === 'execution') return 'Shows in Execution';
  return '';
}

export interface BriefFieldDef {
  key: string;
  label: string;
  audience: BriefAudience;
  /** Always shown; the map shows the mark but no checkbox. */
  locked: boolean;
}

/** The fields of one actor type that can travel, in the order the map shows them. */
export function briefFieldsFor(actorType: string): BriefFieldDef[] {
  const template = ACTOR_TEMPLATES.find((t) => t.actorType === actorType);
  if (!template) return [];
  const out: BriefFieldDef[] = [];
  for (const field of template.cellFields ?? []) {
    const audience = briefAudience(actorType, field.key);
    if (audience !== 'none') out.push({key: field.key, label: field.label, audience, locked: isLocked(actorType, field.key)});
  }
  return out;
}

/** Every listed field as "actor::field::audience", sorted. Used to pin this list against the server's. */
export function briefFieldPairs(): string[] {
  const out: string[] = [];
  for (const [actor, fields] of Object.entries(BRIEF_FIELD_AUDIENCE)) {
    for (const [key, audience] of Object.entries(fields)) out.push(`${actor}::${key}::${audience}`);
  }
  return out.sort();
}

import type {KnowledgeStageInput} from '../readiness';

// MAPKIND-1 story 05 — the app side of a map's kind. Pure: no network, no React.
// Two kinds only. No kind recorded means action, exactly like the server (map/kind_of).

export type MapKind = 'action' | 'knowledge';

export interface KindChoice {
  value: MapKind;
  label: string;
  /** One plain line, shown under the choice. */
  help: string;
}

export const KIND_CHOICES: readonly KindChoice[] = [
  {value: 'action', label: 'Action', help: 'Steps someone does. Can go in a plan.'},
  {value: 'knowledge', label: 'Knowledge', help: 'Something to read. Publishing it is your sign-off for the AI.'},
];

/** Shown when the choice is locked because the map has a published version. */
export const KIND_LOCKED_MESSAGE = 'This map has been published, so its kind is fixed. Clone this map to change its kind.';

/** Anything but "knowledge" is action, so a missing or unknown value never blocks a map. */
export function normalizeKind(value: unknown): MapKind {
  return value === 'knowledge' ? 'knowledge' : 'action';
}

/**
 * The older COP-4 label said "insight" (read) or "runnable" (plan and run). Action / Knowledge is now the
 * one kind, so those words map onto it: insight = knowledge, runnable = action. Returns null when there
 * is no kind word to show (empty or unknown), so a label with no kind shows no chip.
 */
export function legacyKindToKind(word: unknown): MapKind | null {
  if (word === 'knowledge' || word === 'insight') return 'knowledge';
  if (word === 'action' || word === 'runnable') return 'action';
  return null;
}

/** A line near the Publish button. Only a knowledge map needs one. */
export function publishNote(kind: MapKind): string | null {
  return kind === 'knowledge' ? 'Publishing signs this off: the AI may read it and follow it.' : null;
}

interface StageLike {
  id: string;
  key?: string | null;
  label?: string | null;
  stageGoal?: string | null;
}

interface CellLike {
  stageId: string;
  lensId?: string;
  content?: string | null;
}

/**
 * The inputs for a knowledge map's checklist: for each stage, its goal plus the text of every cell
 * on that stage, in any row. Mirrors the server gate (pub/evaluate_gate), which counts the stage goal
 * or any cell's text.
 */
export function knowledgeStagesFromMap(stages: readonly StageLike[], cells: readonly CellLike[]): KnowledgeStageInput[] {
  return stages.map((stage) => ({
    key: stage.key ?? stage.id,
    label: stage.label ?? null,
    texts: [stage.stageGoal ?? null, ...cells.filter((c) => c.stageId === stage.id).map((c) => c.content ?? null)],
  }));
}

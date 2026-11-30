/**
 * COMM-1 story 08 - how a notification ends. Pure. App twin of functions/communication/close_decision.xs,
 * escalation_targets.xs and ack_outcome.xs; closeFixtures.json holds the table both twins are tested against.
 *
 *   acted      the record shows the action the rule asked for (by anyone: closing is by event, not by person)
 *   cancelled  the event that caused the notice was undone
 *   (acted wins when one event is both)
 */

const ACTED: Record<string, readonly string[]> = {
  resolve_block: ['unblocked', 'completed', 'skipped'],
  start_step: ['started', 'completed', 'skipped'],
  // No separate "decision" event exists yet: the exception is decided when its parent step moves on.
  decide_exception: ['unblocked', 'completed', 'skipped'],
  review: [],
  acknowledge: [],
};

const CANCELLED: Record<string, readonly string[]> = {
  'step.blocked': ['unblocked', 'completed', 'skipped'],
  'step.completed': ['reopened'],
  'step.skipped': ['reopened'],
  'step.reopened': ['completed', 'skipped'],
  'step.not_started_by_due': ['started', 'completed', 'skipped'],
  'step.running_long': ['completed', 'skipped'],
  'exception.raised': [],
};

export type CloseOutcome = 'acted' | 'cancelled' | '';

/** What a step event on the notice's own step does to it. "" = nothing. */
export function closeDecision(expectedAction: string, trigger: string, eventType: string): CloseOutcome {
  if ((ACTED[expectedAction] ?? []).includes(eventType)) return 'acted';
  if ((CANCELLED[trigger] ?? []).includes(eventType)) return 'cancelled';
  return '';
}

export interface EscalationResult {
  next_level: number;
  people: number[];
  nobody_acted: boolean;
}

/**
 * Who is told next when a notice passes its deadline. Levels are fixed: 1 = the plan's admins, 2 = the fallback
 * person. Anyone already told in this chain (the original recipient included) is skipped. No admins left goes
 * straight to level 2. Nobody left, or level 2 already passed, = "nobody acted": no further message.
 */
export function escalationTargets(level: number, admins: number[], fallback: number, told: number[]): EscalationResult {
  const toldSet = new Set(told);
  if (level <= 0) {
    const people = [...new Set(admins.filter((a) => a > 0 && !toldSet.has(a)))];
    if (people.length > 0) return {next_level: 1, people, nobody_acted: false};
  }
  if (level <= 1 && fallback > 0 && !toldSet.has(fallback)) return {next_level: 2, people: [fallback], nobody_acted: false};
  return {next_level: level, people: [], nobody_acted: true};
}

export type AckOutcome = 'acknowledged' | 'extended' | 'no_change' | 'already_closed';

/** "Got it": closes an acknowledge / review notice; on any other action it extends the deadline once. */
export function ackOutcome(expectedAction: string, state: string, extended: boolean): AckOutcome {
  if (state !== 'open' && state !== 'escalated') return 'already_closed';
  if (expectedAction === 'acknowledge' || expectedAction === 'review') return 'acknowledged';
  return extended ? 'no_change' : 'extended';
}

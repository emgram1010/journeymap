/**
 * COMM-1 story 02 - the rule catalog: every list a rule may choose from, and its size limits.
 * App twin of functions/communication/rule_catalog.xs. A test (ruleValidation.test.ts, UT-COMM-02-C)
 * reads the backend file and fails if the two differ, in the same spirit as the error catalog.
 *
 * Nothing here names a channel or a vendor. Audiences are written relative to the step (README F-7):
 * the plan supplies the person. `ai_manager` is NOT listed: agents are parked (decision D-3, idea map 388).
 */
export const KINDS = ['push', 'fyi'] as const;

export const TRIGGERS = [
  'step.blocked',
  'step.completed',
  'step.skipped',
  'step.reopened',
  'step.not_started_by_due',
  'step.running_long',
  'exception.raised',
] as const;

export const AUDIENCES = ['step_performer', 'next_step_performer', 'previous_step_performer', 'plan_admins'] as const;

/**
 * TEAM-1 story 03 - a rule may also name a TEAM: `team:<key>`, where key is the team's fixed id (Settings > Teams).
 * Not part of AUDIENCES on purpose: that list is the fixed, catalogued set; a team key is the account's own data.
 * The validator only checks the shape; whether the team exists and is active is checked at Publish version
 * (gate_findings) and again at match time (a missing or archived team tells nobody, so the fallback is used).
 */
export const TEAM_AUDIENCE_PREFIX = 'team:';
const TEAM_AUDIENCE_PATTERN = /^team:[a-z0-9][a-z0-9-]{0,29}$/;
export const isTeamAudience = (a: string): boolean => TEAM_AUDIENCE_PATTERN.test(a);
export const teamAudience = (key: string): string => `${TEAM_AUDIENCE_PREFIX}${key}`;
export const teamKeyOf = (a: string): string => (isTeamAudience(a) ? a.slice(TEAM_AUDIENCE_PREFIX.length) : '');

export const ACTIONS = ['resolve_block', 'start_step', 'decide_exception', 'review', 'acknowledge'] as const;

export const URGENCIES = ['now', 'today', 'this_week'] as const;

/** EXC-1's one list, the same four values as activity_log.reason_code. Only `exception.raised` takes one. */
export const REASON_CODES = ['waiting_on_someone', 'missing_information', 'something_went_wrong', 'other'] as const;

/** The only placeholders a message may use. They fill ids and counts, never a customer's details. */
export const PLACEHOLDERS = ['{job}', '{step}', '{item_count}', '{reason}', '{link}'] as const;

export const LIMITS = {message: 280, perStage: 10, perMap: 100, topic: 40} as const;

export type Kind = (typeof KINDS)[number];
export type Trigger = (typeof TRIGGERS)[number];
export type Audience = (typeof AUDIENCES)[number];
export type ExpectedAction = (typeof ACTIONS)[number];
export type Urgency = (typeof URGENCIES)[number];
export type ReasonCode = (typeof REASON_CODES)[number];

const TRIGGER_LABELS: Record<string, string> = {
  'step.blocked': 'blocked',
  'step.completed': 'step done',
  'step.skipped': 'skipped',
  'step.reopened': 'reopened',
  'step.not_started_by_due': 'not started by its due time',
  'step.running_long': 'running long',
  'exception.raised': 'an exception is raised',
};

const AUDIENCE_LABELS: Record<string, string> = {
  step_performer: 'the person on the step',
  next_step_performer: 'the next person',
  previous_step_performer: 'the previous person',
  plan_admins: 'plan admins',
};

const ACTION_LABELS: Record<string, string> = {
  resolve_block: 'resolve',
  start_step: 'start',
  decide_exception: 'decide',
  review: 'review',
  acknowledge: 'acknowledge',
};

const URGENCY_LABELS: Record<string, string> = {now: 'now', today: 'today', this_week: 'this week'};

export const triggerLabel = (t: string): string => TRIGGER_LABELS[t] ?? '…';
/** `teamLabels` maps a team key to its name, when the caller has it; otherwise the key is shown. */
export const audienceLabel = (a: string, teamLabels?: Record<string, string>): string => {
  if (isTeamAudience(a)) {
    const key = teamKeyOf(a);
    return `the ${teamLabels?.[key] ?? key} team`;
  }
  return AUDIENCE_LABELS[a] ?? '…';
};
export const actionLabel = (a: string): string => ACTION_LABELS[a] ?? '…';
export const urgencyLabel = (u: string): string => URGENCY_LABELS[u] ?? '…';
export const reasonLabel = (r: string): string => r.replace(/_/g, ' ');

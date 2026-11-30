/**
 * COMM-1 story 05 - the matcher's decisions, as pure functions. App twin of
 * functions/communication/select_rules.xs and pick_recipients.xs; matchFixtures.json holds the golden
 * cases both twins run. The backend matcher (communication/match_event) is the real thing: it reads the
 * pinned version, resolves people and writes notifications. This file exists so the rules of that
 * decision can be tested without a database, and so story 09's "why not?" screen can explain one.
 *
 * Reason codes (SUPPORT.md): R-02 no rule covers it, R-03 only a newer version has it, R-04 FYI only,
 * R-05 nobody on the step (fallback person told), R-12 the only person was the one who caused it,
 * R-14 the rule names the next/previous step and this job has none.
 */
import type {Policy} from './policyRules';

export interface MatchRule {
  rule_key: string;
  stage_key: string;
  kind: string;
  trigger: string;
  reason_code: string;
  audience: string;
  expected_action: string;
  urgency: string;
  topic: string;
  message: string;
}

const EVENT_TRIGGERS: Record<string, string> = {
  blocked: 'step.blocked',
  completed: 'step.completed',
  skipped: 'step.skipped',
  reopened: 'step.reopened',
};

/** The rule trigger a step event fires. Events that are not triggers (started, unblocked, note) give "". */
export function triggerForEvent(eventType: string): string {
  return EVENT_TRIGGERS[eventType] ?? '';
}

function covers(rule: MatchRule, stageKey: string, trigger: string, reasonCode: string): boolean {
  if (rule.stage_key !== stageKey || rule.trigger !== trigger) return false;
  // The reason filter applies to exceptions only; an empty filter means any reason.
  if (trigger === 'exception.raised' && rule.reason_code !== '' && rule.reason_code !== reasonCode) return false;
  return true;
}

export interface SelectResult {
  push: MatchRule[];
  fyi: MatchRule[];
  /** "" when at least one push rule matched; otherwise why nobody is told. */
  reason: string;
}

/** Which rules of the PINNED version cover this event. `newerRules` is only used to tell R-02 from R-03. */
export function selectRules(args: {rules: MatchRule[]; newerRules: MatchRule[]; stageKey: string; trigger: string; reasonCode: string}): SelectResult {
  const hits = args.rules
    .filter((r) => covers(r, args.stageKey, args.trigger, args.reasonCode))
    .sort((a, b) => (a.rule_key < b.rule_key ? -1 : a.rule_key > b.rule_key ? 1 : 0));
  const push = hits.filter((r) => r.kind === 'push');
  const fyi = hits.filter((r) => r.kind === 'fyi');
  let reason = '';
  if (push.length === 0) {
    if (fyi.length > 0) reason = 'R-04';
    else if (args.newerRules.some((r) => covers(r, args.stageKey, args.trigger, args.reasonCode))) reason = 'R-03';
    else reason = 'R-02';
  }
  return {push, fyi, reason};
}

export interface Recipient {
  user_id: number;
  no_owner: boolean;
}

/**
 * The people a rule's audience resolved to, minus the person who caused the event. Nobody at all means
 * the step has no owner: the fallback person is told, marked "no owner" (R-05), even if they caused it.
 * The actor being the ONLY person means nobody is told (R-12): you never get a message about your own tap.
 */
export function pickRecipients(people: number[], actorUserId: number, fallbackUserId: number, noTarget = false): {recipients: Recipient[]; reason: string} {
  // No next/previous step on this job (last / first stage) is not "nobody on the step": nobody is told (R-14).
  if (noTarget) return {recipients: [], reason: 'R-14'};
  const real = [...new Set(people.filter((p) => p > 0))];
  if (real.length === 0) {
    return fallbackUserId > 0
      ? {recipients: [{user_id: fallbackUserId, no_owner: true}], reason: 'R-05'}
      : {recipients: [], reason: 'R-05'};
  }
  const others = real.filter((p) => p !== actorUserId);
  if (others.length === 0) return {recipients: [], reason: 'R-12'};
  return {recipients: others.map((user_id) => ({user_id, no_owner: false})), reason: ''};
}

/** The stage before or after this one in the job's stage order; "" when there is none. */
export function neighbourStage(order: string[], stageKey: string, dir: 'next' | 'previous'): string {
  const i = order.indexOf(stageKey);
  if (i < 0) return '';
  const j = dir === 'next' ? i + 1 : i - 1;
  return j >= 0 && j < order.length ? order[j] : '';
}

/** Deadline = opened + the policy's limit for the urgency. Stamped once, when the notification opens. */
export function deadlineAt(openedAtMs: number, urgency: string, policy: Policy): number {
  const minutes =
    urgency === 'now' ? policy.limit_now_minutes : urgency === 'this_week' ? policy.limit_week_minutes : policy.limit_today_minutes;
  return openedAtMs + minutes * 60_000;
}

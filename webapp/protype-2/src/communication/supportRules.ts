/**
 * COMM-1 story 09 - the support side of communication: the reason catalog (plain words, who fixes it, the fix),
 * the "worker stopped" rule, and the redaction allow-lists. The twin of functions/communication/reason_catalog.xs
 * and functions/communication/health_panel.xs; supportRules.test.ts checks the codes agree with SUPPORT.md.
 */

export interface ReasonEntry {
  code: string;
  plain: string;
  who: string;
  fix: string;
}

/** The fourteen reason codes (the "eleven" of the story grew to fourteen; SUPPORT.md section 3 is the source). */
export const REASONS: ReasonEntry[] = [
  {code: 'R-01', plain: 'Communication is switched off for this account.', who: 'Admin', fix: 'Settings > Channels > switch on.'},
  {code: 'R-02', plain: 'No rule on this stage covers what happened.', who: 'Map owner', fix: 'Add a rule to the Communication row, then Publish version.'},
  {code: 'R-03', plain: 'A rule exists, but this job is pinned to an older version that does not have it.', who: 'Nobody (by design)', fix: 'New jobs get the rule. Running jobs keep their version.'},
  {code: 'R-04', plain: 'The rule is an FYI. FYI rules go to the report, never to a person.', who: 'Map owner', fix: 'Change it to a push rule with an expected action, if someone must act.'},
  {code: 'R-05', plain: 'Nobody the rule names was available (nobody on the step, or the team it names is empty or archived), so it went to the fallback person.', who: 'Planner or an admin', fix: 'Assign the step, or add people to the team in Settings > Teams. Check the fallback person received it.'},
  {code: 'R-06', plain: 'The person has no address on any connected pipe. They got the in-app notice only.', who: 'Admin', fix: 'Settings > Channels > People > add their address.'},
  {code: 'R-07', plain: 'It was held for quiet hours.', who: 'Nobody, or admin', fix: 'Wait, or change quiet hours. Now-urgency is never held.'},
  {code: 'R-08', plain: 'The same event was already notified. This repeat was dropped on purpose.', who: 'Nobody', fix: 'Open the first notification.'},
  {code: 'R-09', plain: 'The pipe refused or failed. The in-app notice was still delivered.', who: 'Admin', fix: 'Reconnect the pipe; press Try again on the Health page.'},
  {code: 'R-10', plain: 'It was delivered. The person did not act or acknowledge, and it escalated.', who: 'The person, their manager', fix: 'A people matter, not a system fault.'},
  {code: 'R-11', plain: "The person's hourly cap was reached. It is waiting in their in-app list.", who: 'Admin', fix: 'Raise the cap, or cut noisy rules.'},
  {code: 'R-12', plain: 'The only person the rule names is the one who caused the event. Nobody is told about their own action.', who: 'Nobody (by design)', fix: 'Nothing to fix. Use a different audience if someone else must know.'},
  {code: 'R-13', plain: 'The job was never published to a live day, so nothing about it is matched.', who: 'Planner', fix: 'Publish the plan to live.'},
  {code: 'R-14', plain: 'The rule names the next or previous step, and this job has none there.', who: 'Map owner', fix: 'Point the rule at another person, or move it to a stage that has a next / previous step.'},
];

/** Words the trace also uses for a notification's own life (not "why nobody was told", but "what happened next"). */
export const LIFE_WORDS: Record<string, string> = {
  matched: 'A notice was opened for this person.',
  acted: 'Someone did what the notice asked for. It is closed.',
  acknowledged: 'The person pressed Got it. It is closed.',
  extended: 'The person pressed Got it on an action notice: seen, not done yet. The deadline moved once.',
  escalated: 'Nobody acted before the deadline, so the next person was told.',
  nobody_acted: 'Nobody acted, all the way to the top of the chain.',
  cancelled: 'The event behind it was undone, so the notice was cancelled.',
  expired: 'The job closed, so the notice expired.',
};

export const WORKER_STOPPED_AFTER_MINUTES = 10;

export type WorkerState = 'never' | 'ok' | 'stopped';

/** The panel's first line: green while the worker's heartbeat is fresh, red after 10 minutes. */
export function workerState(lastRunMs: number, nowMs: number): {state: WorkerState; ageMinutes: number; text: string} {
  if (!lastRunMs || lastRunMs <= 0) return {state: 'never', ageMinutes: -1, text: 'The communication worker has never run.'};
  const ageMinutes = Math.max(0, Math.floor((nowMs - lastRunMs) / 60000));
  if (ageMinutes >= WORKER_STOPPED_AFTER_MINUTES) {
    return {state: 'stopped', ageMinutes, text: `Communication worker stopped: last ran ${ageMinutes} minutes ago.`};
  }
  const when = ageMinutes === 0 ? 'less than a minute ago' : `${ageMinutes} minute${ageMinutes === 1 ? '' : 's'} ago`;
  return {state: 'ok', ageMinutes, text: `Communication worker last ran ${when}.`};
}

export const NO_EVENT_TEXT = 'No event was recorded for this step. Check Execution, then Health for a failed event.';

export function reasonFor(code: string): {plain: string; who: string; fix: string} {
  const r = REASONS.find((x) => x.code === code);
  if (r) return {plain: r.plain, who: r.who, fix: r.fix};
  const life = LIFE_WORDS[code];
  return {plain: life ?? 'Unknown reason.', who: '', fix: ''};
}

/** The fields a trace line may carry to the AI tool or the diagnostic bundle. Ids and codes only. */
export const TRACE_FIELDS_ALLOWED = ['id', 'at', 'reason', 'notification_id', 'work_item_id', 'work_task_id', 'stage_key', 'rule_key', 'trigger', 'recipient_user_id'];

/** Fields that must never appear in a bundle or the AI tool's answer. */
export const FORBIDDEN_BUNDLE_FIELDS = ['address', 'message', 'body', 'title', 'name', 'email', 'key', 'secret', 'token', 'destination'];

export function bundleHasForbidden(value: unknown): string[] {
  const found: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const [k, inner] of Object.entries(v as Record<string, unknown>)) {
        if (FORBIDDEN_BUNDLE_FIELDS.includes(k.toLowerCase())) found.push(k);
        walk(inner);
      }
    }
  };
  walk(value);
  return found;
}

export interface TraceRow {
  id: number;
  created_at: number;
  reason: string;
  detail?: string;
}

/** One line of the answer: the reason in plain words, with its detail in brackets when the pipe or step has one. */
export function lineText(reason: string, detail: string): string {
  const {plain} = reasonFor(reason);
  return detail ? `${plain} (${detail})` : plain;
}

/** TEAM-1 story 04 - the line under a "Why not?" answer when a person was given: which teams they are in now. */
export function personTeamsText(teams: readonly string[]): string {
  if (teams.length === 0) return 'Not in any team now. A rule that names a team does not reach them.';
  return `In teams now: ${teams.join(', ')}. A rule that names another team does not reach them.`;
}

/**
 * COMM-1 story 02 - rule validation. App twin of functions/communication/validate_rule.xs and
 * functions/communication/validate_cell_rules.xs. The SERVER is the real gate (it re-checks everything);
 * this exists so the editor can show the friendly message at once and keep the user's typing, and so
 * the rule can be unit-tested without a live backend. ruleFixtures.json holds the golden cases both
 * twins must agree on.
 *
 * Check order, first error wins (the backend runs the same order):
 *   kind, trigger, reason_code, audience, expected_action, urgency, topic, message
 */
import {
  ACTIONS,
  AUDIENCES,
  KINDS,
  LIMITS,
  PLACEHOLDERS,
  REASON_CODES,
  TRIGGERS,
  URGENCIES,
  actionLabel,
  audienceLabel,
  isTeamAudience,
  reasonLabel,
  triggerLabel,
  urgencyLabel,
} from './ruleCatalog';

export interface CommRule {
  rule_key: string;
  kind: string;
  trigger: string;
  reason_code: string;
  audience: string;
  expected_action: string;
  urgency: string;
  topic: string;
  message: string;
}

export interface ValidateRuleResult {
  ok: boolean;
  code: string;
  field: string;
  message: string;
  rule: CommRule | null;
}

export interface ValidateCellRulesResult {
  ok: boolean;
  code: string;
  field: string;
  message: string;
  /** Position of the rule that failed, or -1 when the problem is about the list as a whole. */
  index: number;
  rules: CommRule[];
}

const TOPIC_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const HTML_TAG = /<[a-zA-Z][^>]*>/;
/** Plain substring checks, not a regex: the backend cannot hold a regex with alternation (a pipe inside a
 * string literal breaks the XanoScript parser), and the two twins must give the same answer. */
const ADDRESS_PARTS = ['.com', '.net', '.org', '.io', '.app', '.dev', '.biz', '.info'];

/** Fixture helper: {"repeat": ["x", 281]} means 281 x's. Anything else is returned as it is. */
export function expandFixtureValue(v: unknown): unknown {
  if (v && typeof v === 'object' && 'repeat' in (v as Record<string, unknown>)) {
    const [ch, n] = (v as {repeat: [string, number]}).repeat;
    return ch.repeat(n);
  }
  return v;
}

/** Read any runtime value as trimmed text. Never throws; a number or object becomes text that no list contains. */
function text(v: unknown): string {
  if (v == null) return '';
  return String(v).trim();
}

function fail(code: string, field: string, message: string): ValidateRuleResult {
  return {ok: false, code, field, message, rule: null};
}

const oneOf = (v: string, list: readonly string[]): boolean => list.includes(v);

function messageProblem(message: string): {code: string; text: string} | null {
  if (message.length > LIMITS.message) {
    return {code: 'E-COMM-004', text: `Keep the message to ${LIMITS.message} characters or fewer. (E-COMM-004)`};
  }
  let leftover = message;
  for (const p of PLACEHOLDERS) leftover = leftover.split(p).join('');
  if (leftover.includes('{') || leftover.includes('}')) {
    return {code: 'E-COMM-004', text: 'Use only these placeholders: {job}, {step}, {item_count}, {reason}, {link}. (E-COMM-004)'};
  }
  const lower = message.toLowerCase();
  if (
    message.includes('#') ||
    message.includes('@') ||
    lower.includes('://') ||
    lower.includes('www.') ||
    ADDRESS_PARTS.some((part) => lower.includes(part)) ||
    HTML_TAG.test(message)
  ) {
    return {code: 'E-COMM-014', text: 'Leave out web addresses, @mentions, channel names and formatting. The link is added for you. (E-COMM-014)'};
  }
  return null;
}

export function validateRule(input: unknown): ValidateRuleResult {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const ruleKey = text(raw.rule_key);
  const kind = text(raw.kind);
  const trigger = text(raw.trigger);
  const reasonCode = text(raw.reason_code);
  let audience = text(raw.audience);
  let action = text(raw.expected_action);
  let urgency = text(raw.urgency);
  const topic = text(raw.topic).toLowerCase();
  const message = text(raw.message);

  if (!oneOf(kind, KINDS)) {
    return fail('E-COMM-013', 'kind', 'Pick Push or FYI for the kind. (E-COMM-013)');
  }
  if (!oneOf(trigger, TRIGGERS)) {
    return fail('E-COMM-002', 'trigger', 'Pick what should start this rule. (E-COMM-002)');
  }
  if (reasonCode !== '' && (trigger !== 'exception.raised' || !oneOf(reasonCode, REASON_CODES))) {
    return fail('E-COMM-013', 'reason_code', 'A reason can only be chosen for an exception, from the list. (E-COMM-013)');
  }

  if (kind === 'push') {
    if (!oneOf(audience, AUDIENCES) && !isTeamAudience(audience)) {
      return fail('E-COMM-003', 'audience', 'Pick who should be told. (E-COMM-003)');
    }
    if (action === '') {
      return fail('E-COMM-001', 'expected_action', 'Say what the person should do, or make this an FYI. (E-COMM-001)');
    }
    if (!oneOf(action, ACTIONS)) {
      return fail('E-COMM-013', 'expected_action', 'Pick what the person should do from the list. (E-COMM-013)');
    }
    if (!oneOf(urgency, URGENCIES)) {
      return fail('E-COMM-013', 'urgency', 'Pick how urgent this is. (E-COMM-013)');
    }
  } else {
    // An FYI never tells anyone and asks for nothing: it can only feed a report.
    audience = '';
    action = '';
    urgency = '';
  }

  if (topic !== '' && !TOPIC_PATTERN.test(topic)) {
    return fail('E-COMM-013', 'topic', 'Use a short topic id with letters, numbers and hyphens, or leave it empty. (E-COMM-013)');
  }

  if (message === '' && kind === 'push') {
    return fail('E-COMM-004', 'message', 'Write the message people will see. (E-COMM-004)');
  }
  if (message !== '') {
    const problem = messageProblem(message);
    if (problem) return fail(problem.code, 'message', problem.text);
  }

  const rule: CommRule = {
    rule_key: ruleKey,
    kind,
    trigger,
    reason_code: reasonCode,
    audience,
    expected_action: action,
    urgency,
    topic,
    message,
  };
  return {ok: true, code: '', field: '', message: '', rule};
}

export function validateCellRules(input: {
  rules: unknown;
  /** Keys of the rules this cell holds right now (saved on the server). */
  existingKeys: readonly string[];
  /** How many rules the OTHER Communication cells of this map hold. */
  otherMapRuleCount: number;
}): ValidateCellRulesResult {
  const bad = (code: string, field: string, message: string, index = -1): ValidateCellRulesResult => ({
    ok: false,
    code,
    field,
    message,
    index,
    rules: [],
  });

  if (!Array.isArray(input.rules)) {
    return bad('E-COMM-013', 'rules', 'The rules must be sent as a list. (E-COMM-013)');
  }
  const list = input.rules as unknown[];
  if (list.length > LIMITS.perStage) {
    return bad('E-COMM-006', 'rules', `A stage can hold at most ${LIMITS.perStage} rules. Remove one first. (E-COMM-006)`);
  }
  if (input.otherMapRuleCount + list.length > LIMITS.perMap) {
    return bad('E-COMM-015', 'rules', `A map can hold at most ${LIMITS.perMap} rules in all. Remove one first. (E-COMM-015)`);
  }

  const normalized: CommRule[] = [];
  for (let i = 0; i < list.length; i++) {
    const r = validateRule(list[i]);
    if (!r.ok) return bad(r.code, r.field, r.message, i);
    normalized.push(r.rule as CommRule);
  }

  const held = new Set(input.existingKeys);
  const seen = new Set<string>();
  for (const r of normalized) {
    if (r.rule_key === '') continue;
    if (!held.has(r.rule_key) || seen.has(r.rule_key)) {
      return bad('E-COMM-005', 'rule_key', 'That rule changed since you opened it. Reload the cell and try again. (E-COMM-005)');
    }
    seen.add(r.rule_key);
  }

  return {ok: true, code: '', field: '', message: '', index: -1, rules: normalized};
}

/** One line a person reads in the cell: "When blocked → tell plan admins → resolve (now)". */
export function describeRule(rule: CommRule): string {
  const reason = rule.reason_code ? ` (${reasonLabel(rule.reason_code)})` : '';
  if (rule.kind === 'fyi') return `FYI: ${triggerLabel(rule.trigger)}${reason} → report only`;
  return `When ${triggerLabel(rule.trigger)}${reason} → tell ${audienceLabel(rule.audience)} → ${actionLabel(rule.expected_action)} (${urgencyLabel(rule.urgency)})`;
}

const PREVIEW_VALUES: Record<string, string> = {
  '{job}': 'Order 1042',
  '{step}': 'Triage',
  '{item_count}': '3',
  '{reason}': 'waiting on someone',
  '{link}': '(link to the step)',
};

/** What a person will see, with example values (never real customer details). */
export function previewMessage(message: string): string {
  let out = message;
  for (const [token, value] of Object.entries(PREVIEW_VALUES)) out = out.split(token).join(value);
  return out;
}

// ── the editor's local draft: nothing is saved until the owner presses Save ───────────────────────────

export function addDraftRule(rules: readonly CommRule[]): CommRule[] {
  return [
    ...rules,
    {
      rule_key: '',
      kind: 'push',
      trigger: 'step.blocked',
      reason_code: '',
      audience: 'plan_admins',
      expected_action: 'resolve_block',
      urgency: 'now',
      topic: '',
      message: '',
    },
  ];
}

export function updateDraftRule(rules: readonly CommRule[], index: number, patch: Partial<CommRule>): CommRule[] {
  return rules.map((r, i) => {
    if (i !== index) return r;
    const next: CommRule = {...r, ...patch};
    if (patch.kind === 'fyi') {
      next.audience = '';
      next.expected_action = '';
      next.urgency = '';
    }
    if (patch.trigger !== undefined && patch.trigger !== 'exception.raised') next.reason_code = '';
    return next;
  });
}

export function removeDraftRule(rules: readonly CommRule[], index: number): CommRule[] {
  return rules.filter((_, i) => i !== index);
}

/** True when the draft differs from what the server last confirmed (same idea as itemsCellDraftChanged). */
export function draftChanged(saved: readonly CommRule[], draft: readonly CommRule[]): boolean {
  return JSON.stringify(saved) !== JSON.stringify(draft);
}

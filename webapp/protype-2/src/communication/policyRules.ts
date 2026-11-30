/**
 * COMM-1 story 04 - policies. App twin of functions/communication/policy_for.xs, validate_policy.xs and
 * is_quiet.xs. The SERVER is the real gate; this lets the settings page show the friendly message at once
 * and keep the admin's typing, and lets the rules be unit-tested without a backend. policyFixtures.json
 * holds the golden cases both twins must agree on.
 *
 * Check order, first error wins (the backend runs the same order):
 *   each field's own range (limits, quiet times, time zone, hourly cap), then now <= today <= week,
 *   then "on needs a fallback person".
 */

export const POLICY_DEFAULTS = {
  enabled: false,
  fallback_user_id: 0,
  limit_now_minutes: 15,
  limit_today_minutes: 240,
  limit_week_minutes: 2880,
  quiet_from: '21:00',
  quiet_to: '07:00',
  timezone: 'UTC',
  hourly_cap: 12,
} as const;

export const POLICY_LIMITS = {
  minMinutes: 5,
  maxMinutes: 14 * 24 * 60,
  minCap: 1,
  maxCap: 100,
} as const;

export interface PolicyRow {
  enabled?: boolean;
  fallback_user_id?: number;
  limit_now_minutes?: number;
  limit_today_minutes?: number;
  limit_week_minutes?: number;
  quiet_from?: string;
  quiet_to?: string;
  timezone?: string;
  hourly_cap?: number;
}

export type PolicyPatch = PolicyRow;

export interface Policy {
  enabled: boolean;
  fallback_user_id: number;
  limit_now_minutes: number;
  limit_today_minutes: number;
  limit_week_minutes: number;
  quiet_from: string;
  quiet_to: string;
  timezone: string;
  hourly_cap: number;
  /** True until an admin sets the account's time zone: the page shows a warning. */
  timezone_is_default: boolean;
}

export interface PolicyChange {
  field: string;
  before: unknown;
  after: unknown;
}

export interface PolicyResult {
  ok: boolean;
  code: string;
  field: string;
  message: string;
  merged: Policy;
  changes: PolicyChange[];
}

/** A number column that was never set is 0 and a text column is "": both mean "not set" (CLAUDE.md). */
function numOr(v: number | undefined | null, fallback: number): number {
  return typeof v === 'number' && v !== 0 ? v : fallback;
}

function textOr(v: string | undefined | null, fallback: string): string {
  return typeof v === 'string' && v !== '' ? v : fallback;
}

/** The one reader: settings with defaults filled in. A fresh object every call. */
export function policyFor(row: PolicyRow | null | undefined): Policy {
  const r = row ?? {};
  const tz = textOr(r.timezone, '');
  return {
    enabled: r.enabled === true,
    fallback_user_id: typeof r.fallback_user_id === 'number' ? r.fallback_user_id : 0,
    limit_now_minutes: numOr(r.limit_now_minutes, POLICY_DEFAULTS.limit_now_minutes),
    limit_today_minutes: numOr(r.limit_today_minutes, POLICY_DEFAULTS.limit_today_minutes),
    limit_week_minutes: numOr(r.limit_week_minutes, POLICY_DEFAULTS.limit_week_minutes),
    quiet_from: textOr(r.quiet_from, POLICY_DEFAULTS.quiet_from),
    quiet_to: textOr(r.quiet_to, POLICY_DEFAULTS.quiet_to),
    timezone: tz === '' ? POLICY_DEFAULTS.timezone : tz,
    hourly_cap: numOr(r.hourly_cap, POLICY_DEFAULTS.hourly_cap),
    timezone_is_default: tz === '',
  };
}

function validTime(t: unknown): boolean {
  return typeof t === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t);
}

/** The supported time zones: the page offers exactly these, and the backend (validate_policy) holds the same list. */
export const TIME_ZONES = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Toronto', 'America/Vancouver', 'America/Mexico_City', 'America/Bogota', 'America/Lima', 'America/Sao_Paulo', 'America/Argentina/Buenos_Aires', 'America/Santiago', 'Europe/London', 'Europe/Dublin', 'Europe/Lisbon', 'Europe/Madrid', 'Europe/Paris', 'Europe/Berlin', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Zurich', 'Europe/Stockholm', 'Europe/Athens', 'Europe/Helsinki', 'Europe/Istanbul', 'Europe/Moscow', 'Africa/Cairo', 'Africa/Lagos', 'Africa/Johannesburg', 'Africa/Nairobi', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Jakarta', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Manila', 'Asia/Tokyo', 'Asia/Seoul', 'Australia/Perth', 'Australia/Sydney', 'Australia/Melbourne', 'Pacific/Auckland'] as const;

function validZone(tz: string): boolean {
  return (TIME_ZONES as readonly string[]).includes(tz);
}

const FIELD_NAMES: Record<string, string> = {
  limit_now_minutes: 'The "now" time limit',
  limit_today_minutes: 'The "today" time limit',
  limit_week_minutes: 'The "this week" time limit',
  quiet_from: 'The quiet hours start',
  quiet_to: 'The quiet hours end',
  timezone: 'The time zone',
  hourly_cap: 'The hourly limit',
};

function fail(merged: Policy, code: string, field: string, friendly: string): PolicyResult {
  return {ok: false, code, field, message: `${friendly} (${code})`, merged, changes: []};
}

const PATCH_FIELDS = [
  'enabled',
  'fallback_user_id',
  'limit_now_minutes',
  'limit_today_minutes',
  'limit_week_minutes',
  'quiet_from',
  'quiet_to',
  'timezone',
  'hourly_cap',
] as const;

/** Merge a save onto what is stored (an omitted field keeps its old value) and check the result. */
export function validatePolicyPatch(current: PolicyRow | null | undefined, patch: PolicyPatch): PolicyResult {
  const before = policyFor(current);
  const merged: Policy = {...before};
  const m = merged as unknown as Record<string, unknown>;
  for (const f of PATCH_FIELDS) {
    const v = (patch as Record<string, unknown>)[f];
    if (v !== undefined) m[f] = v;
  }
  if (patch.timezone !== undefined) merged.timezone_is_default = false;

  for (const f of ['limit_now_minutes', 'limit_today_minutes', 'limit_week_minutes'] as const) {
    const v = merged[f];
    if (!Number.isInteger(v) || v < POLICY_LIMITS.minMinutes || v > POLICY_LIMITS.maxMinutes) {
      return fail(merged, 'E-COMM-018', f, `${FIELD_NAMES[f]} must be a whole number of minutes between 5 minutes and 14 days (20160 minutes).`);
    }
  }
  for (const f of ['quiet_from', 'quiet_to'] as const) {
    if (!validTime(merged[f])) {
      return fail(merged, 'E-COMM-018', f, `${FIELD_NAMES[f]} must be a time like 21:00.`);
    }
  }
  if (!validZone(merged.timezone)) {
    return fail(merged, 'E-COMM-018', 'timezone', 'That time zone is not one we know. Pick one from the list.');
  }
  if (!Number.isInteger(merged.hourly_cap) || merged.hourly_cap < POLICY_LIMITS.minCap || merged.hourly_cap > POLICY_LIMITS.maxCap) {
    return fail(merged, 'E-COMM-018', 'hourly_cap', `${FIELD_NAMES.hourly_cap} must be a whole number between 1 and 100.`);
  }
  if (merged.limit_now_minutes > merged.limit_today_minutes) {
    return fail(merged, 'E-COMM-018', 'limit_now_minutes', 'The "now" limit cannot be longer than the "today" limit.');
  }
  if (merged.limit_today_minutes > merged.limit_week_minutes) {
    return fail(merged, 'E-COMM-018', 'limit_today_minutes', 'The "today" limit cannot be longer than the "this week" limit.');
  }
  if (merged.enabled && !(merged.fallback_user_id > 0)) {
    return fail(merged, 'E-COMM-011', 'fallback_user_id', 'Choose who is told when nobody else can be.');
  }

  const changes: PolicyChange[] = [];
  for (const f of PATCH_FIELDS) {
    if ((patch as Record<string, unknown>)[f] === undefined) continue;
    const b = (before as unknown as Record<string, unknown>)[f];
    const a = m[f];
    if (b !== a) changes.push({field: f, before: b, after: a});
  }
  return {ok: true, code: '', field: '', message: '', merged, changes};
}

function minutesOf(t: string): number {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
}

/** Local minutes since midnight in `tz` at `nowMs`. The daylight-saving shifts come from the time-zone database. */
export function localMinutes(nowMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(nowMs));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const mi = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return h * 60 + mi;
}

/**
 * Is `nowMs` inside quiet hours? Start is inclusive, end is exclusive. A window that crosses midnight
 * (21:00 to 07:00) is handled. "now" urgency is never held. from == to means no quiet hours.
 */
export function isQuiet(nowMs: number, tz: string, from: string, to: string, urgency: string): boolean {
  if (urgency === 'now') return false;
  const f = minutesOf(from);
  const t = minutesOf(to);
  if (f === t) return false;
  const local = localMinutes(nowMs, tz);
  return f < t ? local >= f && local < t : local >= f || local < t;
}

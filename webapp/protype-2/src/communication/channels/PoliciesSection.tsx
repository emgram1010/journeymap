// COMM-1 stories 04 + 06 - the on/off switch, the fallback person, time limits, quiet hours, time zone and the
// hourly cap. Only the fields that CHANGED are sent (an omitted field keeps its stored value on the server).
// The same rules run here first (policyRules.ts) so the friendly message shows at once and the typing stays.
import {useEffect, useState} from 'react';
import {friendlyError} from '../../xano';
import {saveCommSettings, type CommPerson} from '../communicationApi';
import {TIME_ZONES, validatePolicyPatch, type Policy, type PolicyPatch} from '../policyRules';
import {Problem, Saved, Section, buttonClass, inputClass} from './Section';

export interface PolicyDraft {
  enabled: boolean;
  fallback: string;
  now: string;
  today: string;
  week: string;
  quietFrom: string;
  quietTo: string;
  timezone: string;
  cap: string;
}

export const toDraft = (p: Policy): PolicyDraft => ({
  enabled: p.enabled,
  fallback: p.fallback_user_id > 0 ? String(p.fallback_user_id) : '',
  now: String(p.limit_now_minutes),
  today: String(p.limit_today_minutes),
  week: String(p.limit_week_minutes),
  quietFrom: p.quiet_from,
  quietTo: p.quiet_to,
  timezone: p.timezone,
  cap: String(p.hourly_cap),
});

/** Only what changed, as the server expects it. Text that is not a number becomes NaN, which the check refuses by name. */
export function buildPatch(policy: Policy, d: PolicyDraft): PolicyPatch {
  const patch: PolicyPatch = {};
  const num = (s: string) => (s.trim() === '' ? Number.NaN : Number(s));
  if (d.enabled !== policy.enabled) patch.enabled = d.enabled;
  const fb = d.fallback === '' ? 0 : Number(d.fallback);
  if (fb !== policy.fallback_user_id) patch.fallback_user_id = fb;
  if (num(d.now) !== policy.limit_now_minutes) patch.limit_now_minutes = num(d.now);
  if (num(d.today) !== policy.limit_today_minutes) patch.limit_today_minutes = num(d.today);
  if (num(d.week) !== policy.limit_week_minutes) patch.limit_week_minutes = num(d.week);
  if (d.quietFrom !== policy.quiet_from) patch.quiet_from = d.quietFrom;
  if (d.quietTo !== policy.quiet_to) patch.quiet_to = d.quietTo;
  if (d.timezone !== policy.timezone) patch.timezone = d.timezone;
  if (num(d.cap) !== policy.hourly_cap) patch.hourly_cap = num(d.cap);
  return patch;
}

export default function PoliciesSection({policy, people, onSaved}: {policy: Policy; people: CommPerson[]; onSaved: (p: Policy) => void}) {
  const [draft, setDraft] = useState<PolicyDraft>(toDraft(policy));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  // A fresh load (or a save) replaces the form; a failed save never does, so the typing is kept.
  useEffect(() => setDraft(toDraft(policy)), [policy]);

  const set = <K extends keyof PolicyDraft>(key: K, value: PolicyDraft[K]) => {
    setDraft((d) => ({...d, [key]: value}));
    setSaved(null);
  };

  const save = async () => {
    setProblem(null);
    setSaved(null);
    const patch = buildPatch(policy, draft);
    if (Object.keys(patch).length === 0) {
      setSaved('Nothing to save: no setting was changed.');
      return;
    }
    const checked = validatePolicyPatch(policy, patch);
    if (!checked.ok) {
      setProblem(checked.message);
      return;
    }
    setSaving(true);
    try {
      const r = await saveCommSettings(patch);
      onSaved(r.policy);
      setSaved('Saved. Changed time limits apply to new notifications only; ones already open keep their deadline.');
    } catch (e) {
      setProblem(friendlyError(e, "We couldn't save these settings. Your changes are still here; try again."));
    } finally {
      setSaving(false);
    }
  };

  const limits = [
    ['now', 'Now', draft.now],
    ['today', 'Today', draft.today],
    ['week', 'This week', draft.week],
  ] as const;

  return (
    <Section
      title="Policies"
      hint="How fast people must respond, when not to disturb them, and who is told when nobody else can be."
      testId="comm-policies"
    >
      <label className="flex items-center gap-2 text-sm font-medium text-zinc-900">
        <input type="checkbox" checked={draft.enabled} onChange={(e) => set('enabled', e.target.checked)} />
        Communication is on for this account
      </label>
      <p className="-mt-2 text-xs text-zinc-500">Off by default. While it is off, nobody is notified and nothing is sent.</p>

      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-700" htmlFor="comm-fallback">
          Who is told when nobody else can be
        </label>
        <select id="comm-fallback" className={inputClass} value={draft.fallback} onChange={(e) => set('fallback', e.target.value)}>
          <option value="">Choose a person…</option>
          {people.map((p) => (
            <option key={p.user_id} value={p.user_id}>
              {p.name || p.email}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="mb-1 text-xs font-medium text-zinc-700">Time limits (minutes)</legend>
        {limits.map(([k, label, v]) => (
          <div key={k}>
            <label className="mb-1 block text-xs text-zinc-600" htmlFor={`comm-limit-${k}`}>
              {label}
            </label>
            <input id={`comm-limit-${k}`} inputMode="numeric" className={inputClass} value={v} onChange={(e) => set(k, e.target.value)} />
          </div>
        ))}
      </fieldset>
      <p className="-mt-2 text-xs text-zinc-500">
        From 5 minutes to 14 days (20160). Now must not be longer than today, and today not longer than this week.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700" htmlFor="comm-quiet-from">
            Quiet hours start
          </label>
          <input id="comm-quiet-from" type="time" className={inputClass} value={draft.quietFrom} onChange={(e) => set('quietFrom', e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700" htmlFor="comm-quiet-to">
            Quiet hours end
          </label>
          <input id="comm-quiet-to" type="time" className={inputClass} value={draft.quietTo} onChange={(e) => set('quietTo', e.target.value)} />
        </div>
      </div>
      <p className="-mt-2 text-xs text-zinc-500">"Today" and "this week" notices opened in quiet hours wait until they end. "Now" is never held.</p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700" htmlFor="comm-tz">
            Time zone
          </label>
          <select id="comm-tz" className={inputClass} value={draft.timezone} onChange={(e) => set('timezone', e.target.value)}>
            {TIME_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-700" htmlFor="comm-cap">
            Most pushes per person per hour
          </label>
          <input id="comm-cap" inputMode="numeric" className={inputClass} value={draft.cap} onChange={(e) => set('cap', e.target.value)} />
        </div>
      </div>
      {policy.timezone_is_default && (
        <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800" data-testid="comm-tz-warning">
          No time zone is set yet, so UTC is used. Pick yours so quiet hours land at the right time of day.
        </p>
      )}

      <Problem message={problem} />
      <Saved message={saved} />
      <button type="button" className={buttonClass} onClick={() => void save()} disabled={saving}>
        {saving ? 'Saving…' : 'Save policies'}
      </button>
    </Section>
  );
}

// COMM-1 story 02 (US-COMM-1-02) - The Communication cell editor: the rules of one stage, as one line
// each, with a small form to add or change one. Rendered in App.tsx's cell panel for a cell on the
// Communication row, in place of every generic editor.
//
// It sends nothing and decides nothing: it edits a DRAFT. Nothing is live until a person saves, and
// rules reach a published version only through Publish version (story 03).
//
// A REJECTED SAVE KEEPS THE TYPING (CLAUDE.md UI rule): the draft is local, the error stays on screen,
// and the draft is only reset when the CELL changes underneath us, never after our own failed save.
//
// TWO WAYS TO SAVE, ONE IMPLEMENTATION (the Items editor's lesson, 2026-10-25): this editor's own Save
// button and the panel's "Save & Close" both run `runSave`. App.tsx calls `saveIfChanged()` through the
// ref before it closes the panel, so a draft is never dropped silently.
//
// The server is always the real gate. The checks here (ruleValidation.ts) only show the friendly message
// at once. The map-wide limit of 100 is the server's: it can see the other cells.
import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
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
  teamAudience,
  triggerLabel,
  urgencyLabel,
} from './ruleCatalog';
import {
  addDraftRule,
  describeRule,
  draftChanged,
  previewMessage,
  removeDraftRule,
  updateDraftRule,
  validateCellRules,
  type CommRule,
} from './ruleValidation';
import {getTeams} from '../teams/teamsApi';

export interface CommunicationCellEditorProps {
  /** The rules the server last confirmed for this cell. */
  rules: CommRule[];
  disabled?: boolean;
  onSave: (rules: CommRule[]) => Promise<void>;
}

export interface CommunicationCellEditorHandle {
  /**
   * Commits the draft if it differs from what the server last confirmed. Returns false when the save was
   * refused, so the caller leaves the panel open with the typing and the message intact. Returns true when
   * there was nothing to save.
   */
  saveIfChanged: () => Promise<boolean>;
}

const selectClass = 'text-xs p-1.5 border border-zinc-200 rounded bg-white w-full disabled:opacity-50';

export const CommunicationCellEditor = forwardRef<CommunicationCellEditorHandle, CommunicationCellEditorProps>(
  function CommunicationCellEditor({rules, disabled, onSave}: CommunicationCellEditorProps, ref) {
    const [draft, setDraft] = useState<CommRule[]>(rules);
    const [openIndex, setOpenIndex] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [errorIndex, setErrorIndex] = useState<number>(-1);
    const [saving, setSaving] = useState(false);
    const errorRef = useRef<HTMLParagraphElement | null>(null);
    // TEAM-1 story 03: the account's active teams, so a rule can tell a team. Loading them needs an admin; if it
    // fails the list simply has no teams (a rule that already names one still shows it). The server checks again.
    const [teams, setTeams] = useState<Array<{key: string; label: string}>>([]);
    useEffect(() => {
      let live = true;
      getTeams()
        .then((s) => {
          if (live) setTeams(s.teams.filter((t) => !t.archived).map((t) => ({key: t.key, label: t.label})));
        })
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }, []);
    const teamLabels = Object.fromEntries(teams.map((t) => [t.key, t.label]));

    // Resync only when the CELL changes underneath us (a different cell selected, or our own save was
    // confirmed with server-made keys) - never after a refusal, so the typing survives.
    const rulesKey = JSON.stringify(rules);
    useEffect(() => {
      setDraft(rules);
      setError(null);
      setErrorIndex(-1);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rulesKey]);

    const edit = (index: number, patch: Partial<CommRule>) => {
      setDraft((prev) => updateDraftRule(prev, index, patch));
      setError(null);
    };

    const add = () => {
      setDraft((prev) => {
        const next = addDraftRule(prev);
        setOpenIndex(next.length - 1);
        return next;
      });
      setError(null);
    };

    const remove = (index: number) => {
      setDraft((prev) => removeDraftRule(prev, index));
      setOpenIndex(null);
      setError(null);
    };

    const runSave = async (): Promise<boolean> => {
      const validated = validateCellRules({
        rules: draft,
        existingKeys: rules.map((r) => r.rule_key).filter((k) => k !== ''),
        otherMapRuleCount: 0,
      });
      if (!validated.ok) {
        setError(validated.message);
        setErrorIndex(validated.index);
        if (validated.index >= 0) setOpenIndex(validated.index);
        return false;
      }
      setError(null);
      setErrorIndex(-1);
      setSaving(true);
      try {
        await onSave(validated.rules);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to save.');
        return false;
      } finally {
        setSaving(false);
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        saveIfChanged: async () => {
          if (disabled) return true;
          if (!draftChanged(rules, draft)) return true;
          return runSave();
        },
      }),
      // runSave reads the draft through the closure, so the handle is rebuilt whenever the draft moves.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [disabled, rules, draft, onSave],
    );

    // A refusal from "Save & Close" can land on a message scrolled out of the panel, which reads as
    // "nothing happened". Bring it into view.
    useEffect(() => {
      if (error) errorRef.current?.scrollIntoView?.({block: 'nearest'});
    }, [error]);

    const countFor = (audience: string): number => draft.filter((r) => r.kind === 'push' && r.audience === audience).length;

    return (
      <div className="space-y-3" data-testid="communication-cell-editor">
        <div>
          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
            Who needs to know, and when
          </label>
          <p className="text-[11px] text-zinc-500">
            A message exists to change what someone does. Rules only edit this draft; nothing is sent until a person
            publishes a version. Do not type a customer&apos;s details: use the placeholders.
          </p>
        </div>

        {draft.length === 0 && <p className="text-xs text-zinc-400 italic">No rules for this stage yet.</p>}

        {draft.map((rule, index) => {
          const isOpen = openIndex === index;
          const isFyi = rule.kind === 'fyi';
          const sameAudience = !isFyi && rule.audience !== '' ? countFor(rule.audience) : 0;
          return (
            <div
              key={rule.rule_key || `new-${index}`}
              className={`border rounded p-2 space-y-2 ${errorIndex === index ? 'border-rose-300' : 'border-zinc-200'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  className="text-left text-xs text-zinc-800 flex-1"
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  aria-expanded={isOpen}
                >
                  {describeRule(rule)}
                </button>
                <button
                  type="button"
                  className="text-zinc-400 hover:text-rose-600 text-xs"
                  onClick={() => remove(index)}
                  disabled={disabled}
                  title="Remove this rule"
                >
                  ✕
                </button>
              </div>

              {isOpen && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-zinc-500">
                      Kind
                      <select
                        className={selectClass}
                        value={rule.kind}
                        disabled={disabled}
                        onChange={(e) => edit(index, {kind: e.target.value})}
                      >
                        {KINDS.map((k) => (
                          <option key={k} value={k}>
                            {k === 'push' ? 'Push: tell someone' : 'FYI: report only'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[10px] text-zinc-500">
                      When
                      <select
                        className={selectClass}
                        value={rule.trigger}
                        disabled={disabled}
                        onChange={(e) => edit(index, {trigger: e.target.value})}
                      >
                        {TRIGGERS.map((t) => (
                          <option key={t} value={t}>
                            {triggerLabel(t)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {rule.trigger === 'exception.raised' && (
                    <label className="text-[10px] text-zinc-500 block">
                      Only for this reason (optional)
                      <select
                        className={selectClass}
                        value={rule.reason_code}
                        disabled={disabled}
                        onChange={(e) => edit(index, {reason_code: e.target.value})}
                      >
                        <option value="">Any reason</option>
                        {REASON_CODES.map((r) => (
                          <option key={r} value={r}>
                            {reasonLabel(r)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {!isFyi && (
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[10px] text-zinc-500">
                        Tell
                        <select
                          className={selectClass}
                          value={rule.audience}
                          disabled={disabled}
                          onChange={(e) => edit(index, {audience: e.target.value})}
                        >
                          <option value="">Pick…</option>
                          {AUDIENCES.map((a) => (
                            <option key={a} value={a}>
                              {audienceLabel(a)}
                            </option>
                          ))}
                          {teams.length > 0 && (
                            <optgroup label="A team" data-testid="audience-teams">
                              {teams.map((t) => (
                                <option key={t.key} value={teamAudience(t.key)}>
                                  {audienceLabel(teamAudience(t.key), teamLabels)}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {isTeamAudience(rule.audience) && !teams.some((t) => teamAudience(t.key) === rule.audience) && (
                            <option value={rule.audience}>{audienceLabel(rule.audience)} (not found)</option>
                          )}
                        </select>
                      </label>
                      <label className="text-[10px] text-zinc-500">
                        So they
                        <select
                          className={selectClass}
                          value={rule.expected_action}
                          disabled={disabled}
                          onChange={(e) => edit(index, {expected_action: e.target.value})}
                        >
                          <option value="">Pick…</option>
                          {ACTIONS.map((a) => (
                            <option key={a} value={a}>
                              {actionLabel(a)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] text-zinc-500">
                        How urgent
                        <select
                          className={selectClass}
                          value={rule.urgency}
                          disabled={disabled}
                          onChange={(e) => edit(index, {urgency: e.target.value})}
                        >
                          <option value="">Pick…</option>
                          {URGENCIES.map((u) => (
                            <option key={u} value={u}>
                              {urgencyLabel(u)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {sameAudience >= 2 && (
                    <p className="text-[11px] text-amber-700">
                      This stage already tells {audienceLabel(rule.audience, teamLabels)} about {sameAudience} things. Too many messages
                      get ignored.
                    </p>
                  )}

                  <label className="text-[10px] text-zinc-500 block">
                    Topic (optional, a short id like stock)
                    <input
                      type="text"
                      className="text-xs p-1.5 border border-zinc-200 rounded w-full"
                      value={rule.topic}
                      disabled={disabled}
                      maxLength={LIMITS.topic}
                      onChange={(e) => edit(index, {topic: e.target.value})}
                    />
                  </label>

                  <label className="text-[10px] text-zinc-500 block">
                    Message {isFyi ? '(optional)' : ''}
                    <textarea
                      className="text-xs p-1.5 border border-zinc-200 rounded w-full"
                      rows={3}
                      value={rule.message}
                      disabled={disabled}
                      onChange={(e) => edit(index, {message: e.target.value})}
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {PLACEHOLDERS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                          disabled={disabled}
                          onClick={() => edit(index, {message: `${rule.message}${p}`})}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <span className={`text-[10px] ${rule.message.length > LIMITS.message ? 'text-rose-600' : 'text-zinc-400'}`}>
                      {rule.message.length}/{LIMITS.message}
                    </span>
                  </div>

                  {rule.message.trim() !== '' && (
                    <p className="text-[11px] text-zinc-600 bg-zinc-50 rounded p-2" data-testid="communication-preview">
                      <span className="font-semibold">Preview: </span>
                      {previewMessage(rule.message)}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          className="text-[11px] text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-40"
          onClick={add}
          disabled={disabled || draft.length >= LIMITS.perStage}
        >
          {draft.length >= LIMITS.perStage ? `This stage holds ${LIMITS.perStage} rules, the most it can` : '+ add a rule'}
        </button>

        {error && (
          <p ref={errorRef} className="text-[11px] text-rose-600">
            {error}
          </p>
        )}

        {/* Sticky, so a long list can never push this below the fold of the panel's scroll box. */}
        <div className="sticky bottom-0 -mx-3 px-3 pt-2 pb-1 bg-white">
          <button
            type="button"
            className="w-full py-2 rounded bg-zinc-900 text-white text-xs font-semibold disabled:opacity-50"
            disabled={disabled || saving}
            onClick={() => void runSave()}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    );
  },
);

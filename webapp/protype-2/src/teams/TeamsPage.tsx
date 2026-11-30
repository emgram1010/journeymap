// TEAM-1 story 01 - Settings -> Teams: the teams in this business and who is in each (people and AI members).
// Admin only (the route guard is a convenience; every endpoint behind it refuses a non-admin). Everything loads from
// the server on mount, so a full reload shows exactly what is stored. A rejected save keeps what the admin typed.
// Names no pipe: who belongs where is separate from how anyone is reached.
import {useCallback, useEffect, useState} from 'react';
import {Loader2, UsersRound} from 'lucide-react';
import {friendlyError} from '../xano';
import {Problem, Section, buttonClass, ghostButtonClass, inputClass} from '../communication/channels/Section';
import {addTeamMember, archiveTeam, createTeam, getTeams, removeTeamMember, renameTeam, type TeamsState} from './teamsApi';
import {addableMembers, checkNewTeam, memberLabel, suggestKey, type Team} from './teamRules';

function TeamCard({team, state, onChanged}: {team: Team; state: TeamsState; onChanged: () => void}) {
  const [label, setLabel] = useState(team.label);
  const [pick, setPick] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setProblem(friendlyError(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const addable = addableMembers(team, state.people);

  return (
    <li className="space-y-2 rounded border border-zinc-200 p-3" data-testid="team-card">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1">
          <label className="mb-1 block text-xs text-zinc-600" htmlFor={`team-name-${team.id}`}>
            Name <span className="text-zinc-400">(id: {team.key})</span>
          </label>
          <input id={`team-name-${team.id}`} className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <button
          type="button"
          className={buttonClass}
          disabled={busy || label.trim() === team.label}
          onClick={() => void run(() => renameTeam(team.id, label.trim()), "We couldn't rename that team. What you typed is still here.")}
        >
          Rename
        </button>
        <button
          type="button"
          className={ghostButtonClass}
          disabled={busy}
          onClick={() => void run(() => archiveTeam(team.id, !team.archived), "We couldn't change that team.")}
        >
          {team.archived ? 'Bring back' : 'Archive'}
        </button>
      </div>

      {team.members.length === 0 ? (
        <p className="text-xs text-zinc-500">No members yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2" data-testid="team-members">
          {team.members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-1 text-xs text-zinc-800">
              {memberLabel(m)}
              <button
                type="button"
                aria-label={`Remove ${m.name}`}
                className="text-zinc-500 hover:text-zinc-900"
                disabled={busy}
                onClick={() => void run(() => removeTeamMember(team.id, m.user_id), "We couldn't remove that member.")}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {!team.archived && (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label className="mb-1 block text-xs text-zinc-600" htmlFor={`team-add-${team.id}`}>Add a member</label>
            <select id={`team-add-${team.id}`} className={inputClass} value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Pick someone…</option>
              {addable.map((p) => (
                <option key={p.user_id} value={p.user_id}>{memberLabel(p)}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className={buttonClass}
            disabled={busy || pick === ''}
            onClick={() =>
              void run(async () => {
                await addTeamMember(team.id, Number(pick));
                setPick('');
              }, "We couldn't add that member.")
            }
          >
            Add
          </button>
        </div>
      )}
      <Problem message={problem} />
    </li>
  );
}

export default function TeamsPage() {
  const [state, setState] = useState<TeamsState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await getTeams());
      setError(null);
    } catch (e) {
      setError(friendlyError(e, "We couldn't load the Teams page. Please reload; if it keeps failing, tell your admin."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    const checked = checkNewTeam(key, name);
    if (checked.ok === false) {
      setProblem(checked.message);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await createTeam(checked.key, checked.label);
      setName('');
      setKey('');
      setKeyTouched(false);
      await load();
    } catch (e) {
      setProblem(friendlyError(e, "We couldn't create that team. What you typed is still here."));
    } finally {
      setBusy(false);
    }
  };

  const active = state?.teams.filter((t) => !t.archived) ?? [];
  const archived = state?.teams.filter((t) => t.archived) ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4" data-testid="teams-page">
      <h1 className="flex items-center gap-2 text-base font-semibold text-zinc-900">
        <UsersRound className="h-4 w-4" aria-hidden="true" /> Teams
      </h1>
      <p className="text-sm text-zinc-600">
        Which parts of the business your people and AI members belong to. A person can be in more than one team. Teams decide who is told,
        not what anyone may do.
      </p>
      <Problem message={error} />
      {!state && !error && (
        <div className="flex items-center gap-2 p-6 text-sm text-zinc-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading…
        </div>
      )}
      {state && (
        <>
          <Section title="New team" testId="team-create">
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <div>
                <label className="mb-1 block text-xs text-zinc-600" htmlFor="team-new-name">Name</label>
                <input
                  id="team-new-name"
                  className={inputClass}
                  value={name}
                  placeholder="Inventory"
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!keyTouched) setKey(suggestKey(e.target.value));
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600" htmlFor="team-new-key">Id (fixed once created)</label>
                <input
                  id="team-new-key"
                  className={inputClass}
                  value={key}
                  onChange={(e) => {
                    setKeyTouched(true);
                    setKey(e.target.value);
                  }}
                />
              </div>
              <button type="button" className={buttonClass} disabled={busy} onClick={() => void create()}>
                Create team
              </button>
            </div>
            <Problem message={problem} />
          </Section>

          <Section title="Teams" testId="team-list">
            {active.length === 0 ? (
              <p className="text-sm text-zinc-500">No teams yet. Create the first one above.</p>
            ) : (
              <ul className="space-y-3">
                {active.map((t) => (
                  <TeamCard key={t.id} team={t} state={state} onChanged={() => void load()} />
                ))}
              </ul>
            )}
            {archived.length > 0 && (
              <div className="pt-2">
                <button type="button" className={ghostButtonClass} onClick={() => setShowArchived((v) => !v)}>
                  {showArchived ? 'Hide archived' : `Show archived (${archived.length})`}
                </button>
                {showArchived && (
                  <ul className="mt-3 space-y-3">
                    {archived.map((t) => (
                      <TeamCard key={t.id} team={t} state={state} onChanged={() => void load()} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

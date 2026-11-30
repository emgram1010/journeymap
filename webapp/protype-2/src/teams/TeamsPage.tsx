// TEAM-1 story 01 - Settings -> Teams: the teams in this business and who is in each (people and AI members).
// Admin only (the route guard is a convenience; every endpoint behind it refuses a non-admin). Everything loads from
// the server on mount, so a full reload shows exactly what is stored. A rejected save keeps what the admin typed.
// Names no pipe: who belongs where is separate from how anyone is reached.
import {useCallback, useEffect, useState} from 'react';
import {Loader2, UsersRound} from 'lucide-react';
import {friendlyError} from '../xano';
import {Problem, Section, buttonClass, ghostButtonClass, inputClass} from '../communication/channels/Section';
import {loadDestinationChoices, type DestinationChoices} from '../communication/channels/destinationChoices';
import {
  addTeamMember,
  archiveTeam,
  createTeam,
  getTeams,
  removeTeamDestination,
  removeTeamMember,
  renameTeam,
  setTeamDestination,
  type TeamsState,
} from './teamsApi';
import {addableMembers, checkNewTeam, destinationOn, memberLabel, membersWithoutAddress, suggestKey, type Team} from './teamRules';

/** Where a team is reached on each connected pipe, and who on the team has no address there. */
function Destinations({
  team,
  extras,
  busy,
  run,
}: {
  team: Team;
  extras: DestinationChoices;
  busy: boolean;
  run: (fn: () => Promise<unknown>, fallback: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  if (extras.kinds.length === 0) {
    return <p className="text-xs text-zinc-500">Connect a pipe on the Channels page to give this team a place to be reached.</p>;
  }
  return (
    <div className="space-y-2" data-testid="team-destinations">
      <p className="text-xs font-medium text-zinc-700">Where this team is reached</p>
      {extras.kinds.map((kind) => {
        const saved = destinationOn(team, kind);
        const options = extras.choices[kind] ?? [];
        const value = draft[kind] ?? saved;
        const missing = membersWithoutAddress(team, kind, extras.people);
        const savedLabel = options.find((o) => o.value === saved)?.label ?? saved;
        return (
          <div key={kind} className="space-y-1 rounded bg-zinc-50 p-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-xs text-zinc-600" htmlFor={`team-dest-${team.id}-${kind}`}>
                  On {kind} {saved ? <span className="text-zinc-400">(now: {savedLabel})</span> : <span className="text-zinc-400">(not set)</span>}
                </label>
                {options.length > 0 ? (
                  <select
                    id={`team-dest-${team.id}-${kind}`}
                    className={inputClass}
                    value={value}
                    onChange={(e) => setDraft({...draft, [kind]: e.target.value})}
                  >
                    <option value="">Pick a place…</option>
                    {options.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`team-dest-${team.id}-${kind}`}
                    className={inputClass}
                    value={value}
                    placeholder="an id on this pipe"
                    onChange={(e) => setDraft({...draft, [kind]: e.target.value})}
                  />
                )}
              </div>
              <button
                type="button"
                className={buttonClass}
                disabled={busy || value.trim() === '' || value === saved}
                onClick={() =>
                  void run(async () => {
                    await setTeamDestination(team.id, kind, value.trim());
                    setDraft({...draft, [kind]: ''});
                  }, "We couldn't save that place. What you picked is still here.")
                }
              >
                Save
              </button>
              {saved && (
                <button
                  type="button"
                  className={ghostButtonClass}
                  disabled={busy}
                  onClick={() => void run(() => removeTeamDestination(team.id, kind), "We couldn't remove that place.")}
                >
                  Remove
                </button>
              )}
            </div>
            {team.members.length > 0 && (
              <p className="text-xs text-zinc-600" data-testid="team-missing">
                {missing.length === 0
                  ? `Everyone in the team has an address on ${kind}.`
                  : `No address on ${kind}: ${missing.map((m) => m.name).join(', ')}. Add it on the Channels page.`}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TeamCard({team, state, extras, onChanged}: {team: Team; state: TeamsState; extras: DestinationChoices | null; onChanged: () => void}) {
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
      {extras && <Destinations team={team} extras={extras} busy={busy} run={run} />}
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
  const [extras, setExtras] = useState<DestinationChoices | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await getTeams());
      setError(null);
      // The pipes and their places are extra: if they fail to load the teams still show, without the places.
      setExtras(await loadDestinationChoices().catch(() => null));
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
                  <TeamCard key={t.id} team={t} state={state} extras={extras} onChanged={() => void load()} />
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
                      <TeamCard key={t.id} team={t} state={state} extras={extras} onChanged={() => void load()} />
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

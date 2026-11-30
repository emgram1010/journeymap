// COMM-1 story 06 - the team and each person's address on each CONNECTED outside pipe. A person with an outside
// pipe connected but no address on any of them is flagged: they still get the in-app notice, nothing else.
// An address is an id on the pipe (never a link); it is checked here first and again on the server.
import {useState} from 'react';
import {friendlyError} from '../../xano';
import {removeCommAddress, setCommAddress, type CommPerson, type SlackDirectory} from '../communicationApi';
import {validateAddress} from '../noticesModel';
import {Problem, Section, buttonClass, ghostButtonClass, inputClass} from './Section';

export default function PeopleSection({
  people,
  outsideKinds,
  directory,
  onChanged,
}: {
  people: CommPerson[];
  outsideKinds: string[];
  directory?: SlackDirectory | null;
  onChanged: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [busyKeys, setBusyKeys] = useState<Record<string, boolean>>({});
  const setBusy = (k: string, on: boolean) => setBusyKeys((b) => ({...b, [k]: on}));

  const keyOf = (userId: number, kind: string) => `${userId}:${kind}`;
  const current = (p: CommPerson, kind: string) => drafts[keyOf(p.user_id, kind)] ?? p.addresses[kind] ?? '';

  const save = async (p: CommPerson, kind: string) => {
    const k = keyOf(p.user_id, kind);
    const checked = validateAddress(current(p, kind));
    if (!checked.ok) {
      setProblems((x) => ({...x, [k]: checked.message}));
      return;
    }
    setProblems((x) => ({...x, [k]: ''}));
    setBusy(k, true);
    try {
      await setCommAddress(p.user_id, kind, checked.address);
      setDrafts((d) => {
        const next = {...d};
        delete next[k];
        return next;
      });
      onChanged();
    } catch (e) {
      setProblems((x) => ({...x, [k]: friendlyError(e, "We couldn't save that address. What you typed is still here.")}));
    } finally {
      setBusy(k, false);
    }
  };

  const remove = async (p: CommPerson, kind: string) => {
    const k = keyOf(p.user_id, kind);
    setBusy(k, true);
    try {
      await removeCommAddress(p.user_id, kind);
      setDrafts((d) => {
        const next = {...d};
        delete next[k];
        return next;
      });
      onChanged();
    } catch (e) {
      setProblems((x) => ({...x, [k]: friendlyError(e, "We couldn't remove that address.")}));
    } finally {
      setBusy(k, false);
    }
  };

  return (
    <Section title="People" hint="Each team member and where an outside pipe can reach them." testId="comm-people">
      {outsideKinds.length === 0 && (
        <p className="text-xs text-zinc-500">
          No outside pipe is connected yet, so there are no addresses to set. Everyone is told in the app.
        </p>
      )}
      {directory?.ok && (
        <datalist id="comm-slack-people">
          {directory.people.map((sp) => (
            <option key={sp.id} value={sp.id}>{`${sp.name} (@${sp.handle})`}</option>
          ))}
        </datalist>
      )}
      <ul className="divide-y divide-zinc-100 rounded border border-zinc-200">
        {people.map((p) => (
          <li key={p.user_id} className="space-y-2 px-3 py-2" data-testid="comm-person">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-zinc-900">
                {p.name || p.email}
                <span className="ml-2 text-xs text-zinc-500">{p.role}</span>
              </span>
              {p.flagged && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800" data-testid="comm-flagged">
                  No address: in-app notice only
                </span>
              )}
            </div>
            {outsideKinds.map((kind) => {
              const k = keyOf(p.user_id, kind);
              return (
                <div key={kind} className="space-y-1">
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label className="mb-1 block text-xs text-zinc-600" htmlFor={`comm-addr-${k}`}>
                        {kind}
                      </label>
                      <input
                        id={`comm-addr-${k}`}
                        className={inputClass}
                        list={kind === 'slack' && directory?.ok ? 'comm-slack-people' : undefined}
                        value={current(p, kind)}
                        placeholder={kind === 'slack' && directory?.ok ? 'pick a Slack person (their id is stored)' : 'not set'}
                        onChange={(e) => setDrafts((d) => ({...d, [k]: e.target.value}))}
                      />
                    </div>
                    <button type="button" className={buttonClass} disabled={busyKeys[k] === true} onClick={() => void save(p, kind)}>
                      Save
                    </button>
                    {(p.addresses[kind] ?? '') !== '' && (
                      <button type="button" className={ghostButtonClass} disabled={busyKeys[k] === true} onClick={() => void remove(p, kind)}>
                        Remove
                      </button>
                    )}
                  </div>
                  <Problem message={problems[k] || null} />
                </div>
              );
            })}
          </li>
        ))}
      </ul>
    </Section>
  );
}

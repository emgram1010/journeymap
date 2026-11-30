// COMM-1 story 06 - "topic T on pipe P goes to destination D". A topic with no route goes to the person's own
// address. Needs an outside pipe and a topic; until then the section says what is missing.
import {useState} from 'react';
import {friendlyError} from '../../xano';
import {removeCommRoute, setCommRoute, type CommRoute, type CommTopic, type SlackDirectory} from '../communicationApi';
import {validateAddress} from '../noticesModel';
import {Problem, Section, buttonClass, ghostButtonClass, inputClass} from './Section';

export default function RoutesSection({
  routes,
  topics,
  outsideKinds,
  directory,
  onChanged,
}: {
  routes: CommRoute[];
  topics: CommTopic[];
  outsideKinds: string[];
  directory?: SlackDirectory | null;
  onChanged: () => void;
}) {
  const active = topics.filter((t) => !t.archived);
  const [kind, setKind] = useState('');
  const [topic, setTopic] = useState('');
  const [destination, setDestination] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The pipe and topic SHOWN are the ones saved: a stored choice that is no longer on the list falls back to the first.
  const effKind = outsideKinds.includes(kind) ? kind : outsideKinds[0];
  const effTopic = active.some((t) => t.key === topic) ? topic : active[0]?.key;

  const add = async () => {
    const checked = validateAddress(destination);
    if (!checked.ok) {
      setProblem(checked.message);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await setCommRoute(effKind, effTopic, checked.address);
      setDestination('');
      onChanged();
    } catch (e) {
      setProblem(friendlyError(e, "We couldn't save that route. What you typed is still here."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: CommRoute) => {
    setBusy(true);
    try {
      await removeCommRoute(r.channel_kind, r.topic);
      onChanged();
    } catch (e) {
      setProblem(friendlyError(e, "We couldn't remove that route."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Topic routes" hint="Send a topic to its own destination on a pipe." testId="comm-routes">
      {routes.length === 0 ? (
        <p className="text-sm text-zinc-500">No routes yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded border border-zinc-200">
          {routes.map((r) => (
            <li key={`${r.channel_kind}:${r.topic}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="text-zinc-900">
                {r.topic} <span className="text-zinc-500">on {r.channel_kind} →</span> {r.destination}
              </span>
              <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void remove(r)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {outsideKinds.length === 0 || active.length === 0 ? (
        <p className="text-xs text-zinc-500">
          {outsideKinds.length === 0 ? 'Connect an outside pipe first. ' : ''}
          {active.length === 0 ? 'Add a topic first.' : ''}
        </p>
      ) : (
        <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <div>
            <label className="mb-1 block text-xs text-zinc-600" htmlFor="comm-route-kind">Pipe</label>
            <select id="comm-route-kind" className={inputClass} value={effKind} onChange={(e) => setKind(e.target.value)}>
              {outsideKinds.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-600" htmlFor="comm-route-topic">Topic</label>
            <select id="comm-route-topic" className={inputClass} value={effTopic} onChange={(e) => setTopic(e.target.value)}>
              {active.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-600" htmlFor="comm-route-dest">Destination</label>
            <input
              id="comm-route-dest"
              className={inputClass}
              list={effKind === 'slack' && directory?.ok ? 'comm-slack-channels' : undefined}
              value={destination}
              placeholder={effKind === 'slack' && directory?.ok ? 'pick a Slack channel (its id is stored)' : ''}
              onChange={(e) => setDestination(e.target.value)}
            />
            {directory?.ok && (
              <datalist id="comm-slack-channels">
                {directory.channels.map((c) => (
                  <option key={c.id} value={c.id}>{`#${c.name}${c.is_member ? '' : ' (invite @Emgram first)'}`}</option>
                ))}
              </datalist>
            )}
          </div>
          <button type="button" className={buttonClass} disabled={busy} onClick={() => void add()}>
            Save route
          </button>
        </div>
      )}
      <Problem message={problem} />
    </Section>
  );
}

// COMM-1 story 04 (screen delivered with story 06) - the topics a rule may carry. A topic used by a published
// rule can be archived but not deleted (the server refuses with its reason; its message is shown as it is).
import {useState} from 'react';
import {friendlyError} from '../../xano';
import {addCommTopic, archiveCommTopic, deleteCommTopic, type CommTopic} from '../communicationApi';
import {Problem, Section, buttonClass, ghostButtonClass, inputClass} from './Section';

export default function TopicsSection({topics, onChanged}: {topics: CommTopic[]; onChanged: () => void}) {
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, fallback: string, after?: () => void) => {
    setProblem(null);
    setBusy(true);
    try {
      await fn();
      after?.();
      onChanged();
    } catch (e) {
      setProblem(friendlyError(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Topics"
      hint="A short label a rule can carry (for example stock or schedule). A topic can send to its own destination on a pipe."
      testId="comm-topics"
    >
      {topics.length === 0 ? (
        <p className="text-sm text-zinc-500">No topics yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded border border-zinc-200">
          {topics.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className={t.archived ? 'text-zinc-400 line-through' : 'text-zinc-900'}>
                {t.label} <span className="text-xs text-zinc-500">({t.key})</span>
                {t.archived && <span className="ml-2 text-xs not-italic text-zinc-500">archived</span>}
              </span>
              {!t.archived && (
                <span className="flex gap-2">
                  <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void run(() => archiveCommTopic(t.id), "We couldn't archive that topic.")}>
                    Archive
                  </button>
                  <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void run(() => deleteCommTopic(t.id), "We couldn't delete that topic.")}>
                    Delete
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        <div>
          <label className="mb-1 block text-xs text-zinc-600" htmlFor="comm-topic-key">
            Id (lowercase, no spaces)
          </label>
          <input id="comm-topic-key" className={inputClass} value={key} onChange={(e) => setKey(e.target.value)} placeholder="stock" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-zinc-600" htmlFor="comm-topic-label">
            Name
          </label>
          <input id="comm-topic-label" className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Stock levels" />
        </div>
        <button
          type="button"
          className={buttonClass}
          disabled={busy}
          onClick={() =>
            void run(() => addCommTopic(key.trim(), label.trim()), "We couldn't add that topic. What you typed is still here.", () => {
              setKey('');
              setLabel('');
            })
          }
        >
          Add topic
        </button>
      </div>
      <Problem message={problem} />
    </Section>
  );
}

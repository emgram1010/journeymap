// COMM-1 story 06 - each pipe and its state. The in-app notice is always on and needs nothing. Outside pipes are
// connected here by story 07 onward; until then the list says so plainly. A pipe with deliveries is only ever
// switched off, never deleted, so its history keeps its meaning.
import type {CommChannel} from '../communicationApi';
import {Section} from './Section';

export default function PipesSection({channels}: {channels: CommChannel[]}) {
  const outside = channels.filter((c) => c.outside);
  return (
    <Section title="Pipes" hint="A pipe is how one notification reaches one person." testId="comm-pipes">
      <ul className="divide-y divide-zinc-100 rounded border border-zinc-200">
        {channels.map((c) => (
          <li key={c.kind} className="flex items-center justify-between gap-3 px-3 py-2 text-sm" data-testid="comm-pipe">
            <span className="text-zinc-900">{c.label}</span>
            <span className="text-xs text-zinc-600">
              {c.always_on ? 'Always on' : c.connected ? 'Connected' : 'Not connected'}
              {c.deliveries > 0 ? ` · ${c.deliveries} delivered` : ''}
            </span>
          </li>
        ))}
      </ul>
      {outside.length === 0 && (
        <p className="text-xs text-zinc-500">
          Only the in-app notice is available so far. Everyone is told there, so nothing depends on an outside tool. More pipes are added in later steps (Slack is next).
        </p>
      )}
    </Section>
  );
}

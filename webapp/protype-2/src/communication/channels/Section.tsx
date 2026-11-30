// COMM-1 story 06 - small shared pieces for the Channels page sections.
import type {ReactNode} from 'react';
import {AlertCircle, Check} from 'lucide-react';

export function Section({title, hint, children, testId}: {title: string; hint?: string; children: ReactNode; testId?: string}) {
  return (
    <section className="rounded-lg border border-zinc-200 bg-white" data-testid={testId}>
      <header className="border-b border-zinc-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

export function Problem({message}: {message: string | null}) {
  if (!message) return null;
  return (
    <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-700" role="alert">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {message}
    </p>
  );
}

export function Saved({message}: {message: string | null}) {
  if (!message) return null;
  return (
    <p className="flex items-start gap-1.5 rounded border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800" role="status">
      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {message}
    </p>
  );
}

export const inputClass =
  'w-full rounded border border-zinc-300 px-2 py-1.5 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none';
export const buttonClass =
  'rounded bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50';
export const ghostButtonClass =
  'rounded border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50';

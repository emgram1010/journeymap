// DASH-1 (US-DASH-1-05/06) — the Dashboard: how much work is where, did it
// take what the plan said, are we getting better, and what needs a person.
//
// READ-ONLY, like the endpoint behind it (GET dashboard/summary). Nobody
// types a metric: every figure is worked out from the activity log, the
// pinned map version and the published snapshot each time this opens.
//
// THIS FILE ONLY LAYS THINGS OUT. Which rows a figure may see is decided in
// `dashboardView.ts`, the arithmetic is in `dashboardModel.ts`, and the
// words that explain each figure are in `dashboardDefinitions.ts`. All
// three are unit-tested; a judgement made inside a component is one nobody
// can test.
//
// TWO COMPARISONS, SIDE BY SIDE, NEVER ONE BLENDED NUMBER (D-3): the map's
// estimate against actual (per step), and the planner's commitment against
// actual (per card).
//
// COLOUR IS NEVER THE ONLY SIGNAL (story 05's counter-measure): every gap
// carries the word "over", "under" or "on track" next to its colour.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {AlertCircle, LayoutDashboard, Loader2} from 'lucide-react';
import {formatGap, formatMinutes, gapTone, type GapTone} from '../planner/varianceDisplay';
import {logEvent} from '../ops/logEvent';
import {newCorrelationId} from '../ops/correlationId';
import {getDashboardSummary} from './dashboardApi';
import {MIN_SAMPLE} from './dashboardModel';
import {DEFINITIONS} from './dashboardDefinitions';
import {
  DEFAULT_RANGE_PRESET,
  RANGE_PRESETS,
  buildDashboard,
  rangeForPreset,
  type AttentionStep,
  type DashboardSummary,
  type RangePreset,
} from './dashboardView';

const TONE_CLASS: Record<GapTone, string> = {
  over: 'text-amber-700',
  under: 'text-sky-700',
  on_track: 'text-emerald-700',
  unknown: 'text-zinc-400',
};

const NOT_ENOUGH = `Not enough data yet (needs at least ${MIN_SAMPLE} finished).`;

const STATUS_TILES: Array<{key: 'not_started' | 'in_progress' | 'blocked' | 'done' | 'skipped'; label: string}> = [
  {key: 'not_started', label: 'Not started'},
  {key: 'in_progress', label: 'In progress'},
  {key: 'blocked', label: 'Blocked'},
  {key: 'done', label: 'Done'},
  {key: 'skipped', label: 'Skipped'},
];

function Tile({label, value, hint, testId}: {label: string; value: number | string; hint?: string; testId: string}) {
  return (
    <div data-testid={testId} className="rounded-lg border border-zinc-200 bg-white px-3 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold text-zinc-900">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-zinc-400">{hint}</p>}
    </div>
  );
}

function Section({title, sub, children, testId}: {title: string; sub?: string; children: React.ReactNode; testId: string}) {
  return (
    <section data-testid={testId} className="mb-6">
      <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
      {sub && <p className="mb-2 mt-0.5 text-xs text-zinc-500">{sub}</p>}
      <div className={sub ? '' : 'mt-2'}>{children}</div>
    </section>
  );
}

/** One comparison: planned, actual and the gap in words. */
function Comparison({
  title,
  question,
  plannedLabel,
  planned,
  actual,
  gapMinutes,
  gapPct,
  insufficient,
  footnotes,
  testId,
}: {
  title: string;
  question: string;
  plannedLabel: string;
  planned: number;
  actual: number;
  gapMinutes: number | null;
  gapPct: number | null;
  insufficient: boolean;
  footnotes: string[];
  testId: string;
}) {
  return (
    <div data-testid={testId} className="flex-1 rounded-lg border border-zinc-200 bg-white p-4">
      <p className="text-sm font-medium text-zinc-900">{title}</p>
      <p className="mt-0.5 text-xs text-zinc-500">{question}</p>
      {insufficient ? (
        <p data-testid={`${testId}-thin`} className="mt-3 text-sm text-zinc-500">
          {NOT_ENOUGH}
        </p>
      ) : (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-xs text-zinc-500">{plannedLabel}</dt>
            <dd className="font-mono text-zinc-800">{formatMinutes(planned)}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Actual</dt>
            <dd className="font-mono text-zinc-800">{formatMinutes(actual)}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Difference</dt>
            <dd data-testid={`${testId}-gap`} className={`font-medium ${TONE_CLASS[gapTone(gapMinutes, gapPct)]}`}>
              {formatGap(gapMinutes, gapPct)}
              {gapPct !== null && <span className="ml-1 font-normal text-zinc-500">({gapPct > 0 ? '+' : ''}{gapPct}%)</span>}
            </dd>
          </div>
        </dl>
      )}
      {footnotes.length > 0 && <p className="mt-3 text-[11px] text-zinc-400">{footnotes.join(' · ')}</p>}
    </div>
  );
}

function AttentionRow({step, detail}: {step: AttentionStep; detail: string}) {
  const text = (
    <>
      <span className="text-zinc-800">{step.stage_label}</span>
      <span className="text-zinc-500"> · {step.job_title}</span>
      {detail && <span className="text-zinc-500"> · {detail}</span>}
    </>
  );
  return (
    <li data-testid="dash-attention-row" className="border-b border-zinc-50 px-4 py-2 text-sm last:border-0">
      {step.link ? (
        <Link to={step.link} className="hover:underline">
          {text}
        </Link>
      ) : (
        text
      )}
    </li>
  );
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [preset, setPreset] = useState<RangePreset>(DEFAULT_RANGE_PRESET);
  const [planId, setPlanId] = useState(0);
  const [mapId, setMapId] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // The work-type list is remembered across filters: a filtered response
  // only names the work type it was filtered to.
  const [knownMaps, setKnownMaps] = useState<Array<{id: number; title: string}>>([]);

  const load = useCallback(
    async (isCurrent: () => boolean) => {
      setIsLoading(true);
      setError(null);
      const correlationId = newCorrelationId();
      try {
        const data = await getDashboardSummary({
          ...rangeForPreset(preset, Date.now()),
          workspace_id: planId,
          journey_map_id: mapId,
          correlation_id: correlationId,
        });
        if (!isCurrent()) return;
        setSummary(data);
        setKnownMaps((prev) => {
          const merged = new Map(prev.map((m) => [m.id, m]));
          for (const m of data.maps) merged.set(m.id, m);
          return [...merged.values()].sort((a, b) => a.title.localeCompare(b.title));
        });
      } catch (err) {
        if (!isCurrent()) return;
        // Keep nothing stale on screen under the new filters.
        setSummary(null);
        setError(err instanceof Error ? err.message : "We couldn't load the dashboard. Try again.");
        // Nothing here fails silently (OBS-1).
        void logEvent({
          feature: 'DASH-1',
          step: 'dashboard_load',
          outcome: 'failure',
          severity: 'warn',
          message: err instanceof Error ? err.message : String(err),
          correlationId,
          metadata: {preset, has_plan: planId !== 0, has_work_type: mapId !== 0},
        });
      } finally {
        if (isCurrent()) setIsLoading(false);
      }
    },
    [preset, planId, mapId],
  );

  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load, reloadKey]);

  const view = useMemo(() => (summary ? buildDashboard(summary) : null), [summary]);
  const plans = summary?.plans ?? [];

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <header className="mb-5">
        <h1 className="flex items-center gap-2 text-lg font-semibold text-zinc-900">
          <LayoutDashboard className="h-5 w-5 text-zinc-500" />
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          How much work is where, whether it took what the plan said, and what needs a person. Every figure is worked out
          from what Execution recorded each time you open this.
        </p>
      </header>

      {/* ── Filters: one row, above everything they scope ─────────────── */}
      <div className="mb-5 flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-zinc-700">Plan</span>
          <select
            data-testid="dash-plan-select"
            value={planId}
            onChange={(e) => setPlanId(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-sm text-zinc-900"
          >
            <option value={0}>All plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-zinc-700">Work type</span>
          <select
            data-testid="dash-map-select"
            value={mapId}
            onChange={(e) => setMapId(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-sm text-zinc-900"
          >
            <option value={0}>All work types</option>
            {knownMaps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </label>

        <div>
          <span className="block text-xs font-medium text-zinc-700">Dates</span>
          <div role="group" aria-label="Date range" className="mt-1 inline-flex overflow-hidden rounded-md border border-zinc-300">
            {RANGE_PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                data-testid={`dash-range-${days}`}
                aria-pressed={preset === days}
                onClick={() => setPreset(days)}
                className={`min-h-[38px] border-r border-zinc-300 px-3 text-sm last:border-r-0 ${
                  preset === days ? 'bg-zinc-900 font-medium text-white' : 'bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                Last {days} days
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" data-testid="dash-error" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p>{error}</p>
            <button
              type="button"
              data-testid="dash-retry"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-1.5 min-h-[32px] text-sm font-medium underline"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {isLoading && (
        <p data-testid="dash-loading" className="flex items-center gap-2 px-1 py-6 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Working out the numbers…
        </p>
      )}

      {!isLoading && view && view.is_empty && (
        <p data-testid="dash-empty" className="rounded-lg border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
          Nothing to show yet. Once a job is started from a plan, its steps are counted here, and once work is finished you
          will see how it compared with the plan.{' '}
          <Link to="/planner" className="font-medium text-zinc-700 underline">
            Open the Planner
          </Link>
        </p>
      )}

      {!isLoading && view && !view.is_empty && (
        <div data-testid="dash-content">
          {/* ── 1. Task metrics ────────────────────────────────────────── */}
          <Section title="Task metrics" sub="Steps by status right now, and what was finished in these dates." testId="dash-metrics">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STATUS_TILES.map(({key, label}) => (
                <Tile key={key} testId={`dash-status-${key}`} label={label} value={view.metrics.status_now[key]} />
              ))}
              <Tile testId="dash-finished-range" label={`Finished, last ${preset} days`} value={view.metrics.completed_in_range} />
              <Tile testId="dash-finished-today" label="Finished today" value={view.metrics.completed_today} />
              <Tile testId="dash-open-jobs" label="Open jobs" value={view.metrics.open_jobs} />
            </div>
          </Section>

          {/* ── 2. Planned vs actual: two comparisons, never blended ───── */}
          <Section
            title="Planned vs actual"
            sub="Two separate questions. A planner's change belongs to a whole card, so the two are never mixed into one number."
            testId="dash-planned-actual"
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <Comparison
                testId="dash-process"
                title="Process"
                question="Is the map's estimate right? Each finished step against what the map expected."
                plannedLabel="Expected"
                planned={view.process.expected_minutes}
                actual={view.process.actual_minutes}
                gapMinutes={view.process.gap_minutes}
                gapPct={view.process.gap_pct}
                insufficient={view.process.insufficient_data}
                footnotes={[
                  `${view.process.counted} step${view.process.counted === 1 ? '' : 's'} compared`,
                  ...(view.process.share_over_pct !== null ? [`${view.process.share_over_pct}% ran over`] : []),
                  // One step left running for a day can decide the whole total
                  // (seen on real data: 6 steps, +925%, all of it one step).
                  // Say so next to the number instead of letting it mislead.
                  ...(view.attention.long_running.length > 0
                    ? [`includes ${view.attention.long_running.length} that ran unusually long (listed below)`]
                    : []),
                  ...(view.process.not_captured > 0 ? [`${view.process.not_captured} finished without a start`] : []),
                  ...(view.process.no_planned_time > 0 ? [`${view.process.no_planned_time} with no planned time`] : []),
                ]}
              />
              <Comparison
                testId="dash-plan"
                title="Plan"
                question="Did we do what we committed to on the day? Each published card against the time the planner gave it."
                plannedLabel="Committed"
                planned={view.plan.committed_minutes}
                actual={view.plan.actual_minutes}
                gapMinutes={view.plan.gap_minutes}
                gapPct={view.plan.gap_pct}
                insufficient={view.plan.insufficient_data}
                footnotes={[`${view.plan.counted} finished card${view.plan.counted === 1 ? '' : 's'} compared`]}
              />
            </div>

            <div className="mt-2 rounded-lg border border-zinc-200 bg-white">
              <p className="border-b border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-900">By stage, worst first</p>
              {view.stages.length === 0 ? (
                <p data-testid="dash-stages-empty" className="px-4 py-5 text-sm text-zinc-500">
                  No finished steps in these dates yet.
                </p>
              ) : (
                <table data-testid="dash-stages" className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-100 text-left text-xs text-zinc-500">
                      <th scope="col" className="px-4 py-2 font-medium">Stage</th>
                      <th scope="col" className="px-4 py-2 font-medium">Work type</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Steps</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Expected</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Actual</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.stages.map((row) => (
                      <tr key={`${row.map_key}::${row.stage_key}`} data-testid="dash-stage-row" className="border-b border-zinc-50 last:border-0">
                        <td className="px-4 py-2 text-zinc-800">
                          {row.link ? (
                            <Link to={row.link} className="hover:underline" title="Open a job at this stage in Plan vs Action">
                              {row.stage_label}
                            </Link>
                          ) : (
                            row.stage_label
                          )}
                        </td>
                        <td className="px-4 py-2 text-zinc-500">{row.map_title}</td>
                        <td className="px-4 py-2 text-right font-mono text-zinc-600">{row.counted}</td>
                        {row.insufficient_data ? (
                          <td colSpan={3} className="px-4 py-2 text-right text-xs text-zinc-400">
                            {NOT_ENOUGH}
                          </td>
                        ) : (
                          <>
                            <td className="px-4 py-2 text-right font-mono text-zinc-600">{formatMinutes(row.expected_minutes)}</td>
                            <td className="px-4 py-2 text-right font-mono text-zinc-600">{formatMinutes(row.actual_minutes)}</td>
                            <td className={`px-4 py-2 text-right font-medium ${TONE_CLASS[row.tone]}`}>
                              {formatGap(row.gap_minutes, row.gap_pct)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Section>

          {/* ── 3. Goals ───────────────────────────────────────────────── */}
          <Section title="Goals" sub="The two measures the product is meant to improve." testId="dash-goals">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div data-testid="dash-capture" className="flex-1 rounded-lg border border-zinc-200 bg-white p-4">
                <p className="text-sm font-medium text-zinc-900">Start and end captured</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Goal: {view.capture.target_pct}% or more of finished steps have both times.
                </p>
                {view.capture.insufficient_data ? (
                  <p className="mt-3 text-sm text-zinc-500">{NOT_ENOUGH}</p>
                ) : (
                  <>
                    <p className="mt-3 font-mono text-2xl font-semibold text-zinc-900">{view.capture.pct}%</p>
                    <p data-testid="dash-capture-verdict" className={`text-sm font-medium ${view.capture.meets_target ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {view.capture.meets_target ? 'Meets the goal' : 'Below the goal'}
                      <span className="ml-1 font-normal text-zinc-500">
                        ({view.capture.captured} of {view.capture.done} steps)
                      </span>
                    </p>
                  </>
                )}
              </div>

              <div data-testid="dash-trend" className="flex-1 rounded-lg border border-zinc-200 bg-white p-4">
                <p className="text-sm font-medium text-zinc-900">Plan accuracy by map version</p>
                <p className="mt-0.5 text-xs text-zinc-500">Goal: each new version lands closer to the plan than the one before.</p>
                {view.trends.length === 0 ? (
                  <p className="mt-3 text-sm text-zinc-500">No finished, published cards in these dates yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2 text-sm">
                    {view.trends.map((t) => (
                      <li key={t.map_key}>
                        <p className="text-zinc-800">{t.map_title}</p>
                        <ul className="mt-0.5 text-xs text-zinc-600">
                          {t.versions.map((v) => (
                            <li key={v.version_number}>
                              Version {v.version_number}:{' '}
                              {v.insufficient_data ? (
                                <span className="text-zinc-400">not enough data ({v.counted} card{v.counted === 1 ? '' : 's'})</span>
                              ) : (
                                <>
                                  typically {formatMinutes(v.typical_gap_minutes)} off
                                  {v.direction && (
                                    <span className={v.direction === 'better' ? ' text-emerald-700' : v.direction === 'worse' ? ' text-amber-700' : ' text-zinc-500'}>
                                      {' '}
                                      · {v.direction === 'same' ? 'no change' : v.direction}
                                    </span>
                                  )}
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Section>

          {/* ── 4. Needs attention ─────────────────────────────────────── */}
          <Section title="Needs attention" testId="dash-attention">
            <div className="rounded-lg border border-zinc-200 bg-white">
              <p className="border-b border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-900">Blocked now</p>
              {view.attention.blocked.length === 0 ? (
                <p className="px-4 py-3 text-sm text-zinc-500">Nothing is blocked.</p>
              ) : (
                view.attention.blocked.map((group) => (
                  <div key={group.reason_label} data-testid="dash-blocked-group">
                    <p className="bg-zinc-50 px-4 py-1.5 text-xs font-medium text-zinc-600">
                      {group.reason_label} · {group.steps.length}
                    </p>
                    <ul>
                      {group.steps.map((s) => (
                        <AttentionRow key={s.work_task_id} step={s} detail="" />
                      ))}
                    </ul>
                  </div>
                ))
              )}

              <p className="border-y border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-900">Ran unusually long</p>
              {view.attention.long_running.length === 0 ? (
                <p className="px-4 py-3 text-sm text-zinc-500">No finished step ran unusually long in these dates.</p>
              ) : (
                <ul data-testid="dash-long-running">
                  {view.attention.long_running.map((s) => (
                    <AttentionRow
                      key={s.work_task_id}
                      step={s}
                      detail={`${formatMinutes(s.actual_minutes)} against ${formatMinutes(s.expected_minutes)} planned${
                        s.probably_forgotten ? ' · over a day, probably left running' : ''
                      }`}
                    />
                  ))}
                </ul>
              )}

              <p className="border-y border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-900">Stages the planner keeps re-timing</p>
              {view.attention.tweaks.length === 0 ? (
                <p className="px-4 py-3 text-sm text-zinc-500">No stage is being re-timed often enough to show.</p>
              ) : (
                <ul data-testid="dash-tweaks">
                  {view.attention.tweaks.map((t) => (
                    <li key={`${t.map_key}::${t.stage_key}`} className="border-b border-zinc-50 px-4 py-2 text-sm last:border-0">
                      <span className="text-zinc-800">{t.stage_label}</span>
                      <span className="text-zinc-500">
                        {' '}
                        · {t.map_title} · re-timed on {t.tweaked} of {t.cards} cards ({t.share_pct}%), typically{' '}
                        {t.typical_change_minutes > 0 ? '+' : '−'}
                        {formatMinutes(Math.abs(t.typical_change_minutes))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>
        </div>
      )}

      {/* ── How is this counted? Same words as the epic's definitions ──── */}
      <details data-testid="dash-definitions" className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium text-zinc-700">How is this counted?</summary>
        <dl className="mt-3 space-y-2.5">
          {DEFINITIONS.map((d) => (
            <div key={d.id}>
              <dt className="text-sm font-medium text-zinc-800">{d.title}</dt>
              <dd className="text-sm text-zinc-600">{d.meaning}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

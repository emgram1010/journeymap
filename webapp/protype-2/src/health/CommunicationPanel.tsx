import React, {useCallback, useEffect, useState} from 'react';
import {
  getOpsComm,
  getOpsCommBundle,
  getOpsCommExplain,
  getOpsCommNotification,
  postOpsCommRetry,
  type OpsCommExplainResponse,
  type OpsCommNotificationResponse,
  type OpsCommResponse,
} from '../xano';
import {personTeamsText, workerState} from '../communication/supportRules';

/**
 * COMM-1 story 09 - the Communication panel on Health: is the worker alive, each pipe, 24-hour counts, failed
 * sends (Try again), notices past their deadline, notices nobody acted on, and "Why not?" - enter a person and a
 * job, read the reason in plain words, who fixes it and the fix. Loads on its own, so a failure here never blanks
 * the rest of the Health page. Platform admins only (the server checks; this page is already admin-only).
 */
const num = (s: string) => (s.trim() === '' ? 0 : Number(s.trim()) || 0);
const when = (ms: number) => (ms > 0 ? new Date(ms).toLocaleString() : '');

export default function CommunicationPanel() {
  const [data, setData] = useState<OpsCommResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState<string>('');
  const [retryMsg, setRetryMsg] = useState('');

  const [accountId, setAccountId] = useState('');
  const [personId, setPersonId] = useState('');
  const [jobId, setJobId] = useState('');
  const [answer, setAnswer] = useState<OpsCommExplainResponse | null>(null);
  const [explainError, setExplainError] = useState('');
  const [looking, setLooking] = useState(false);

  const [lifeRef, setLifeRef] = useState('');
  const [life, setLife] = useState<OpsCommNotificationResponse | null>(null);
  const [lifeAccount, setLifeAccount] = useState(0);
  const [bundleCopied, setBundleCopied] = useState(false);

  const load = useCallback(() => {
    getOpsComm()
      .then((r) => {
        setData(r);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const explain = async () => {
    setExplainError('');
    setAnswer(null);
    setLife(null);
    const account = num(accountId);
    if (!account) return setExplainError('Enter the account number first.');
    if (!num(personId) && !num(jobId)) return setExplainError('Enter a person, or a job, to look up.');
    setLooking(true);
    try {
      setAnswer(await getOpsCommExplain({account_id: account, user_id: num(personId), work_item_id: num(jobId)}));
    } catch (e) {
      setExplainError("We couldn't run that lookup right now.");
    } finally {
      setLooking(false);
    }
  };

  const openLife = async (account: number, notificationId: number) => {
    setLife(null);
    setLifeAccount(account);
    setLifeRef(String(notificationId));
    try {
      setLife(await getOpsCommNotification(account, notificationId));
    } catch {
      setExplainError("We couldn't open that notification.");
    }
  };

  const tryAgain = async (account: number, notificationId: number, kind: string) => {
    const key = `${notificationId}:${kind}`;
    if (retrying) return;
    setRetrying(key);
    setRetryMsg('');
    try {
      const r = await postOpsCommRetry(account, notificationId, kind);
      setRetryMsg(r.result === 'ok' ? 'Sent on the new attempt.' : 'Tried again; the pipe still failed.');
      load();
    } catch (e) {
      const said = (e as {serverMessage?: string | null})?.serverMessage;
      setRetryMsg(said || 'Nothing was sent. Refresh the page and look again.');
      load();
    } finally {
      setRetrying('');
    }
  };

  const copyBundle = async () => {
    if (!lifeAccount || !lifeRef) return;
    try {
      const bundle = await getOpsCommBundle(lifeAccount, Number(lifeRef));
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setBundleCopied(true);
      setTimeout(() => setBundleCopied(false), 2000);
    } catch {
      setBundleCopied(false);
    }
  };

  const worker = data ? workerState(data.last_run_at, data.now_at) : null;
  const inputClass = 'rounded-md border border-zinc-300 px-2 py-1 text-sm w-28';

  return (
    <div data-testid="health-communication">
      <h2 className="text-sm font-medium text-zinc-700 mb-2">Communication</h2>
      {failed ? (
        <div className="text-sm text-zinc-500">Couldn't load Communication right now.</div>
      ) : !data || !worker ? (
        <div className="text-sm text-zinc-500">Loading…</div>
      ) : (
        <div className="space-y-4">
          <div
            data-testid="comm-worker-state"
            className={`rounded-lg border p-3 text-sm ${worker.state === 'ok' ? 'border-green-200 bg-green-50 text-green-900' : 'border-red-200 bg-red-50 text-red-900'}`}
          >
            {worker.text} Switched on for {data.accounts_on} account{data.accounts_on === 1 ? '' : 's'}.
          </div>

          <ul className="space-y-1" data-testid="comm-pipes">
            {data.pipes.map((p) => (
              <li key={p.kind} className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700">
                <span className="font-medium text-zinc-900">{p.label}</span>
                {p.always_on ? ' - always on' : ` - on for ${p.accounts_on} account${p.accounts_on === 1 ? '' : 's'}`}
                {' · '}
                {p.failed_24h} failed send{p.failed_24h === 1 ? '' : 's'} in 24 hours
              </li>
            ))}
          </ul>

          <div className="text-sm text-zinc-700" data-testid="comm-counts">
            Last 24 hours: {data.counts_24h.opened} opened · {data.counts_24h.acted} acted · {data.counts_24h.acknowledged} acknowledged ·{' '}
            {data.counts_24h.escalated} escalated · {data.counts_24h.failed_sends} failed sends
          </div>

          <div data-testid="comm-failed">
            <div className="text-sm font-medium text-zinc-700 mb-1">Failed sends</div>
            {data.failed_list.length === 0 ? (
              <div className="text-sm text-zinc-500">None.</div>
            ) : (
              <ul className="space-y-1">
                {data.failed_list.map((f) => (
                  <li key={`${f.notification_id}-${f.channel_kind}`} className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 flex items-center justify-between gap-2">
                    <span>
                      Notice #{f.notification_id} (account {f.account_id}) on {f.channel_kind}, attempt {f.attempt}: {f.reason || 'failed'} · {when(f.at)}
                    </span>
                    <button
                      type="button"
                      className="rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50 disabled:opacity-50"
                      disabled={!!retrying}
                      onClick={() => void tryAgain(f.account_id, f.notification_id, f.channel_kind)}
                    >
                      Try again
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {retryMsg && <div className="text-xs text-zinc-600 mt-1">{retryMsg}</div>}
          </div>

          <div data-testid="comm-past-deadline">
            <div className="text-sm font-medium text-zinc-700 mb-1">Open past deadline</div>
            {data.past_deadline.length === 0 ? (
              <div className="text-sm text-zinc-500">None.</div>
            ) : (
              <ul className="space-y-1">
                {data.past_deadline.map((n) => (
                  <li key={n.notification_id} className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700">
                    <button type="button" className="underline" onClick={() => void openLife(n.account_id, n.notification_id)}>
                      Notice #{n.notification_id}
                    </button>{' '}
                    (account {n.account_id}, job #{n.work_item_id}, {n.urgency}) was due {when(n.deadline_at)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div data-testid="comm-nobody-acted">
            <div className="text-sm font-medium text-zinc-700 mb-1">Nobody acted</div>
            {data.nobody_acted.length === 0 ? (
              <div className="text-sm text-zinc-500">None.</div>
            ) : (
              <ul className="space-y-1">
                {data.nobody_acted.map((n) => (
                  <li key={n.notification_id} className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                    <button type="button" className="underline" onClick={() => void openLife(n.account_id, n.notification_id)}>
                      Notice #{n.notification_id}
                    </button>{' '}
                    (account {n.account_id}, job #{n.work_item_id}): nobody acted. A people matter, not a system fault.
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div data-testid="comm-why-not" className="rounded-lg border border-zinc-200 bg-white p-3 space-y-2">
            <div className="text-sm font-medium text-zinc-700">Why not?</div>
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Account number" placeholder="Account" className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)} />
              <input aria-label="Person (user id)" placeholder="Person" className={inputClass} value={personId} onChange={(e) => setPersonId(e.target.value)} />
              <input aria-label="Job number" placeholder="Job" className={inputClass} value={jobId} onChange={(e) => setJobId(e.target.value)} />
              <button type="button" data-testid="comm-explain-button" className="rounded-md bg-zinc-900 px-3 py-1 text-sm text-white disabled:opacity-50" disabled={looking} onClick={() => void explain()}>
                Explain
              </button>
            </div>
            {explainError && <div className="text-sm text-red-700">{explainError}</div>}
            {answer && answer.has_person && (
              <div className="text-xs text-zinc-600" data-testid="comm-explain-teams">
                {personTeamsText(answer.person_teams ?? [])}
              </div>
            )}
            {answer && answer.empty && <div className="text-sm text-zinc-700">{answer.empty_text}</div>}
            {answer && !answer.empty && (
              <ul className="space-y-1" data-testid="comm-explain-lines">
                {answer.lines.map((l) => (
                  <li key={l.id} className="rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-700">
                    <div>
                      <span className="font-medium text-zinc-900">{l.reason}</span> · {l.plain}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {when(l.at)}
                      {l.who ? ` · Who fixes it: ${l.who}` : ''}
                      {l.fix ? ` · ${l.fix}` : ''}
                      {l.notification_id > 0 && (
                        <>
                          {' · '}
                          <button type="button" className="underline" onClick={() => void openLife(num(accountId), l.notification_id)}>
                            Reference #{l.notification_id}
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
                {answer.truncated && <li className="text-xs text-zinc-500">Showing the newest {answer.count} of {answer.total}.</li>}
              </ul>
            )}
            {life && (
              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2 text-sm space-y-1" data-testid="comm-life">
                <div className="font-medium text-zinc-900">
                  Notification #{life.notice.id} - {life.notice.state}
                </div>
                {life.states.map((s) => (
                  <div key={`s${s.id}`} className="text-zinc-700">
                    {when(s.at)} · {s.reason} · {s.plain}
                  </div>
                ))}
                {life.attempts.map((a) => (
                  <div key={`a${a.id}`} className="text-zinc-700">
                    {when(a.at)} · {a.channel_kind} attempt {a.attempt}: {a.result}
                    {a.reason ? ` (${a.reason})` : ''}
                  </div>
                ))}
                <button type="button" className="rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-white" onClick={() => void copyBundle()}>
                  {bundleCopied ? 'Copied' : 'Copy diagnostic bundle'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// APP-1/APP-2 — The performer's app: Today → Session → Step. A thin
// shell over three screens. Every decision about what's available and
// how it's grouped lives in `performerView.ts`/`sessionModel.ts`'s pure
// functions; this file only wires fetch results, navigation and taps
// to them.
import React, {useCallback, useEffect, useMemo, useReducer, useState} from 'react';
import {fetchToday, recordEvent, PerformRequestError, type PerformEventType} from './performApi';
import {publishedDays, addDays, diagnoseEmptyDay} from './dayNavigation';
import {
  toPerformerItems,
  newClientEventId,
  optimisticReducer,
  offlineReducer,
  mapActionError,
  FALLBACK_STATUS,
  type PerformerSnapshot,
  type StatusMap,
  type TaskStatus,
  type PerformerAction,
} from './performerView';
import {toSessions, nextSubStepToWork} from './sessionModel';
import {logEvent} from '../ops/logEvent';
import TodayScreen from './TodayScreen';
import SessionScreen, {type JobTab} from './SessionScreen';
import StepScreen from './StepScreen';
import OfflineBanner from './ui/OfflineBanner';
import JobListSkeleton from './ui/JobListSkeleton';
import PerformTabBar, {type PerformTab} from './ui/PerformTabBar';
import PerformProfileScreen from './PerformProfileScreen';
import NoticesList from '../communication/NoticesList';
import {useNotices} from '../communication/useNotices';
import {acknowledgeNotice} from '../communication/communicationApi';

const EVENT_TYPE_FOR_ACTION: Record<PerformerAction, PerformEventType> = {
  start: 'started',
  done: 'completed',
  blocked: 'blocked',
  skip: 'skipped',
  unblock: 'unblocked',
  reopen: 'reopened',
};

/** The optimistic guess applied the instant a tap is sent — replaced by the server's own answer on success, or discarded on failure. */
const OPTIMISTIC_STATUS: Record<PerformerAction, TaskStatus> = {
  start: 'in_progress',
  done: 'done',
  blocked: 'blocked',
  skip: 'skipped',
  unblock: 'in_progress',
  reopen: 'in_progress',
};

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

type LoadPhase = 'loading' | 'ready' | 'error';

type View = {type: 'today'} | {type: 'session'; workItemId: number} | {type: 'step'; workItemId: number; workTaskId: number};

const NOTE_MAX_LENGTH = 1000;

export default function PerformToday() {
  const [phase, setPhase] = useState<LoadPhase>('loading');
  const [snapshot, setSnapshot] = useState<PerformerSnapshot | null>(null);
  const [statuses, setStatuses] = useState<StatusMap>({});
  // GAP-FIX W4 — which day is on screen. `null` means "whatever the
  // server calls today", which is NOT the same as hardcoding today's
  // date here: the server decides, in the performer's own zone (W8),
  // and the device's clock is still never trusted for it.
  const [viewDate, setViewDate] = useState<string | null>(null);
  // GAP-FIX W4/W5 — the facts the empty state needs to say anything
  // useful: the server's today, which days have published work, and
  // whether this login is linked to an agent at all.
  const [serverToday, setServerToday] = useState<string>('');
  const [myDates, setMyDates] = useState<string[]>([]);
  const [agentIds, setAgentIds] = useState<number[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingWorkTaskId, setPendingWorkTaskId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<{workTaskId: number; message: string} | null>(null);
  const [reasonPickerFor, setReasonPickerFor] = useState<{workTaskId: number; action: 'blocked' | 'skip'} | null>(null);
  const [view, setView] = useState<View>({type: 'today'});
  // EXEC-1 (US-EXEC-1-04) — the job screen's active tab, owned HERE
  // rather than inside SessionScreen: that component unmounts whenever
  // `view` switches to 'step' and back, so its own local state can't
  // survive the round trip. Reset only in `onOpenSession` (a genuinely
  // different job); untouched by opening/closing a step on the SAME job.
  const [sessionTab, setSessionTab] = useState<JobTab>('overview');
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [noteErrors, setNoteErrors] = useState<Record<number, string | null>>({});
  const [savingNoteFor, setSavingNoteFor] = useState<number | null>(null);

  // EXEC-1 (US-EXEC-1-08) — reactive offline state for the top banner.
  // `isOffline()` above is still used imperatively at the moment of a
  // tap (that check must be synchronous, not wait for a render); this
  // is the SEPARATE reactive copy that drives the banner's visibility,
  // via the browser's own `online`/`offline` events.
  const [offline, dispatchOffline] = useReducer(offlineReducer, isOffline());
  useEffect(() => {
    const onOnline = () => dispatchOffline('went_online');
    const onOffline = () => dispatchOffline('went_offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // EXEC-1 (US-EXEC-1-09) — the bottom tab bar's own tab, separate from
  // `view` (today/session/step navigation WITHIN the Today tab). Switching
  // to Profile and back to Today does not disturb `view` — leaving a job
  // open, checking the profile, and coming back lands where you left off.
  const [mainTab, setMainTab] = useState<PerformTab>('today');

  // COMM-1 story 06 — my notices: the tab's badge and its list. The server returns only my own.
  const notices = useNotices(false, mainTab, mainTab !== 'notices');
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [ackBusyId, setAckBusyId] = useState<number | null>(null);
  // COMM-1 story 08 — "Got it". A failure keeps the list as it was and says so.
  const gotIt = useCallback(
    async (id: number) => {
      setAckBusyId(id);
      try {
        await acknowledgeNotice(id);
        notices.reload();
      } catch {
        setNoticeBanner("We couldn't save that just now. Please try again.");
      } finally {
        setAckBusyId(null);
      }
    },
    [notices],
  );

  const load = useCallback(async (date: string | null = null) => {
    setPhase('loading');
    setLoadError(null);
    const startedAt = Date.now();
    try {
      const data = await fetchToday(date ?? undefined);
      setSnapshot(data.snapshot);
      setStatuses(data.statuses);
      setServerToday(data.today);
      setMyDates(data.my_dates ?? []);
      setAgentIds(data.agent_ids ?? []);
      setViewDate(data.date);
      setPhase('ready');
      void logEvent({
        feature: 'APP-1',
        step: 'load_today',
        outcome: 'success',
        durationMs: Date.now() - startedAt,
        metadata: {item_count: data.snapshot.items.length, date: data.date, zone: data.zone},
      });
    } catch (err) {
      const perr = err instanceof PerformRequestError ? err : null;
      const info = mapActionError({status: perr?.status, offline: perr?.offline ?? isOffline()});
      setPhase('error');
      setLoadError(info.message);
      void logEvent({
        feature: 'APP-1',
        step: 'load_today',
        outcome: 'failure',
        errorCode: info.code,
        message: info.message,
        correlationId: perr?.reference ?? null,
      });
    }
  }, []);

  useEffect(() => {
    void load();
    // Deliberately runs ONCE. `load` takes the day as an argument
    // rather than reading state, so re-running it on every day change
    // would double-fetch; the navigation handlers below call it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetches without flipping `phase` — used after a note saves, so
  // the screen gets the server-stamped note (real author, real time)
  // without losing the user's place on the Step screen.
  const refresh = useCallback(async () => {
    try {
      // Refreshes the day being LOOKED AT, not the server's today —
      // otherwise saving a note while viewing another day would
      // silently jump the screen back (GAP-FIX W4).
      const data = await fetchToday(viewDate ?? undefined);
      setSnapshot(data.snapshot);
      setStatuses(data.statuses);
      setMyDates(data.my_dates ?? []);
    } catch {
      // Best effort: the write already succeeded; a failed refresh just
      // means the confirmation doesn't show until the next reload.
    }
  }, [viewDate]);

  const items = useMemo(() => (snapshot ? toPerformerItems(snapshot, statuses) : []), [snapshot, statuses]);
  const sessions = useMemo(() => toSessions(items), [items]);

  const act = useCallback(
    async (workTaskId: number, action: PerformerAction, reasonCode?: string) => {
      if (pendingWorkTaskId !== null) return; // one in-flight tap at a time
      setActionError(null);

      if (isOffline()) {
        const info = mapActionError({offline: true});
        setActionError({workTaskId, message: info.message});
        void logEvent({
          feature: 'APP-2',
          step: 'action_tap',
          outcome: 'failure',
          errorCode: info.code,
          message: info.message,
          entityType: 'work_task',
          entityId: workTaskId,
        });
        // EXEC-1 (US-EXEC-1-08) — a second, epic-specific event alongside the
        // one above (doesn't replace it): the Governance section calls for
        // `EXEC-1 / offline_blocked` specifically for an action refused
        // because the device was offline, distinct from APP-2's general
        // action-tap failure log.
        void logEvent({
          feature: 'EXEC-1',
          step: 'offline_blocked',
          outcome: 'failure',
          errorCode: info.code,
          message: info.message,
          entityType: 'work_task',
          entityId: workTaskId,
        });
        return; // non-goal: no offline queue — see the epic's own E-APP-001 rule
      }

      const prior = statuses[workTaskId] ?? null;
      const clientEventId = newClientEventId();
      setStatuses((s) => optimisticReducer(s, {type: 'apply', workTaskId, nextStatus: OPTIMISTIC_STATUS[action], at: Date.now()}));
      setPendingWorkTaskId(workTaskId);

      try {
        const result = await recordEvent({
          workTaskId,
          eventType: EVENT_TYPE_FOR_ACTION[action],
          clientEventId,
          reasonCode,
        });
        setStatuses((s) =>
          optimisticReducer(s, {
            type: 'confirm',
            workTaskId,
            entry: {
              ...(s[workTaskId] ?? prior ?? {work_task_id: workTaskId, ...FALLBACK_STATUS}),
              status: result.to,
              started_at: result.work_task.started_at,
              completed_at: result.work_task.completed_at,
            },
          }),
        );
        setReasonPickerFor(null);
        void logEvent({
          feature: 'APP-2',
          step: 'action_tap',
          outcome: 'success',
          entityType: 'work_task',
          entityId: workTaskId,
          metadata: {event_type: EVENT_TYPE_FOR_ACTION[action], to: result.to, duplicate: result.duplicate},
        });
      } catch (err) {
        if (prior) setStatuses((s) => optimisticReducer(s, {type: 'revert', workTaskId, previous: prior}));
        const perr = err instanceof PerformRequestError ? err : null;
        const info = mapActionError({status: perr?.status, serverMessage: perr?.message ?? null, offline: perr?.offline});
        setActionError({workTaskId, message: info.message});
        void logEvent({
          feature: 'APP-2',
          step: 'action_tap',
          outcome: 'failure',
          errorCode: info.code,
          message: info.message,
          entityType: 'work_task',
          entityId: workTaskId,
          correlationId: perr?.reference ?? null,
        });
      } finally {
        setPendingWorkTaskId(null);
      }
    },
    [pendingWorkTaskId, statuses],
  );

  const onTapAction = useCallback(
    (workTaskId: number, action: PerformerAction) => {
      if (action === 'blocked' || action === 'skip') {
        setReasonPickerFor({workTaskId, action});
        return;
      }
      void act(workTaskId, action);
    },
    [act],
  );

  const onSaveNote = useCallback(
    async (workTaskId: number) => {
      const draft = (noteDrafts[workTaskId] ?? '').trim();
      if (draft === '') {
        setNoteErrors((e) => ({...e, [workTaskId]: 'Write something before saving.'}));
        return;
      }
      if (draft.length > NOTE_MAX_LENGTH) {
        setNoteErrors((e) => ({...e, [workTaskId]: 'Notes can be up to 1,000 characters.'}));
        return;
      }
      if (savingNoteFor !== null) return;
      setNoteErrors((e) => ({...e, [workTaskId]: null}));
      setSavingNoteFor(workTaskId);
      try {
        await recordEvent({workTaskId, eventType: 'note', clientEventId: newClientEventId(), note: draft});
        setNoteDrafts((d) => ({...d, [workTaskId]: ''}));
        void logEvent({feature: 'APP-2', step: 'note_save', outcome: 'success', entityType: 'work_task', entityId: workTaskId});
        await refresh();
      } catch (err) {
        const perr = err instanceof PerformRequestError ? err : null;
        const info = mapActionError({status: perr?.status, serverMessage: perr?.message ?? null, offline: perr?.offline ?? isOffline()});
        setNoteErrors((e) => ({...e, [workTaskId]: info.message})); // the typed draft is left in place — a failed save keeps the text
        void logEvent({
          feature: 'APP-2',
          step: 'note_save',
          outcome: 'failure',
          errorCode: info.code,
          message: info.message,
          entityType: 'work_task',
          entityId: workTaskId,
          correlationId: perr?.reference ?? null,
        });
      } finally {
        setSavingNoteFor(null);
      }
    },
    [noteDrafts, savingNoteFor, refresh],
  );

  // GAP-FIX W4 — day navigation. ‹ › step one calendar day; the
  // "next/last work" jump uses the published-days list so a performer
  // doesn't have to click through a quiet week to find their work.
  const days = useMemo(() => publishedDays(myDates), [myDates]);
  const shownDate = viewDate ?? serverToday;

  const goToDay = useCallback(
    (date: string) => {
      setView({type: 'today'});
      void logEvent({feature: 'APP-2', step: 'change_day', outcome: 'success', metadata: {date}});
      void load(date);
    },
    [load],
  );

  const diagnosis = useMemo(
    () => diagnoseEmptyDay({date: shownDate, today: serverToday, agentIds, days}),
    [shownDate, serverToday, agentIds, days],
  );

  const onOpenSession = useCallback((workItemId: number) => {
    void logEvent({feature: 'APP-2', step: 'open_session', outcome: 'success', entityType: 'work_item', entityId: workItemId});
    setSessionTab('overview'); // a genuinely different job always opens on Overview
    setView({type: 'session', workItemId});
  }, []);

  // COMM-1 story 06 — open the job a notice is about. A job that is not on this person's list today (closed,
  // or planned for another day) cannot be opened here: say so plainly instead of showing an empty screen.
  const openFromNotice = useCallback(
    (workItemId: number) => {
      if (sessions.some((s) => s.workItemId === workItemId)) {
        setNoticeBanner(null);
        setMainTab('today');
        onOpenSession(workItemId);
      } else {
        setNoticeBanner("That job isn't on your list for this day. It may have closed, or be planned for another day.");
      }
    },
    [sessions, onOpenSession],
  );

  // A link like /perform?job=<id> (from a notice) opens that job once Today has loaded.
  const [linkedJobHandled, setLinkedJobHandled] = useState(false);
  useEffect(() => {
    if (linkedJobHandled || phase !== 'ready') return;
    const raw = new URLSearchParams(window.location.search).get('job');
    setLinkedJobHandled(true);
    const id = Number(raw);
    // The link has done its job: take ?job= out of the address so a remount does not open it again.
    if (raw) window.history.replaceState(null, '', window.location.pathname);
    if (raw && Number.isInteger(id) && id > 0) {
      if (sessions.some((s) => s.workItemId === id)) onOpenSession(id);
      else {
        setNoticeBanner("That job isn't on your list for this day. It may have closed, or be planned for another day.");
        setMainTab('notices');
      }
    }
  }, [linkedJobHandled, phase, sessions, onOpenSession]);

  const onStartSession = useCallback(
    (workItemId: number) => {
      const session = sessions.find((s) => s.workItemId === workItemId);
      const firstTask = session?.items[0]?.subSteps[0]?.workTaskId;
      if (firstTask === undefined) return;
      void logEvent({feature: 'APP-2', step: 'start_session', outcome: 'success', entityType: 'work_item', entityId: workItemId});
      void act(firstTask, 'start');
    },
    [sessions, act],
  );

  const onFinishSession = useCallback((workItemId: number) => {
    void logEvent({feature: 'APP-2', step: 'finish_session', outcome: 'success', entityType: 'work_item', entityId: workItemId});
    setView({type: 'today'});
  }, []);

  // EXEC-1 (US-EXEC-1-08) — every branch below resolves to ONE `body`
  // JSX value instead of early-returning, so the offline banner can be
  // wrapped around all of them from a single place at the bottom,
  // rather than seven separate return sites each needing the same
  // wrapper (and each a chance to forget it).
  let body: React.ReactNode;

  if (mainTab === 'notices') {
    // COMM-1 story 06 — independent of Today's load state: the list has its own fetch.
    body = (
      <div className="min-h-screen bg-zinc-50 pb-16">
        <h1 className="border-b border-zinc-200 bg-white px-4 py-3 text-base font-semibold text-zinc-900">Notices</h1>
        <NoticesList
          items={notices.items}
          loading={notices.loading}
          error={notices.error}
          banner={noticeBanner}
          busyId={ackBusyId}
          onOpen={(n) => openFromNotice(n.job_id)}
          onAcknowledge={(n) => void gotIt(n.id)}
        />
      </div>
    );
  } else if (mainTab === 'profile') {
    // EXEC-1 (US-EXEC-1-09) — independent of `phase`: Profile needs no
    // fetch of its own, so it never waits on Today's load/error state.
    body = <PerformProfileScreen />;
  } else if (phase === 'loading') {
    body = <JobListSkeleton />;
  } else if (phase === 'error') {
    body = (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <p className="text-sm text-zinc-700">{loadError}</p>
          <button type="button" onClick={() => void load()} className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white">
            Try again
          </button>
        </div>
      </div>
    );
  } else {
    // Defensive fallback for both branches below: an item is never
    // actually removed from the frozen snapshot (same guarantee APP-1
    // already relies on), so `session`/`item`/`sub` should never be
    // missing in practice — but a merge must degrade to Today rather
    // than crash if a stale `view` ever outlives its target.
    const todayFallback = (
      <TodayScreen
        date={shownDate}
        isToday={shownDate === serverToday}
        sessions={sessions}
        diagnosis={diagnosis}
        onOpenSession={onOpenSession}
        onPrevDay={() => goToDay(addDays(shownDate, -1))}
        onNextDay={() => goToDay(addDays(shownDate, 1))}
        onGoToToday={() => goToDay(serverToday)}
        onJumpTo={goToDay}
      />
    );

    if (view.type === 'session') {
      const session = sessions.find((s) => s.workItemId === view.workItemId);
      body = !session ? (
        todayFallback
      ) : (
        <SessionScreen
          session={session}
          pending={pendingWorkTaskId !== null}
          offline={offline}
          activeTab={sessionTab}
          onChangeTab={setSessionTab}
          onBack={() => setView({type: 'today'})}
          onOpenStep={(workTaskId) => setView({type: 'step', workItemId: view.workItemId, workTaskId})}
          onStartSession={() => onStartSession(view.workItemId)}
          onFinishSession={() => onFinishSession(view.workItemId)}
          noteDrafts={noteDrafts}
          noteErrors={noteErrors}
          savingNoteFor={savingNoteFor}
          onChangeNoteDraft={(workTaskId, text) => setNoteDrafts((d) => ({...d, [workTaskId]: text}))}
          onSaveNote={(workTaskId) => void onSaveNote(workTaskId)}
        />
      );
    } else if (view.type === 'step') {
      const session = sessions.find((s) => s.workItemId === view.workItemId);
      const item = session?.items.find((i) => i.subSteps.some((s) => s.workTaskId === view.workTaskId));
      const sub = item?.subSteps.find((s) => s.workTaskId === view.workTaskId);
      if (!session || !item || !sub) {
        body = todayFallback;
      } else {
        const workTaskId = view.workTaskId;
        // EXEC-1 (US-EXEC-1-07) — "Step N of M" and the post-Done "Next step"
        // target, both derived from the SAME session the Overview tab's
        // "Continue" button already uses (`nextSubStepToWork`), so the two
        // screens never disagree about what's next.
        const allSteps = session.items.flatMap((i) => i.subSteps);
        const stepIndex = allSteps.findIndex((s) => s.workTaskId === workTaskId);
        const stepPosition = stepIndex >= 0 ? {index: stepIndex + 1, total: allSteps.length} : null;
        const continueTarget = nextSubStepToWork(session);
        body = (
          <StepScreen
            sub={sub}
            expectedMinutes={sub.expectedMinutes ?? item.scheduledMinutes}
            pending={pendingWorkTaskId === workTaskId}
            offline={offline}
            errorMessage={actionError?.workTaskId === workTaskId ? actionError.message : null}
            reasonPickerFor={reasonPickerFor?.workTaskId === workTaskId ? reasonPickerFor.action : null}
            noteDraft={noteDrafts[workTaskId] ?? ''}
            noteSaving={savingNoteFor === workTaskId}
            noteError={noteErrors[workTaskId] ?? null}
            stepPosition={stepPosition}
            continueLabel={continueTarget ? continueTarget.stageLabel || continueTarget.stageKey : null}
            onBack={() => setView({type: 'session', workItemId: view.workItemId})}
            onContinue={() => {
              if (continueTarget) setView({type: 'step', workItemId: view.workItemId, workTaskId: continueTarget.workTaskId});
              else setView({type: 'session', workItemId: view.workItemId});
            }}
            onTapAction={(action) => onTapAction(workTaskId, action)}
            onPickReason={(reasonCode) => void act(workTaskId, reasonPickerFor!.action, reasonCode)}
            onSkipWithoutReason={() => void act(workTaskId, 'skip')}
            onCancelReason={() => setReasonPickerFor(null)}
            onChangeNoteDraft={(text) => setNoteDrafts((d) => ({...d, [workTaskId]: text}))}
            onSaveNote={() => void onSaveNote(workTaskId)}
            workItemId={view.workItemId}
            onExceptionSent={() => void refresh()}
            timeWindow={session.timeWindow}
          />
        );
      }
    } else {
      body = todayFallback;
    }
  }

  return (
    <>
      {offline && <OfflineBanner />}
      {body}
      {/* EXEC-1 (US-EXEC-1-09) — stays visible on Today, Job and Step; each screen's own primary action bar already sits at `bottom-14` (not `bottom-0`) to clear this. */}
      <PerformTabBar active={mainTab} onChange={setMainTab} noticeCount={notices.count} />
    </>
  );
}

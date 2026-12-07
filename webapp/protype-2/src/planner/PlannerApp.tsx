import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Calendar, LayoutList, Hammer } from 'lucide-react';
import { Workspace, Timeline, Task, Agent, ViewMode, AppSettings } from './types';
import { DEFAULT_SETTINGS, DEFAULT_INPUT_TOKENS_PER_MINUTE, DEFAULT_OUTPUT_TOKENS_PER_MINUTE } from './data/initialData';
import {
  listWorkspaces, getBoard,
  createAgent, updateAgent, setWorkspaceAgentVisibility,
  createTimeline, updateTimeline, publishTimeline as publishTimelineApi, reorderTimeline, clearSlotReview, clearDayReview, getRepeatHistory,
  createTask, updateTask, placeTask, deleteAgent, deleteTimeline,
  putStartOverride, deleteStartOverride,
  listTemplates, createWorkspaceFromTemplate, createWorkspace, TemplateListEntry, SkippedAgent,
  updateWorkspace,
  scheduleCard, unscheduleWorkTask, BacklogCard,
  listTimeWindows, type RawTimeWindow,
  addJobToLiveDay, listLiveAdditions,
} from './plannerApi';
import { logEvent } from '../ops/logEvent';
import { formatMinutes } from './varianceDisplay';
import { adaptWorkspace, adaptBoard } from './plannerAdapter';
import { markedOnDay, publishReviewNotice } from './reviewModel';
import { jobDropAction, liveAddConfirmText, liveAddResultText, liveAdditionKeys, isAddedAfterLive, liveDayOverBy } from './liveAddModel';
import { repeatedFromText, type RepeatedFrom, type RepeatedTo } from './repeatPeriodsModel';
import { useAuth } from '../AuthContext';
import { canManageTeam } from '../team/teamModel';
import { indexWindowsByJob, formatDayShort } from './timeWindowModel';
import { calculateAgentDayLoad } from './utils/agentUtils';
import { windowEnd } from '../planTemplate';
import { SettingsModal } from './components/SettingsModal';
import { WorkspaceSettingsModal } from './components/WorkspaceSettingsModal';
import { AgentProfilesModal } from './components/AgentProfilesModal';
import { TemplatesModal } from './components/TemplatesModal';
import { RepeatPlanModal } from './components/RepeatPlanModal';
import { isRepeatPlanUiEnabled } from './repeatPreviewModel';
import { CreateWorkspaceModal } from './components/CreateWorkspaceModal';
import { JobsModal } from './components/JobsModal';
import { JobPanel } from './components/JobPanel';
import { placementsByJob, type Placement } from './jobScheduleModel';
import { initialBoardDay, workOutsidePlan, capacityFit, overloadMessage, localToday } from './boardModel';
import { JobsColumn } from './components/JobsColumn';
import { Header } from './components/Header';
import { ScheduleGrid } from './components/ScheduleGrid';
import { DayBoard } from './components/DayBoard';
import { BacklogDrawer } from './components/BacklogDrawer';
import { UnscheduleConfirmModal, type UnscheduleConfirmTarget } from './components/UnscheduleConfirmModal';
import { EditModal, ModalEntity } from './components/EditModal';
import { ComponentSheetModal } from './components/ComponentSheetModal';
import { getTimelineReadiness, formatMinutesToTime, parseTimeToMinutes } from './utils/planningLogic';
import { formatShortDate, generateDaysList, getDaysDifference } from './utils/dateUtils';
import { COPILOT_OFF_MESSAGE, isSwitchedOffCopilot } from './aiAgentModel';
import { useAccountCopilot } from './useAccountCopilot';
import { useIsPhone } from './phone/useIsPhone';
import { PhonePlanner } from './phone/PhonePlanner';
import { PhoneErrorBoundary } from './phone/PhoneErrorBoundary';
import { taskCreateBody } from './phone/phoneModel';

export default function PlannerApp() {
  const [dataLoaded, setDataLoaded] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [timelines, setTimelines] = useState<Timeline[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [activeTimelineId, setActiveTimelineId] = useState<string | null>(null);

  // Agent-centric state
  // PUX-3-01 — replaced on load by `initialBoardDay`; today until then.
  const [activeDay, setActiveDay] = useState<string>(() => localToday());
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null);
  const [focusedAgentId, setFocusedAgentId] = useState<string | null>(null);

  // Edit Modal State (replaces right-hand inspector panel)
  const [activeModalEntity, setActiveModalEntity] = useState<ModalEntity | null>(null);
  const [acknowledgedTaskId, setAcknowledgedTaskId] = useState<string | null>(null);
  const [backlogPlacementConfirmation, setBacklogPlacementConfirmation] = useState<string | null>(null);

  // View mode ('plan' | 'schedule')
  const [viewMode, setViewMode] = useState<ViewMode>('plan');

  // Component Sheet Modal state
  const [isComponentSheetOpen, setIsComponentSheetOpen] = useState(false);

  // Workspace settings (cost rates + model pricing)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isWorkspaceSettingsOpen, setIsWorkspaceSettingsOpen] = useState(false);
  const [isAgentProfilesOpen, setIsAgentProfilesOpen] = useState(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [isRepeatOpen, setIsRepeatOpen] = useState(false);
  // REPEAT-1 story 06 — where the open plan came from and what was repeated from it. Only read while the repeat action is switched on.
  const [repeatHistory, setRepeatHistory] = useState<{from: RepeatedFrom | null; to: RepeatedTo[]} | null>(null);
  const [repeatHistoryNonce, setRepeatHistoryNonce] = useState(0);
  // GAP-FIX W1 — the screen that turns a map into real work.
  // PUX-1 — the Jobs modal is only the list of jobs now; one job opens in
  // the side panel (`openJobId`).
  const [isJobsOpen, setIsJobsOpen] = useState(false);
  // PUX-1 — the one job shown in the side panel, opened from every job surface.
  const [openJobId, setOpenJobId] = useState<number | null>(null);
  // PUX-2/-4 — the job being dragged right now, for fit hints on the board.
  const [dragJob, setDragJob] = useState<{workItemId: number; minutes: number} | null>(null);
  // PUX-4-02 — the one "are you sure?" before overloading someone.
  const [overloadAsk, setOverloadAsk] = useState<{message: string; resolve: (ok: boolean) => void} | null>(null);
  // DEMAND-1 story 05 — "add to the end of this live day?" (one question, Add / Cancel).
  const [liveAddAsk, setLiveAddAsk] = useState<{message: string; resolve: (ok: boolean) => void} | null>(null);
  // PUX-1-02 — the timeline ringed after "Where it's scheduled" jumps to it.
  const [highlightTimelineId, setHighlightTimelineId] = useState<string | null>(null);
  // BOARD-1 — the Jobs column refetches 559 whenever this changes; bumped
  // after every mutation that can move work on or off a day.
  const [jobsReloadNonce, setJobsReloadNonce] = useState(0);
  // BOARD-1 — the green twin of `actionError`: what a successful drop did.
  const [boardNotice, setBoardNotice] = useState<string | null>(null);

  // Drag tracking state across components
  const [isDraggingTaskFromTimeline, setIsDraggingTaskFromTimeline] = useState(false);

  // PLN-9 (US-PLN-9-03/04/05): every mutation below hits the real
  // backend, then refetches the whole board rather than hand-patching
  // local state — the same call Checkpoint 1 already proved derives
  // planned_start correctly. This is a deliberate simplification over
  // the old localStorage version's in-memory recompute helpers
  // (`recomputeTimelineTaskTimes`, `calculateTaskLanding`): the server
  // is the single source of truth for sequencing, derived start times
  // and effective assignees (CLAUDE.md: "reference, do not copy"), so
  // duplicating that math client-side would just be a second place for
  // it to drift out of sync.
  const [actionError, setActionError] = useState<string | null>(null);
  // COP-5 story 06 - a switched-off copilot is not given new work. The check is on the COLUMN
  // the work would land on; unknown (still loading / failed to load) never blocks.
  const accountCopilot = useAccountCopilot();
  const refuseCopilotOff = (agentId: string | undefined): boolean => {
    const agent = agentId ? agents.find(a => a.id === agentId) : undefined;
    if (!agent || !isSwitchedOffCopilot(agent, accountCopilot)) return false;
    setActionError(COPILOT_OFF_MESSAGE);
    setTimeout(() => setActionError(null), 6000);
    return true;
  };
  const refuseCopilotOffTimeline = (timelineId: string | undefined): boolean =>
    refuseCopilotOff(timelineId ? timelines.find(t => t.id === timelineId)?.agentId : undefined);

  // REPEAT-2 — archived plans are listed only when asked for. The ref is what every list reload
  // reads, so a reload started from an older render still honours the current choice.
  const [showArchived, setShowArchived] = useState(false);
  const showArchivedRef = useRef(false);
  const {user: signedInUser} = useAuth();
  const isAccountAdmin = canManageTeam(signedInUser);
  // MOB-1 — below 768px the planner renders its phone layout instead of the board.
  const isPhone = useIsPhone();

  const reportActionError = (err: unknown) => {
    setActionError(err instanceof Error ? err.message : 'Something went wrong — please try again.');
    setTimeout(() => setActionError(null), 6000);
  };

  // PLN-9 (US-PLN-9-02): real data, not localStorage. Two loads, same
  // shape the old `loadStoredData()` produced in one synchronous call —
  // this app never had a loading or error state before, because a
  // localStorage read cannot fail. Both are new here.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingBoard, setIsLoadingBoard] = useState(false);
  // TW-1 (US-TW-1-03) — every window in the active plan, refetched
  // alongside the board so a card's "outside time window" warning never
  // drifts from the board's own data. JobsModal reads this plan's windows
  // independently (its own open/close lifecycle); this copy is the
  // board's, kept in step with `refreshBoard`.
  const [windowsByJob, setWindowsByJob] = useState<Map<number, RawTimeWindow & {work_item_id: number}>>(new Map());

  // 1. Which plans does this account have? Picks the first as active,
  // same default behaviour as before.
  useEffect(() => {
    let cancelled = false;
    listWorkspaces(showArchivedRef.current)
      .then(({ workspaces: entries }) => {
        if (cancelled) return;
        const mapped = entries.map(adaptWorkspace);
        setWorkspaces(mapped);
        if (mapped.length > 0) setActiveWorkspaceId(mapped[0].id);
        else setDataLoaded(true); // nothing to load a board for
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load your plans.');
        setDataLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  // 2. Everything in the active plan, one request (PLN-8's board
  // endpoint) — agents, every timeline, every task (scheduled and
  // backlog), settings, models. Re-runs whenever the active plan
  // changes, which is also how a refresh-after-mutation will work
  // later: refetch the board, don't hand-patch local state.
  // The board loader is a stable callback; it reads the plan's dates through this.
  const workspacesRef = useRef<Workspace[]>([]);
  useEffect(() => {
    workspacesRef.current = workspaces;
  }, [workspaces]);

  const loadActiveBoard = useCallback((workspaceId: string, preserveView = false) => {
    setIsLoadingBoard(true);
    setLoadError(null);
    // DEMAND-1 story 05 — the "added after live" marks are a separate small read.
    // If it fails the board still loads; only the marks are missing.
    const additionsP = listLiveAdditions(Number(workspaceId)).catch(() => ({additions: []}));
    return Promise.all([getBoard(Number(workspaceId)), listTimeWindows(Number(workspaceId)), additionsP])
      .then(([board, windowData, additionData]) => {
        // BOARD-1: the board's linkedSteps are no longer kept here — the
        // slimmed Jobs modal stopped reading them, and each slot's own
        // job fields (jobTitle/workTaskId) already ride on the tasks.
        const { agents: a, timelines: tl, tasks: tk, settings: s } = adaptBoard(board);
        setAgents(a);
        setTimelines(tl);
        const addedKeys = liveAdditionKeys(additionData.additions ?? []);
        setTasks(tk.map((t) =>
          t.timelineId && isAddedAfterLive(addedKeys, t.timelineId, t.workItemId) ? {...t, addedAfterLive: true} : t,
        ));
        setSettings(s);
        setWindowsByJob(indexWindowsByJob(windowData.windows));

        // BOARD-1: only the INITIAL load (or a plan switch) may move the
        // view. A refresh after a write used to snap the board back to
        // the first timeline's day — so dropping a card on Tuesday
        // yanked the view to Monday and the card seemed to vanish.
        // PUX-3-01 — open on today if it is inside the plan, else the plan's
        // first day. It used to be the FIRST TIMELINE's day, which opened a
        // Nov 1–7 plan on Oct 27.
        if (!preserveView) {
          const ws = workspacesRef.current.find(w => w.id === workspaceId);
          const day = initialBoardDay(
            localToday(),
            ws?.planningWindowStart ?? '',
            ws?.planningWindowEnd ?? '',
            tl[0]?.plannedDate ?? null,
          );
          setActiveDay(day);
          const dayTl = tl.find(t => t.plannedDate === day) ?? null;
          setActiveTimelineId(dayTl?.id ?? null);
          if (dayTl?.agentId) setActiveAgentId(dayTl.agentId);
        }
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Could not load this plan.');
      })
      .finally(() => {
        setIsLoadingBoard(false);
        setDataLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    void loadActiveBoard(activeWorkspaceId);
  }, [activeWorkspaceId, loadActiveBoard]);

  // Re-pull the active board after a write succeeds. Deliberately does
  // NOT reset `dataLoaded`/show the full-screen spinner again — only
  // the small "Loading…" pill (already wired to `isLoadingBoard`)
  // appears, so a save doesn't blank the screen the user is looking at.
  const refreshBoard = useCallback(() => {
    if (!activeWorkspaceId) return Promise.resolve();
    return loadActiveBoard(activeWorkspaceId, true);
  }, [activeWorkspaceId, loadActiveBoard]);

  // Derived current workspace & agents
  const activeWorkspace = useMemo(() => {
    return workspaces.find(ws => ws.id === activeWorkspaceId) || null;
  }, [workspaces, activeWorkspaceId]);

  const agentsInActiveWs = useMemo(() => {
    return agents.filter(a => a.workspaceId === activeWorkspaceId);
  }, [agents, activeWorkspaceId]);

  const timelinesInActiveWs = useMemo(() => {
    return timelines.filter(tl => tl.workspaceId === activeWorkspaceId);
  }, [timelines, activeWorkspaceId]);

  const activeTimeline = useMemo(() => {
    return timelines.find(tl => tl.id === activeTimelineId) || null;
  }, [timelines, activeTimelineId]);

  const tasksInActiveTimeline = useMemo(() => {
    if (!activeTimelineId) return [];
    return tasks
      .filter(t => t.timelineId === activeTimelineId)
      .sort((a, b) => a.seq - b.seq);
  }, [tasks, activeTimelineId]);

  const backlogTasksInActiveWs = useMemo(() => {
    return tasks.filter(t => t.workspaceId === activeWorkspaceId && !t.timelineId);
  }, [tasks, activeWorkspaceId]);

  // PUX-1/-4 — where every job sits on this plan's board, from data already loaded.
  const jobPlacementMap = useMemo(
    () => placementsByJob(tasks.filter(t => t.workspaceId === activeWorkspaceId), timelinesInActiveWs, agentsInActiveWs),
    [tasks, activeWorkspaceId, timelinesInActiveWs, agentsInActiveWs],
  );

  // PUX-3-02 — days holding work that the week view can't show (outside the plan's dates).
  const outsidePlanWork = useMemo(
    () => workOutsidePlan(
      timelinesInActiveWs,
      tasks.filter(t => t.workspaceId === activeWorkspaceId),
      activeWorkspace?.planningWindowStart ?? '',
      activeWorkspace?.planningWindowEnd ?? '',
    ),
    [timelinesInActiveWs, tasks, activeWorkspaceId, activeWorkspace],
  );

  const openJob = useCallback((workItemId: number) => {
    setIsJobsOpen(false);
    setOpenJobId(workItemId);
  }, []);

  const closeJob = useCallback(() => setOpenJobId(null), []);

  // Active modal task id helper (highlighted row only while modal is open)
  const activeModalTaskId = activeModalEntity?.type === 'task' ? activeModalEntity.task.id : null;

  // Visible dates in planning window
  const visibleDates = useMemo(() => {
    const start = activeWorkspace?.planningWindowStart || '2026-10-12';
    const end = activeWorkspace?.planningWindowEnd || '2026-10-25';
    return generateDaysList(start, getDaysDifference(start, end));
  }, [activeWorkspace]);

  // The active workspace's throughput assumptions — the per-workspace half
  // of the cost inputs (rates are global).
  const activeThroughput = useMemo(() => ({
    inputTokensPerMinute: activeWorkspace?.inputTokensPerMinute ?? DEFAULT_INPUT_TOKENS_PER_MINUTE,
    outputTokensPerMinute: activeWorkspace?.outputTokensPerMinute ?? DEFAULT_OUTPUT_TOKENS_PER_MINUTE,
  }), [activeWorkspace]);

  // Handler: Update workspace-scoped settings (planning window + throughput)
  // Returns false on a rejected save so the modal stays open with the
  // user's edits intact, same contract as EditModal's handlers.
  const handleUpdateWorkspaceSettings = async (workspaceId: string, updates: Partial<Workspace>): Promise<boolean> => {
    try {
      await updateWorkspace(Number(workspaceId), {
        planning_window_start: updates.planningWindowStart,
        planning_window_end: updates.planningWindowEnd,
        input_tokens_per_minute: updates.inputTokensPerMinute,
        output_tokens_per_minute: updates.outputTokensPerMinute,
      });
      const { workspaces: entries } = await listWorkspaces(showArchivedRef.current);
      setWorkspaces(entries.map(adaptWorkspace));
      return true;
    } catch (err) {
      reportActionError(err);
      return false;
    }
  };

  useEffect(() => {
    if (!isRepeatPlanUiEnabled() || !activeWorkspaceId) {
      setRepeatHistory(null);
      return;
    }
    let alive = true;
    setRepeatHistory(null); // never show the previous plan's "Repeated from" while this one loads
    getRepeatHistory(Number(activeWorkspaceId))
      .then(h => { if (alive) setRepeatHistory({from: h.repeated_from, to: h.repeated_to}); })
      .catch(() => { if (alive) setRepeatHistory(null); });
    return () => { alive = false; };
  }, [activeWorkspaceId, repeatHistoryNonce]);

  // Handler: Select Workspace
  // PUX-3-01 — the board load that follows a plan switch picks the day
  // (`initialBoardDay`); this only clears the old plan's selection.
  const handleSelectWorkspace = (wsId: string) => {
    setActiveWorkspaceId(wsId);
    setActiveTimelineId(null);
    setActiveAgentId(null);
    setOpenJobId(null);
  };

  // US-PLN-9-07: a real plan is created from a template (PLAN-1's
  // instance endpoint), not from a bare name — the template supplies
  // the window length, default start time and accepted maps. Creating
  // or editing a TEMPLATE is explicitly deferred by this epic's own
  // scope table; this app only ever starts a plan from one that
  // already exists.
  const [isCreateWorkspaceModalOpen, setIsCreateWorkspaceModalOpen] = useState(false);
  const [templates, setTemplates] = useState<TemplateListEntry[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);

  const handleOpenCreateWorkspaceModal = () => {
    setIsCreateWorkspaceModalOpen(true);
    setIsLoadingTemplates(true);
    listTemplates()
      .then(({ templates: t }) => setTemplates(t))
      .catch(() => setTemplates([]))
      .finally(() => setIsLoadingTemplates(false));
  };

  const handleCreateWorkspaceFromTemplate = async (
    templateId: number,
    name: string,
    startDate: string,
  ): Promise<{ok: true; skippedAgents: SkippedAgent[]} | {ok: false}> => {
    try {
      const { workspace, skipped_agents } = await createWorkspaceFromTemplate(templateId, { name, start_date: startDate });
      const { workspaces: entries } = await listWorkspaces(showArchivedRef.current);
      setWorkspaces(entries.map(adaptWorkspace));
      setActiveTimelineId(null);
      setActiveWorkspaceId(String(workspace.id));
      return {ok: true, skippedAgents: skipped_agents};
    } catch (err) {
      reportActionError(err);
      return {ok: false};
    }
  };

  // "Start from scratch" (2026-10-17, founder request) — the plain
  // phase-3 create, no template: no maps, no agents, just a name and a
  // window. Reinstated as an explicit choice alongside "New Plan from
  // Template" rather than the only path, which PLN-9 had made it.
  const handleCreateBlankWorkspace = async (name: string, startDate: string, windowDays: number): Promise<boolean> => {
    try {
      const { workspace } = await createWorkspace({
        name,
        planning_window_start: startDate,
        planning_window_end: windowEnd(startDate, windowDays),
      });
      const { workspaces: entries } = await listWorkspaces(showArchivedRef.current);
      setWorkspaces(entries.map(adaptWorkspace));
      setActiveTimelineId(null);
      setActiveWorkspaceId(String(workspace.id));
      return true;
    } catch (err) {
      reportActionError(err);
      return false;
    }
  };

  // REPEAT-2 story 02 — show or hide archived plans in the plan list.
  const handleToggleShowArchived = (show: boolean) => {
    showArchivedRef.current = show;
    setShowArchived(show);
    listWorkspaces(show)
      .then(({ workspaces: entries }) => setWorkspaces(entries.map(adaptWorkspace)))
      .catch(reportActionError);
  };

  // REPEAT-2 stories 02-04 — after a plan was archived, restored or deleted: reload the list, and
  // leave a plan that is no longer in it.
  const handlePlanChanged = (what: 'archived' | 'restored' | 'deleted', workspaceId: string) => {
    listWorkspaces(showArchivedRef.current)
      .then(({ workspaces: entries }) => {
        const mapped = entries.map(adaptWorkspace);
        setWorkspaces(mapped);
        const stillListed = mapped.some(w => w.id === workspaceId);
        if (!stillListed) {
          setActiveTimelineId(null);
          setActiveAgentId(null);
          setActiveWorkspaceId(mapped.length > 0 ? mapped[0].id : '');
        }
        setRepeatHistoryNonce(n => n + 1);
        showBoardNotice(what === 'deleted' ? 'Plan deleted.' : what === 'archived' ? 'Plan archived. Tick "Show archived" in the plan list to see it.' : 'Plan restored.');
      })
      .catch(reportActionError);
  };

  // Handler: Rename Workspace
  const handleRenameWorkspace = (id: string, newName: string) => {
    updateWorkspace(Number(id), { name: newName })
      .then(() => listWorkspaces(showArchivedRef.current))
      .then(({ workspaces: entries }) => setWorkspaces(entries.map(adaptWorkspace)))
      .catch(reportActionError);
  };

  // PLN-9: deleting a PLAN is held for the same reason as deleting an
  // agent or a task — `functions/planner/delete_workspace_cascade.xs`
  // exists but is not pushed (CLAUDE.md: ask before any delete). The
  // old local-only version was the worst of the three: it asked "Delete
  // this workspace and all associated timelines?", removed the plan
  // from the list, and the plan was back on the next refresh. The
  // delete control is simply not rendered now (Header's
  // `onDeleteWorkspace` is optional), same precedent as EditModal's
  // `onDeleteAgent`.
  //
  // `handleUpdatePlanningWindow` used to live here too — dead code
  // (defined, never passed to anything) left over from an older header
  // popover that the Workspace Settings modal replaced. Removed rather
  // than wired, since the modal's own save path now covers it.

  // Agent Roster handlers (US-PLN-9-03)
  const handleToggleAgentVisibility = (agentId: string) => {
    const agent = agents.find(a => a.id === agentId);
    if (!agent) return;
    updateAgent(Number(agentId), { is_visible: !agent.isVisible })
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  const handleShowAllAgents = () => {
    if (!activeWorkspaceId) return;
    setWorkspaceAgentVisibility(Number(activeWorkspaceId), true)
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // The backend's bulk endpoint is a plain "everyone visible/hidden" —
  // it has no notion of "except the one I'm looking at". This UI's own
  // "hide all" has always meant that exception, so it stays a
  // two-step client action: hide everyone, then show the one(s) the
  // user is actively focused on back.
  const handleHideAllAgents = () => {
    if (!activeWorkspaceId) return;
    const keepVisibleIds = new Set([activeAgentId, focusedAgentId].filter((id): id is string => !!id));
    setWorkspaceAgentVisibility(Number(activeWorkspaceId), false)
      .then(() => Promise.all([...keepVisibleIds].map(id => updateAgent(Number(id), { is_visible: true }))))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  const handleOpenAddAgentModal = () => {
    setActiveModalEntity({
      type: 'agent',
      agent: null,
    });
  };

  const handleOpenEditAgentModal = (agentId: string) => {
    const agent = agents.find(a => a.id === agentId);
    if (!agent) return;
    setActiveModalEntity({
      type: 'agent',
      agent,
    });
  };

  // Returns `false` on a rejected save so EditModal keeps the form open
  // with the user's typing intact instead of closing as if it worked.
  // GAP-FIX W2 — `user_id` now travels with every agent save.
  //
  // CREATE IS TWO CALLS, ON PURPOSE. `POST workspace/{id}/agent` (535)
  // has never accepted `user_id`; only the PATCH (536) does, with its
  // own tenancy (E-PLN-010) and one-login-per-plan (E-PLN-011) checks.
  // Rather than copy those two rules into a second endpoint — the one
  // duplication CLAUDE.md singles out as the kind that eventually
  // disagrees with itself — the create posts the agent and then links
  // the login through the endpoint that already owns the rule. If the
  // link is refused, the agent still exists WITHOUT a login and the
  // W2 warning on it says exactly that, so the half-done state is
  // visible rather than silent.
  const handleSaveAgent = async (
    agentId: string | null,
    updates: { name: string; kind: 'person' | 'ai'; color: string; dailyCapacityHours: number; modelId?: string; userId?: string }
  ): Promise<boolean> => {
    // '' / undefined means "no login" — 0 is the backend's own sentinel
    // for that, and sending it explicitly is how a link gets CLEARED.
    // COP-5 story 06: the dialog already resolved WHO (a person's login, or the account copilot
    // for an AI column) through aiAgentModel.agentUserIdToSave - one rule, not two.
    // Review R3: `userId` left out entirely means "leave the login as it is" - `user_id` is then
    // not sent, and endpoint 536 keeps what is stored.
    const keepLogin = updates.userId === undefined;
    const nextUserId = updates.userId ? Number(updates.userId) : 0;
    try {
      if (agentId) {
        await updateAgent(Number(agentId), {
          name: updates.name,
          kind: updates.kind,
          color: updates.color,
          daily_capacity_hours: updates.dailyCapacityHours,
          model_id: updates.kind === 'ai' && updates.modelId ? Number(updates.modelId) : 0,
          ...(keepLogin ? {} : {user_id: nextUserId}),
        });
      } else {
        if (!activeWorkspaceId) return false;
        const { agent } = await createAgent(Number(activeWorkspaceId), {
          name: updates.name,
          kind: updates.kind,
          color: updates.color || undefined,
          daily_capacity_hours: updates.dailyCapacityHours,
          model_id: updates.kind === 'ai' && updates.modelId ? Number(updates.modelId) : undefined,
        });
        setActiveAgentId(String(agent.id));
        if (nextUserId !== 0) {
          try {
            await updateAgent(agent.id, { user_id: nextUserId });
          } catch (linkErr) {
            await refreshBoard();
            reportActionError(linkErr);
            return true; // the agent IS created; only the link failed
          }
        }
      }
      await refreshBoard();
      return true;
    } catch (err) {
      reportActionError(err);
      return false;
    }
  };

  // PLN-5 (US-PLN-5-04) — wired 2026-10-16, once the founder approved
  // the two non-destructive deletes. No task is ever lost: the
  // server returns the agent's work to the backlog first. An agent
  // with recorded work is refused by the server (E-P3A-002) and that
  // message surfaces in the toast.
  const handleDeleteAgent = (agentId: string) => {
    deleteAgent(Number(agentId))
      .then(({ tasks_returned }) => {
        if (activeAgentId === agentId) setActiveAgentId(null);
        if (focusedAgentId === agentId) setFocusedAgentId(null);
        setActiveModalEntity(null);
        if (tasks_returned > 0) {
          setBacklogPlacementConfirmation(
            `${tasks_returned} task${tasks_returned === 1 ? '' : 's'} moved to Unscheduled`
          );
          setTimeout(() => setBacklogPlacementConfirmation(null), 4000);
        }
        return refreshBoard();
      })
      .catch(reportActionError);
  };

  // PLN-6 (US-PLN-6-05) — same approval, same guarantee: the day goes,
  // its tasks return to Unscheduled. A published day is refused by the
  // server (E-P3A-003).
  const handleDeleteTimeline = (timelineId: string) => {
    deleteTimeline(Number(timelineId))
      .then(({ tasks_returned }) => {
        if (activeTimelineId === timelineId) setActiveTimelineId(null);
        setActiveModalEntity(null);
        if (tasks_returned > 0) {
          setBacklogPlacementConfirmation(
            `${tasks_returned} task${tasks_returned === 1 ? '' : 's'} moved to Unscheduled`
          );
          setTimeout(() => setBacklogPlacementConfirmation(null), 4000);
        }
        return refreshBoard();
      })
      .catch(reportActionError);
  };

  // Open Task Edit Modal
  const handleOpenTaskEditModal = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    if (task.timelineId) {
      const tl = timelines.find(t => t.id === task.timelineId) || null;
      const tlTasks = tasks
        .filter(t => t.timelineId === task.timelineId)
        .sort((a, b) => a.seq - b.seq);
      const taskIndex = tlTasks.findIndex(t => t.id === taskId);

      let prevTaskEnd: string | undefined = undefined;
      if (taskIndex > 0) {
        const prev = tlTasks[taskIndex - 1];
        if (prev.planned_start) {
          const prevStartM = parseTimeToMinutes(prev.planned_start);
          if (prevStartM !== null) {
            prevTaskEnd = formatMinutesToTime(prevStartM + prev.duration);
          }
        }
      }

      let nextTaskStart: string | undefined = undefined;
      if (taskIndex < tlTasks.length - 1) {
        const next = tlTasks[taskIndex + 1];
        if (next.planned_start) {
          nextTaskStart = next.planned_start;
        }
      }

      setActiveModalEntity({
        type: 'task',
        task,
        timeline: tl,
        totalTasksInTimeline: tlTasks.length,
        prevTaskEnd,
        nextTaskStart,
      });
    } else {
      setActiveModalEntity({
        type: 'task',
        task,
        timeline: null,
        totalTasksInTimeline: 0,
      });
    }
  };

  // Open Timeline Edit Modal
  const handleOpenTimelineEditModal = (timelineId?: string) => {
    const tlId = timelineId || activeTimelineId;
    if (!tlId) return;
    const tl = timelines.find(t => t.id === tlId);
    if (!tl) return;
    const tlTasks = tasks.filter(t => t.timelineId === tl.id).sort((a, b) => a.seq - b.seq);

    setActiveModalEntity({
      type: 'timeline',
      timeline: tl,
      tasksInTimeline: tlTasks,
      planningWindowStart: activeWorkspace?.planningWindowStart || '2026-10-12',
      planningWindowEnd: activeWorkspace?.planningWindowEnd || '2026-10-25',
    });
  };

  // Save Task from Modal — EditModal's own form only ever sends title,
  // duration, assignee, status, notes, needsInfoReason, and (SCHED-2) a
  // start override: never timelineId/seq (moving a task is always
  // `task/place`, never this).
  //
  // The assignee field is free text ("inherits timeline assignee if
  // blank"), but the backend only takes an `assignee_agent_id` int
  // override. Blank clears the override (0); a name that matches an
  // agent in this plan resolves to that override; anything else can't
  // be saved as a real override, so the save is refused client-side
  // rather than silently dropped.
  const handleSaveTaskFromModal = async (taskId: string, updates: Partial<Task>): Promise<boolean> => {
    const target = tasks.find(t => t.id === taskId);
    const nextAssignee = (updates.assignee ?? '').trim();
    let assigneeAgentId: number | undefined;
    if (nextAssignee !== (target?.assignee ?? '').trim()) {
      if (nextAssignee === '') {
        assigneeAgentId = 0;
      } else {
        const match = agentsInActiveWs.find(a => a.name === nextAssignee);
        if (!match) {
          reportActionError(new Error(`No one in this plan is named "${nextAssignee}" — pick an existing agent's name, or leave it blank to inherit the day's assignee.`));
          return false;
        }
        // Final review R12: handing a task to a switched-off copilot was not guarded here.
        if (refuseCopilotOff(match.id)) return false;
        assigneeAgentId = Number(match.id);
      }
    }
    try {
      await updateTask(Number(taskId), {
        title: updates.title,
        duration_minutes: updates.duration,
        notes: updates.notes,
        status: updates.status,
        needs_info_reason: updates.needsInfoReason ?? '',
        ...(assigneeAgentId !== undefined ? { assignee_agent_id: assigneeAgentId } : {}),
      });
      // SCHED-2 — the start is its own endpoint (a side table), applied after
      // the task's own fields. undefined = untouched, '' = back to computed.
      if (updates.startOverride !== undefined) {
        if (updates.startOverride === '') await deleteStartOverride(Number(taskId));
        else await putStartOverride(Number(taskId), { start_time: updates.startOverride });
      }
      await refreshBoard();
      setAcknowledgedTaskId(taskId);
      setTimeout(() => setAcknowledgedTaskId(null), 2500);
      return true;
    } catch (err) {
      reportActionError(err);
      return false;
    }
  };

  // Save Timeline from Modal — only start time and date are editable
  // here; moving to a different agent is the grid's own drag gesture
  // (handleMoveTimelineCell).
  const handleSaveTimelineFromModal = async (timelineId: string, updates: Partial<Timeline>): Promise<boolean> => {
    try {
      await updateTimeline(Number(timelineId), {
        start_time: updates.startTime,
        planned_date: updates.plannedDate,
      });
      await refreshBoard();
      return true;
    } catch (err) {
      reportActionError(err);
      return false;
    }
  };

  // Request confirmation before publishing a single timeline (Story G1).
  // Publish triggers real downstream execution, so this always interposes
  // a one-sentence confirmation naming the agent it goes to.
  const handleRequestPublishConfirm = (timelineId: string) => {
    const tl = timelines.find(t => t.id === timelineId);
    if (!tl) return;
    const agent = agents.find(a => a.id === tl.agentId);
    setActiveModalEntity({
      type: 'publish_confirm',
      timeline: tl,
      agentName: agent?.name || tl.assignee || 'the assigned agent',
      // GAP-FIX W2 — an unknown agent is treated as "has a login" so a
      // lookup miss never invents a scary warning out of nothing.
      agentHasLogin: agent ? Boolean(agent.userId) : true,
    });
  };

  // Publish Timeline (LIVE-1). The server re-checks readiness itself and
  // returns every blocker at once (its own doc comment) — the client
  // check here is only to avoid an obviously-futile request.
  const handlePublishTimeline = (timelineId: string) => {
    const tl = timelines.find(t => t.id === timelineId);
    if (!tl) return;
    const tlTasks = tasks.filter(t => t.timelineId === tl.id);
    const readiness = getTimelineReadiness(tl, tlTasks, activeWorkspace);
    if (!readiness.ready) return;
    // Final review R12: publishing a day gives its work to that column's identity.
    if (refuseCopilotOff(tl.agentId)) return;
    // REPEAT-1 story 05: publishing is never blocked by a copied slot nobody has looked at (D-8),
    // but the planner is told how many there are. Publishing clears those marks on the server.
    const unreviewed = markedOnDay(tasks, tl.id);
    if (unreviewed > 0 && !confirm(publishReviewNotice(unreviewed))) return;
    publishTimelineApi(Number(timelineId))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // REPEAT-1 story 05: "Reviewed" on one slot, or on a whole day. The server keeps who and when.
  const handleClearTaskReview = (taskId: string) => {
    clearSlotReview(Number(taskId))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  const handleClearDayReview = (timelineId: string) => {
    clearDayReview(Number(timelineId))
      .then(res => {
        // The server re-counts after clearing; anything still open means the clear did not finish.
        if ((res?.still_open ?? 0) > 0) {
          reportActionError(new Error(`${res.still_open} slot${res.still_open === 1 ? '' : 's'} on this day still need review. Try "Reviewed" again.`));
          void logEvent({feature: 'REPEAT-1', step: 'plan.review_cleared', outcome: 'failure', severity: 'warn', message: 'Day review clear left marks open.', entityType: 'planner_timeline', entityId: Number(timelineId)});
        }
        return refreshBoard();
      })
      .catch(reportActionError);
  };

  // Republish Timeline (REPUB-1). The SAME endpoint as the first
  // publish — the server tells the two cases apart itself and refuses
  // (E-LIVE-007) once the agent has recorded any activity. This always
  // confirms first, because a republish replaces what the performer is
  // currently looking at; the button itself is only ever shown/enabled
  // when `canRepublish(tl)` is true, so a race between load and click
  // is the one way this call can still be refused — handled the same
  // as any other reportActionError.
  const handleRepublishTimeline = (timelineId: string) => {
    const tl = timelines.find(t => t.id === timelineId);
    if (!tl) return;
    if (refuseCopilotOff(tl.agentId)) return;
    const agent = agents.find(a => a.id === tl.agentId);
    const ok = confirm(
      `Republish this day for ${agent?.name || tl.assignee || 'the assigned agent'}? ` +
      `They will see this updated plan instead of what they have now.`
    );
    if (!ok) return;
    publishTimelineApi(Number(timelineId))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // PLN-9: there is no "unpublish" on the backend (LIVE-1's own design —
  // once live, the planner keeps editing the SAME published day forward,
  // with every change logged rather than the day reverting to draft;
  // that logging is VAR-1/LOG-1 territory, out of this epic's scope).
  // The UI's "Reopen to edit" buttons stay in place but can't actually
  // revert anything yet, so this just says so instead of lying about it.
  const handleReopenTimeline = (_timelineId: string) => {
    reportActionError(new Error('Reopening a published day isn’t available yet — ask the founder.'));
  };

  // Reorder Tasks within Timeline (PLN-7: exact permutation of this
  // day's own task ids; the server refuses and writes nothing on a
  // partial or foreign id, so the client doesn't need to pre-check).
  const handleReorderTasks = (timelineId: string, reorderedTasks: Task[]) => {
    reorderTimeline(Number(timelineId), reorderedTasks.map(t => Number(t.id)))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Add Task directly into timeline
  const handleAddTaskToTimeline = (
    timelineId: string,
    title: string,
    _plannedStart: string,
    duration: number,
    assignee?: string
  ) => {
    if (!activeWorkspaceId || !timelineId) return;
    if (refuseCopilotOffTimeline(timelineId)) return;
    const agentOverride = assignee ? agentsInActiveWs.find(a => a.name === assignee) : undefined;
    if (agentOverride && refuseCopilotOff(agentOverride.id)) return;
    createTask(Number(activeWorkspaceId), taskCreateBody(title, duration, timelineId, agentOverride?.id))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // MOB-1 (US-MOB-1-03) — the phone's "+ Add task": the SAME create request
  // as the column's inline add (taskCreateBody), after the same idempotent
  // "open this person's day" the board's no-timeline path uses. Returns the
  // message instead of toasting it, so the phone sheet can keep the typing
  // and show the reason beside the form.
  const handlePhoneAddTask = async (agentId: string, day: string, title: string, minutes: number): Promise<string | null> => {
    if (!activeWorkspaceId) return 'Open a plan first.';
    const agent = agents.find(a => a.id === agentId);
    if (agent && isSwitchedOffCopilot(agent, accountCopilot)) return COPILOT_OFF_MESSAGE;
    try {
      const { timeline } = await createTimeline(Number(activeWorkspaceId), Number(agentId), day);
      await createTask(Number(activeWorkspaceId), taskCreateBody(title, minutes, String(timeline.id)));
      await refreshBoard();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Something went wrong — please try again.';
    }
  };

  // Move Task to Backlog (PLN-7's `place`, destination omitted).
  const handleMoveTaskToBacklog = (taskId: string) => {
    placeTask(Number(taskId), {})
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Move Task across Agent Day Columns (DayBoard drag) — lands at a
  // specific index within an EXISTING timeline.
  const handleMoveTaskToAgentDayTimeline = (
    taskId: string,
    targetTimelineId: string,
    targetIndex: number
  ) => {
    if (refuseCopilotOffTimeline(targetTimelineId)) return;
    placeTask(Number(taskId), { timeline_id: Number(targetTimelineId), index: targetIndex })
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Move a task that's already on a timeline to a different agent/day
  // (Epic E3's "Move…" menu action). `createTimeline` is idempotent — if
  // that agent already has a day started, it just returns it.
  const handleMoveTaskToAgentDay = (taskId: string, agentId: string, day: string) => {
    if (!activeWorkspaceId) return;
    if (refuseCopilotOff(agentId)) return;
    createTimeline(Number(activeWorkspaceId), Number(agentId), day)
      .then(({ timeline }) => placeTask(Number(taskId), { timeline_id: timeline.id }))
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Pull Task from Backlog into Timeline (or reorder within one, when
  // targetTimelineId is omitted — defaults to the active timeline).
  const handlePullToTimeline = (
    taskId: string,
    targetTimelineId?: string,
    targetIndex?: number
  ) => {
    const tlId = targetTimelineId || activeTimelineId;
    if (!tlId) return;
    if (refuseCopilotOffTimeline(tlId)) return;
    placeTask(Number(taskId), { timeline_id: Number(tlId), ...(targetIndex !== undefined ? { index: targetIndex } : {}) })
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Add a backlog task to a chosen agent's timeline on a chosen day, from
  // the Backlog drawer's "Add to timeline..." picker. Creates the
  // timeline if that agent doesn't have one on that day yet (idempotent),
  // then shows a brief confirmation of exactly where the task landed.
  const handleAddBacklogTaskToAgentDay = (
    taskId: string,
    agentId: string,
    day: string,
    targetIndex?: number
  ) => {
    if (!activeWorkspaceId) return;
    const agent = agents.find(a => a.id === agentId);
    if (!agent) return;
    if (refuseCopilotOff(agentId)) return;
    createTimeline(Number(activeWorkspaceId), Number(agentId), day)
      .then(({ timeline }) =>
        placeTask(Number(taskId), { timeline_id: timeline.id, ...(targetIndex !== undefined ? { index: targetIndex } : {}) })
      )
      .then(({ moved }) => {
        setBacklogPlacementConfirmation(`Added to ${agent.name} · ${formatShortDate(day)}, step ${moved.clamped_index + 1}`);
        setTimeout(() => setBacklogPlacementConfirmation(null), 3500);
        return refreshBoard();
      })
      .catch(reportActionError);
  };

  // GAP-FIX W1 — "which day does this step go on?" resolved to a real
  // timeline id, creating the day if it isn't there yet.
  //
  // `createTimeline` is IDEMPOTENT server-side (PLN-6): an existing
  // (agent, date) row comes back as `created: false`, never duplicated.
  // That is why this can be called blind, and why the rule lives here
  // rather than in the modal — nothing else should hold a second
  // opinion about how a day gets opened.
  const handleEnsureTimeline = async (agentId: string, date: string): Promise<string | null> => {
    if (!activeWorkspaceId) return null;
    if (refuseCopilotOff(agentId)) return null;
    try {
      const { timeline } = await createTimeline(Number(activeWorkspaceId), Number(agentId), date);
      return String(timeline.id);
    } catch (err) {
      reportActionError(err);
      return null;
    }
  };

  // ── BOARD-1 — the Jobs column's one write path ─────────────────────
  //
  // Drag and the "Place…" button both end here (D-3/D-4: one rule, two
  // gestures): the SAME `scheduleCard` (583) the old modal form called,
  // through the SAME idempotent ensure-day. The server re-checks every
  // refusal (published day, already scheduled, tenancy) regardless of
  // what the drop target believed.
  const bumpJobsColumn = () => setJobsReloadNonce((n) => n + 1);

  // PUX-1-02 — "Where it's scheduled" → show that day on the board and ring it.
  const handleJumpToPlacement = (p: Placement) => {
    const tl = timelines.find(t => t.id === p.timelineId);
    setViewMode('plan');
    setFocusedAgentId(null);
    setActiveDay(p.date);
    setActiveTimelineId(p.timelineId);
    if (tl?.agentId) setActiveAgentId(tl.agentId);
    setHighlightTimelineId(p.timelineId);
    setTimeout(() => setHighlightTimelineId((cur) => (cur === p.timelineId ? null : cur)), 2500);
  };

  const showBoardNotice = (message: string) => {
    setBoardNotice(message);
    setTimeout(() => setBoardNotice(null), 6000);
  };

  const scheduleCardOnTimeline = async (workItemId: number, lensKey: string, timelineId: string): Promise<boolean> => {
    try {
      const result = await scheduleCard({
        work_item_id: workItemId,
        lens_key: lensKey,
        timeline_id: Number(timelineId),
      });
      showBoardNotice(
        `${result.step_count} step${result.step_count === 1 ? '' : 's'} placed as one card (${formatMinutes(result.scheduled_minutes)}). Publish the day to send it to Execution.`,
      );
      bumpJobsColumn();
      await refreshBoard();
      return true;
    } catch (err) {
      // E-BLK-001 / E-SCHED-001/002/008 already say what to do — shown as-is.
      reportActionError(err);
      // OBS-1: a drop that fell over is an event, not just a toast.
      void logEvent({
        feature: 'BOARD-1',
        step: 'card_drop',
        outcome: 'failure',
        severity: 'warn',
        message: err instanceof Error ? err.message : String(err),
        entityType: 'work_item',
        entityId: workItemId,
      });
      return false;
    }
  };

  // PUX-4-02 — warn, never block: a drop that would take someone past their
  // daily capacity asks once; a drop that fits never asks. Capacity is not a
  // server rule (founder's call, EPIC-PUX-4 §7), so this lives only here.
  const confirmIfOverload = (agentId: string, day: string, minutes: number): Promise<boolean> => {
    const agent = agentsInActiveWs.find(a => a.id === agentId);
    if (!agent || !minutes) return Promise.resolve(true);
    const load = calculateAgentDayLoad(agent, day, timelinesInActiveWs, tasks);
    const fit = capacityFit(load.totalMinutes, load.capacityHours, minutes);
    if (fit.state === 'fits') return Promise.resolve(true);
    return new Promise<boolean>((resolve) =>
      setOverloadAsk({message: overloadMessage(agent.name, fit, load.capacityHours), resolve}),
    );
  };

  const answerOverload = (ok: boolean) => {
    overloadAsk?.resolve(ok);
    setOverloadAsk(null);
  };

  // ── DEMAND-1 story 05 — a job onto a LIVE day: staple it to the bottom ──
  //
  // A published day can't be re-planned once work starts (E-LIVE-007), so a
  // job dropped or placed on one is ADDED to the end instead (747 →
  // planner_ops/add_job_to_live_day, the order inbox's door). One question
  // first; the server re-checks every rule and its sentence is shown as is.
  const answerLiveAdd = (ok: boolean) => {
    liveAddAsk?.resolve(ok);
    setLiveAddAsk(null);
  };

  const addJobToLiveDayFlow = async (workItemId: number, timeline: Timeline, jobTitle: string): Promise<boolean> => {
    const agent = agentsInActiveWs.find(a => a.id === timeline.agentId);
    const agentName = agent?.name ?? 'this person';
    const isSelf = !!agent?.userId && signedInUser?.id != null && String(agent.userId) === String(signedInUser.id);
    const ok = await new Promise<boolean>((resolve) =>
      setLiveAddAsk({message: liveAddConfirmText({jobTitle, agentName, date: timeline.plannedDate, isSelf}), resolve}),
    );
    if (!ok) return false;
    try {
      const result = await addJobToLiveDay(Number(timeline.id), {work_item_id: workItemId});
      const over = agent ? liveDayOverBy(result.day_total_minutes ?? 0, Math.round((agent.dailyCapacityHours ?? 0) * 60)) : 0;
      showBoardNotice(
        liveAddResultText(result, agentName, isSelf) +
        (over > 0 ? ` The day is now over its hours by ${formatMinutes(over)}.` : ''),
      );
      bumpJobsColumn();
      await refreshBoard();
      return true;
    } catch (err) {
      // E-DEMAND-001/005/006/007/008, E-SCHED-008 already say what to do — shown as-is.
      reportActionError(err);
      void logEvent({
        feature: 'DEMAND-1',
        step: 'live_day_add',
        outcome: 'failure',
        severity: 'warn',
        message: err instanceof Error ? err.message : String(err),
        entityType: 'planner_timeline',
        entityId: Number(timeline.id),
      });
      return false;
    }
  };

  const handleDropJobCard = (payload: {workItemId: number; lensKey: string}, timelineId: string) => {
    const minutes = dragJob?.workItemId === payload.workItemId ? dragJob.minutes : 0;
    setDragJob(null);
    if (refuseCopilotOffTimeline(timelineId)) return;
    const tl = timelines.find(t => t.id === timelineId);
    if (tl && jobDropAction(tl.status) === 'add_to_live') {
      void addJobToLiveDayFlow(payload.workItemId, tl, '');
      return;
    }
    void (async () => {
      if (tl && !(await confirmIfOverload(tl.agentId, tl.plannedDate, minutes))) return;
      await scheduleCardOnTimeline(payload.workItemId, payload.lensKey, timelineId);
    })();
  };

  // A drop on an agent with no day yet: the board shows one day at a
  // time, so the day is the active one, created idempotently first.
  const handleDropJobCardOnNewDay = (payload: {workItemId: number; lensKey: string}, agentId: string) => {
    const minutes = dragJob?.workItemId === payload.workItemId ? dragJob.minutes : 0;
    setDragJob(null);
    if (refuseCopilotOff(agentId)) return;
    void (async () => {
      if (!(await confirmIfOverload(agentId, activeDay, minutes))) return;
      const timelineId = await handleEnsureTimeline(agentId, activeDay);
      if (timelineId) await scheduleCardOnTimeline(payload.workItemId, payload.lensKey, timelineId);
    })();
  };

  // The click path (US-02's "Place…"), with the card's own who/day picks.
  const handlePlaceJobCard = async (card: BacklogCard, agentId: string, day: string): Promise<boolean> => {
    if (refuseCopilotOff(agentId)) return false;
    // DEMAND-1 story 05 — that person's day is already live: add to its end instead.
    const liveTl = timelines.find(t => t.agentId === agentId && t.plannedDate === day && t.workspaceId === activeWorkspaceId);
    if (liveTl && jobDropAction(liveTl.status) === 'add_to_live') {
      return addJobToLiveDayFlow(card.work_item_id, liveTl, card.job_title ?? '');
    }
    if (!(await confirmIfOverload(agentId, day, card.expected_minutes ?? 0))) return false;
    const timelineId = await handleEnsureTimeline(agentId, day);
    if (!timelineId) return false;
    return scheduleCardOnTimeline(card.work_item_id, card.lens_key, timelineId);
  };

  // US-03 — release a slot's whole card back to Unscheduled. The server
  // refuses on a published day (E-SCHED-006) or once anything was
  // recorded (E-SCHED-007); both sentences shown as-is. Returns the
  // promise so `handleConfirmUnschedule` (QUE-1) can await it and hold
  // the confirmation dialog open until the server actually answers —
  // one rule, not a copy of it.
  const handleUnscheduleJobSlot = (workTaskId: number) => {
    return unscheduleWorkTask(workTaskId).then((result) => {
      const released = result.released_count ?? 0;
      showBoardNotice(
        result.already_unscheduled
          ? 'That work was already waiting for a day.'
          : `${released} step${released === 1 ? '' : 's'} back in Unscheduled. Nothing about the work itself changed.`,
      );
      bumpJobsColumn();
      return refreshBoard();
    });
  };

  // QUE-1 (US-QUE-1-05/06) — the "are you sure" the founder asked for
  // before a job slot leaves a day, whether that came from a drag back
  // onto Unscheduled or the day slot's own "Unschedule" menu item. Both
  // paths end here; see `UnscheduleConfirmModal` and `classifyUnscheduleTarget`.
  const [unscheduleConfirmTarget, setUnscheduleConfirmTarget] = useState<UnscheduleConfirmTarget | null>(null);
  const [isUnscheduling, setIsUnscheduling] = useState(false);

  const handleRequestUnscheduleJobSlot = (workTaskId: number, jobTitle: string, dayLabel: string) => {
    setUnscheduleConfirmTarget({workTaskId, jobTitle, dayLabel});
  };

  const handleCancelUnscheduleConfirm = () => setUnscheduleConfirmTarget(null);

  const handleConfirmUnschedule = async () => {
    if (!unscheduleConfirmTarget) return;
    setIsUnscheduling(true);
    try {
      await handleUnscheduleJobSlot(unscheduleConfirmTarget.workTaskId);
    } catch (err) {
      reportActionError(err);
    } finally {
      setIsUnscheduling(false);
      setUnscheduleConfirmTarget(null);
    }
  };

  // Create Backlog Task
  const handleCreateBacklogTask = (title: string, duration: number, assignee?: string) => {
    if (!activeWorkspaceId) return;
    const agentOverride = assignee ? agentsInActiveWs.find(a => a.name === assignee) : undefined;
    // Final review R12: a backlog task for a switched-off copilot was not guarded.
    if (agentOverride && refuseCopilotOff(agentOverride.id)) return;
    createTask(Number(activeWorkspaceId), {
      title,
      duration_minutes: duration,
      ...(agentOverride ? { assignee_agent_id: Number(agentOverride.id) } : {}),
    })
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // PLN-9: deleting a task has no live backend endpoint yet — same
  // "held, not pushed" reasoning as handleDeleteAgent above
  // (`functions/planner/delete_task.xs`). DayBoard/BacklogDrawer both
  // require this prop, so it stays wired to a clear refusal rather
  // than silently removing the row from local state only.
  const handleDeleteTask = (_taskId: string) => {
    reportActionError(new Error('Deleting a task isn’t available yet — ask the founder.'));
  };

  // Create or start timeline for an Agent on a specific Day (idempotent
  // server-side — a second click on the same cell just opens the
  // existing day rather than erroring).
  const handleStartTimelineForAgentDay = (agentId: string, day: string) => {
    if (!activeWorkspaceId) return;
    if (refuseCopilotOff(agentId)) return;
    createTimeline(Number(activeWorkspaceId), Number(agentId), day)
      .then(({ timeline }) => {
        setActiveTimelineId(String(timeline.id));
        setActiveAgentId(agentId);
        setActiveDay(day);
        return refreshBoard();
      })
      .catch(reportActionError);
  };

  // Grid Drag: Move timeline cell to new day (sideways) or new agent
  // (vertically). The server refuses (never merges) if the target agent
  // already has a timeline on that date — ONE AGENT, ONE TIMELINE, PER
  // DAY (§4) — so no client-side pre-check is needed to stay honest.
  const handleMoveTimelineCell = (timelineId: string, targetAgentId: string, targetDate: string) => {
    // Final review R12: moving a switched-off copilot's OWN day to another date gives it no new
    // work, so only a move ONTO its column (from someone else's) is refused.
    const fromAgentId = timelines.find(t => t.id === timelineId)?.agentId;
    if (fromAgentId !== targetAgentId && refuseCopilotOff(targetAgentId)) return;
    updateTimeline(Number(timelineId), { agent_id: Number(targetAgentId), planned_date: targetDate })
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Grid Drop: Task from backlog dropped onto filled cell
  const handleDropTaskOnTimelineCell = (taskId: string, timelineId: string) => {
    handlePullToTimeline(taskId, timelineId);
  };

  // Grid Drop: Task from backlog dropped onto empty cell — creates the
  // timeline for that agent/day, then places the task into it. (§4)
  const handleDropTaskOnEmptyCell = (taskId: string, agentId: string, date: string) => {
    if (!activeWorkspaceId) return;
    if (refuseCopilotOff(agentId)) return;
    createTimeline(Number(activeWorkspaceId), Number(agentId), date)
      .then(({ timeline }) => {
        setActiveTimelineId(String(timeline.id));
        return placeTask(Number(taskId), { timeline_id: timeline.id });
      })
      .then(() => refreshBoard())
      .catch(reportActionError);
  };

  // Roster Drop: Drop backlog task directly onto an agent in the roster
  const handleDropTaskOnAgent = (taskId: string, agentId: string) => {
    const tl = timelines.find(t => t.workspaceId === activeWorkspaceId && t.agentId === agentId && t.plannedDate === activeDay);
    if (tl) {
      handlePullToTimeline(taskId, tl.id);
    } else {
      handleDropTaskOnEmptyCell(taskId, agentId, activeDay);
    }
  };

  // Open Bulk Publish confirmation modal (§6 & Deliverable J)
  const handleOpenBulkPublishModal = () => {
    const dayTimelines = timelines.filter(t => t.workspaceId === activeWorkspaceId && t.plannedDate === activeDay);

    const outcomes = dayTimelines.map(tl => {
      const agent = agents.find(a => a.id === tl.agentId);
      const tlTasks = tasks.filter(t => t.timelineId === tl.id);
      if (tl.status === 'published') {
        return {
          timeline: tl,
          agent,
          status: 'already_published' as const,
          taskCount: tlTasks.length,
        };
      }
      const readiness = getTimelineReadiness(tl, tlTasks, activeWorkspace);
      if (!readiness.ready) {
        return {
          timeline: tl,
          agent,
          status: 'blocked' as const,
          reason: readiness.reasons[0],
          taskCount: tlTasks.length,
        };
      }
      return {
        timeline: tl,
        agent,
        status: 'ready' as const,
        taskCount: tlTasks.length,
      };
    });

    setActiveModalEntity({
      type: 'bulk_publish_day',
      date: activeDay,
      outcomes,
    });
  };

  // Confirm Bulk Publish (US-PLN-9-05): LIVE-1 only exposes a
  // single-timeline publish, so "publish day" is this client-side loop
  // over it — flagged as a deliberate, not-yet-built backend gap in the
  // epic itself. Each call re-checks readiness on the server regardless
  // of what this modal showed when it opened, and failures accumulate
  // into one message rather than stopping the whole batch at the first
  // one (a day half-published is still useful; a silent full failure
  // over one bad timeline would not be).
  const handleConfirmBulkPublish = (timelineIdsToPublishAll: string[]) => {
    // Final review R12: a switched-off copilot's day is left out of "publish day", and the
    // planner is told why (the rest still publish).
    const offDay = (id: string) => {
      const agentId = timelines.find(t => t.id === id)?.agentId;
      const agent = agentId ? agents.find(a => a.id === agentId) : undefined;
      return !!agent && isSwitchedOffCopilot(agent, accountCopilot);
    };
    const timelineIdsToPublish = timelineIdsToPublishAll.filter(id => !offDay(id));
    if (timelineIdsToPublish.length < timelineIdsToPublishAll.length) {
      setActionError(COPILOT_OFF_MESSAGE);
      setTimeout(() => setActionError(null), 6000);
    }
    // REPEAT-1 story 05: the same plain notice for "publish day" (never a block).
    const unreviewedTotal = timelineIdsToPublish.reduce((n, id) => n + markedOnDay(tasks, id), 0);
    if (unreviewedTotal > 0 && !confirm(publishReviewNotice(unreviewedTotal))) return;
    Promise.allSettled(timelineIdsToPublish.map(id => publishTimelineApi(Number(id))))
      .then((results) => {
        const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (failures.length > 0) {
          const firstMsg = failures[0].reason instanceof Error ? failures[0].reason.message : 'Something went wrong.';
          reportActionError(new Error(
            failures.length === timelineIdsToPublish.length
              ? firstMsg
              : `${timelineIdsToPublish.length - failures.length} of ${timelineIdsToPublish.length} published. First problem: ${firstMsg}`
          ));
        }
        return refreshBoard();
      });
    setActiveModalEntity(null);
  };

  // Deliverable Scenarios A–J Interactive Verification (§11)
  const handleSelectScenario = (scenarioId: string) => {
    switch (scenarioId) {
      case 'scenario-a':
        // 5 agents × 2 weeks, mixed filled/empty, one over capacity, one blocked, one published
        setViewMode('schedule');
        setActiveDay('2026-10-13');
        setAgents(prev => prev.map((a, i) => ({
          ...a,
          isVisible: i < 5, // Show first 5 agents
        })));
        break;

      case 'scenario-b':
        // 10 agents, vertical scroll with pinned headers
        setViewMode('schedule');
        setAgents(prev => prev.map(a => ({ ...a, isVisible: true })));
        break;

      case 'scenario-c':
        // Mid-drag in grid states
        setViewMode('schedule');
        break;

      case 'scenario-d':
        // Bucket task dropping onto empty cell
        setViewMode('schedule');
        break;

      case 'scenario-e':
        // Day board: 3 agents, one over capacity, one published
        setViewMode('plan');
        setActiveDay('2026-10-13');
        setFocusedAgentId(null);
        setAgents(prev => prev.map(a => ({
          ...a,
          isVisible: ['agent-marcus', 'agent-kavita', 'agent-intake'].includes(a.id),
        })));
        break;

      case 'scenario-f':
        // Day board: mid-drag of task across two agent columns
        setViewMode('plan');
        setActiveDay('2026-10-13');
        setFocusedAgentId(null);
        break;

      case 'scenario-g':
        // Day board: 6 agents, horizontal scroll
        setViewMode('plan');
        setActiveDay('2026-10-13');
        setFocusedAgentId(null);
        setAgents(prev => prev.map((a, idx) => ({
          ...a,
          isVisible: idx < 6,
        })));
        break;

      case 'scenario-h':
        // Focus mode: one agent, existing detailed table, 'Back to all agents'
        setViewMode('plan');
        setActiveDay('2026-10-13');
        setFocusedAgentId('agent-marcus');
        break;

      case 'scenario-i':
        // Roster default, search state, add-agent modal
        handleOpenAddAgentModal();
        break;

      case 'scenario-j':
        // 'Publish day' confirmation with mixed outcomes
        setActiveDay('2026-10-13');
        handleOpenBulkPublishModal();
        break;

      default:
        break;
    }
  };

  // Shared toolbar controls. Defined once here and handed to whichever view
  // is mounted, so the view switcher can live in each view's own toolbar row
  // without duplicating markup (and without stranding the user in a view
  // that has no way back).
  const viewSwitcher = (
    <div className="inline-flex rounded-lg border border-neutral-300 p-0.5 bg-neutral-100 text-xs shrink-0">
      <button
        id="view-mode-plan-btn"
        type="button"
        onClick={() => setViewMode('plan')}
        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
          viewMode === 'plan'
            ? 'bg-white text-neutral-900 shadow-2xs font-semibold'
            : 'text-neutral-600 hover:text-neutral-900'
        }`}
      >
        <LayoutList className="w-3.5 h-3.5" />
        Plan
      </button>
      <button
        id="view-mode-schedule-btn"
        type="button"
        onClick={() => setViewMode('schedule')}
        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
          viewMode === 'schedule'
            ? 'bg-white text-neutral-900 shadow-2xs font-semibold'
            : 'text-neutral-600 hover:text-neutral-900'
        }`}
      >
        <Calendar className="w-3.5 h-3.5" />
        Schedule
      </button>
    </div>
  );

  // No fixed width any more: the pixel widths that aligned this cluster
  // with the header's were what crushed the Agents button whenever the
  // board pane got narrow (the pane shrinks with the sidebar and Jobs
  // column open even on a wide monitor, so viewport breakpoints can't
  // catch it). Natural widths always fit or truncate the left caption.
  const renderBuildPlanButton = (widthClass = '') => (
    <button
      id="build-plan-btn"
      type="button"
      className={`${widthClass} flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-300 bg-emerald-100 text-emerald-900 text-xs font-semibold hover:bg-emerald-200 hover:border-emerald-400 transition-colors shrink-0`}
    >
      <Hammer className="w-3.5 h-3.5 shrink-0" />
      Build Plan
    </button>
  );

  // PLN-9: this app never had a loading or error state before — a
  // localStorage read cannot fail or take time. Both are real now.
  if (!dataLoaded) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-white">
        <div className="w-6 h-6 border-2 border-zinc-300 border-t-zinc-700 rounded-full animate-spin" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-white p-4">
        <div className="max-w-sm text-center">
          <p className="text-sm text-zinc-700">{loadError}</p>
          <button
            type="button"
            onClick={() => (activeWorkspaceId ? void loadActiveBoard(activeWorkspaceId) : window.location.reload())}
            className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (workspaces.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-white p-4">
        <p className="text-sm text-zinc-500">No plans yet for this account.</p>
      </div>
    );
  }

  // MOB-1 — one week grid for the desktop and the phone's week box.
  const scheduleGrid = (
    <ScheduleGrid
      workspace={activeWorkspace}
      agents={agentsInActiveWs}
      timelines={timelinesInActiveWs}
      tasks={tasks}
      onOpenJob={openJob}
      windowsByJob={windowsByJob}
      onOpenCellInPlan={(date, agentId) => {
        setActiveDay(date);
        setActiveAgentId(agentId);
        const tl = timelines.find(t => t.workspaceId === activeWorkspaceId && t.agentId === agentId && t.plannedDate === date);
        if (tl) setActiveTimelineId(tl.id);
        setViewMode('plan');
      }}
      onCreateTimelineForCell={handleStartTimelineForAgentDay}
      onMoveTimelineCell={handleMoveTimelineCell}
      onDropTaskOnTimelineCell={handleDropTaskOnTimelineCell}
      onDropTaskOnEmptyCell={handleDropTaskOnEmptyCell}
      onToggleAgentVisibility={handleToggleAgentVisibility}
      onShowAllAgents={handleShowAllAgents}
      onHideAllAgents={handleHideAllAgents}
      onOpenAddAgentModal={handleOpenAddAgentModal}
      onEditAgent={handleOpenEditAgentModal}
      viewSwitcher={viewSwitcher}
      buildPlanButton={renderBuildPlanButton()}
    />
  );

  return (
    <div id="emgram-planner-app" className="flex h-full w-full overflow-hidden bg-white text-neutral-900 font-sans antialiased">
      {isLoadingBoard && (
        <div className="absolute top-3 right-3 z-50 flex items-center gap-2 rounded-full bg-white border border-zinc-200 shadow-sm px-3 py-1.5 text-xs text-zinc-500">
          <div className="w-3 h-3 border-2 border-zinc-300 border-t-zinc-700 rounded-full animate-spin" />
          Loading…
        </div>
      )}
      {/* PLN-9: a rejected write's friendly server message (VAL-1), or a
          not-yet-available action's own explanation — surfaced here
          rather than inside EditModal so it still reaches the user for
          actions with no modal at all (visibility toggles, drag moves). */}
      {actionError && (
        <div
          id="action-error-toast"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-50 max-md:w-max max-w-[min(28rem,calc(100vw-1.5rem))] rounded-lg bg-red-50 border border-red-200 shadow-sm px-3.5 py-2 text-xs text-red-800"
        >
          {actionError}
        </div>
      )}
      {/* BOARD-1 — what a successful drop/place/unschedule actually did. */}
      {boardNotice && !actionError && (
        <div
          id="board-notice-toast"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-50 max-md:w-max max-w-[min(28rem,calc(100vw-1.5rem))] rounded-lg bg-emerald-50 border border-emerald-200 shadow-sm px-3.5 py-2 text-xs text-emerald-900"
        >
          {boardNotice}
        </div>
      )}

      {isPhone ? (
        <PhoneErrorBoundary>
          <PhonePlanner
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            onSelectWorkspace={handleSelectWorkspace}
            onCreatePlan={handleOpenCreateWorkspaceModal}
            onRenameWorkspace={handleRenameWorkspace}
            onOpenWorkspaceSettings={() => setIsWorkspaceSettingsOpen(true)}
            onOpenTemplates={() => setIsTemplatesOpen(true)}
            onOpenAgentProfiles={() => setIsAgentProfilesOpen(true)}
            onOpenRepeat={isRepeatPlanUiEnabled() ? () => setIsRepeatOpen(true) : undefined}
            agents={agentsInActiveWs}
            timelines={timelinesInActiveWs}
            tasks={tasks}
            backlogTasks={backlogTasksInActiveWs}
            activeDay={activeDay}
            onChangeDay={setActiveDay}
            onOpenTask={handleOpenTaskEditModal}
            onOpenTimeline={handleOpenTimelineEditModal}
            onOpenJob={openJob}
            onAddTask={handlePhoneAddTask}
            onReorder={handleReorderTasks}
            onMoveTo={handleMoveTaskToAgentDay}
            onReturnToUnscheduled={handleMoveTaskToBacklog}
            onRemoveTask={handleDeleteTask}
            onUnassignJob={handleRequestUnscheduleJobSlot}
            onPublish={handleRequestPublishConfirm}
            onRepublish={handleRepublishTimeline}
            onPublishDay={handleOpenBulkPublishModal}
            workspaceId={activeWorkspaceId || null}
            jobsReloadNonce={jobsReloadNonce}
            onCreateBacklogTask={(title, minutes) => handleCreateBacklogTask(title, minutes)}
            onAssignBacklogTask={(taskId, agentId, day) => handleAddBacklogTaskToAgentDay(taskId, agentId, day)}
            onAssignCard={handlePlaceJobCard}
            onToggleAgent={handleToggleAgentVisibility}
            onShowAllAgents={handleShowAllAgents}
            onAddAgent={handleOpenAddAgentModal}
            onEditAgent={handleOpenEditAgentModal}
            jobsList={
              <JobsColumn
                fullWidth
                workspaceId={activeWorkspaceId || null}
                reloadNonce={jobsReloadNonce}
                onOpenJobs={(focusJobId) => {
                  if (focusJobId != null) openJob(focusJobId);
                  else setIsJobsOpen(true);
                }}
                windowsByJob={windowsByJob}
                placementsByJob={jobPlacementMap}
              />
            }
            weekGrid={scheduleGrid}
          />
        </PhoneErrorBoundary>
      ) : (
      /* MAIN VIEW AREA */
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* HEADER (56px) with Workspace Switcher, Planning Window, View Mode Switcher */}
        <Header
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={handleSelectWorkspace}
          onRequestCreateWorkspace={handleOpenCreateWorkspaceModal}
          onRenameWorkspace={handleRenameWorkspace}
          onOpenWorkspaceSettings={() => setIsWorkspaceSettingsOpen(true)}
          onOpenAgentProfiles={() => setIsAgentProfilesOpen(true)}
          onOpenTemplates={() => setIsTemplatesOpen(true)}
          onOpenRepeat={isRepeatPlanUiEnabled() ? () => setIsRepeatOpen(true) : undefined}
          showArchived={showArchived}
          onToggleShowArchived={handleToggleShowArchived}
        />

        {/* REPEAT-1 story 06 — where this plan came from, and what was repeated from it. Nothing shows for a plan with no history. */}
        {repeatHistory && (repeatHistory.from || repeatHistory.to.length > 0) && (
          <div
            data-testid="repeat-history-line"
            className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1 bg-neutral-50 border-b border-neutral-200 text-[11px] text-neutral-600"
          >
            {repeatHistory.from && (
              <span data-testid="repeat-from-line">
                {repeatedFromText(repeatHistory.from)}
                {repeatHistory.from.exists && (
                  <button
                    type="button"
                    onClick={() => handleSelectWorkspace(String(repeatHistory.from!.workspace_id))}
                    className="ml-2 underline hover:text-neutral-900"
                  >
                    Open
                  </button>
                )}
              </span>
            )}
            {repeatHistory.to.length > 0 && (
              <button
                type="button"
                data-testid="repeat-to-line"
                onClick={() => setIsRepeatOpen(true)}
                className="underline hover:text-neutral-900"
              >
                {repeatHistory.to.length === 1 ? '1 plan repeated from this one' : `${repeatHistory.to.length} plans repeated from this one`}
              </button>
            )}
          </div>
        )}

        {/* Workspace Body: Board/Grid + Backlog */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Center Column: Day Board (Plan View) or Schedule Grid (Schedule View) + Backlog Drawer */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white">
            {/* PUX-3-02 — work outside the plan's dates is flagged, never hidden. */}
            {outsidePlanWork.length > 0 && (
              <div
                data-testid="outside-plan-banner"
                className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900"
              >
                <span className="font-semibold">
                  Work on {outsidePlanWork.length} day{outsidePlanWork.length === 1 ? '' : 's'} outside this plan's dates
                  {activeWorkspace?.planningWindowStart ? ` (${formatDayShort(activeWorkspace.planningWindowStart)} – ${formatDayShort(activeWorkspace.planningWindowEnd)})` : ''}:
                </span>
                {outsidePlanWork.map(o => (
                  <button
                    key={o.timelineId}
                    type="button"
                    data-testid="outside-plan-show"
                    onClick={() => {
                      const tl = timelines.find(t => t.id === o.timelineId);
                      handleJumpToPlacement({timelineId: o.timelineId, date: o.date, agentName: '', start: '', steps: o.slots, published: tl?.status === 'published'});
                    }}
                    className="rounded border border-amber-300 bg-white px-2 py-0.5 font-medium hover:bg-amber-100"
                  >
                    {formatDayShort(o.date)} · {o.slots} item{o.slots === 1 ? '' : 's'} — Show
                  </button>
                ))}
              </div>
            )}
            {viewMode === 'plan' ? (
              /* BOARD-1 — the whole loop on one screen: jobs waiting on
                 the left, the day's columns on the right, drag between
                 them. The reference design's shape, minus its map. */
              <div className="flex-1 flex min-h-0 overflow-hidden">
                <JobsColumn
                  workspaceId={activeWorkspaceId || null}
                  reloadNonce={jobsReloadNonce}
                  onOpenJobs={(focusJobId) => {
                    if (focusJobId != null) openJob(focusJobId);
                    else setIsJobsOpen(true);
                  }}
                  windowsByJob={windowsByJob}
                  placementsByJob={jobPlacementMap}
                />
                {/* DAY BOARD (Section 5: One Day, All Agents Side-by-Side) */}
                <DayBoard
                workspace={activeWorkspace}
                agents={agentsInActiveWs}
                timelines={timelinesInActiveWs}
                tasks={tasks}
                activeDay={activeDay}
                focusedAgentId={focusedAgentId}
                planningWindowStart={activeWorkspace?.planningWindowStart || '2026-10-12'}
                planningWindowEnd={activeWorkspace?.planningWindowEnd || '2026-10-25'}
                windowsByJob={windowsByJob}
                onChangeDay={(newDay) => {
                  setActiveDay(newDay);
                  const tl = timelines.find(t => t.workspaceId === activeWorkspaceId && t.plannedDate === newDay && (activeAgentId ? t.agentId === activeAgentId : true));
                  if (tl) setActiveTimelineId(tl.id);
                }}
                onFocusAgent={setFocusedAgentId}
                onOpenTaskEditModal={handleOpenTaskEditModal}
                onOpenJob={openJob}
                highlightTimelineId={highlightTimelineId}
                dragJob={dragJob}
                onDragJob={setDragJob}
                onOpenTimelineEditModal={handleOpenTimelineEditModal}
                onStartTimelineForAgentDay={handleStartTimelineForAgentDay}
                onReorderTasksInTimeline={handleReorderTasks}
                onMoveTaskToAgentDayTimeline={handleMoveTaskToAgentDayTimeline}
                onAddTaskToTimeline={handleAddTaskToTimeline}
                onPublishTimeline={handlePublishTimeline}
                onReopenTimeline={handleReopenTimeline}
                onRepublishTimeline={handleRepublishTimeline}
                onDeleteTask={handleDeleteTask}
                onMoveTaskToBacklog={handleMoveTaskToBacklog}
                onMoveTaskToAgentDay={handleMoveTaskToAgentDay}
                onOpenBulkPublishModal={handleOpenBulkPublishModal}
                onRequestPublishConfirm={handleRequestPublishConfirm}
                viewSwitcher={viewSwitcher}
                buildPlanButton={renderBuildPlanButton()}
                onToggleAgentVisibility={handleToggleAgentVisibility}
                onShowAllAgents={handleShowAllAgents}
                onHideAllAgents={handleHideAllAgents}
                onOpenAddAgentModal={handleOpenAddAgentModal}
                onEditAgent={handleOpenEditAgentModal}
                onTimelineTaskDragStart={() => setIsDraggingTaskFromTimeline(true)}
                onTimelineTaskDragEnd={() => setIsDraggingTaskFromTimeline(false)}
                onDropJobCard={handleDropJobCard}
                onDropJobCardOnNewDay={handleDropJobCardOnNewDay}
                onRequestUnscheduleJobSlot={handleRequestUnscheduleJobSlot}
                onClearTaskReview={handleClearTaskReview}
                onClearDayReview={handleClearDayReview}
                />
              </div>
            ) : (
              /* SCHEDULE GRID (Section 4: Agents × Days Matrix) */
              scheduleGrid
            )}

            {/* UNPLANNED BACKLOG DRAWER (Enabled without expand/collapse, drop target & task provider) */}
            <BacklogDrawer
              backlogTasks={backlogTasksInActiveWs}
              tasks={tasks}
              agents={agentsInActiveWs}
              workspace={activeWorkspace}
              timelinesInWorkspace={timelinesInActiveWs}
              visibleDates={visibleDates}
              /* Plan Health (cost / capacity / blocked tiles) parked
                 2026-10-30 — the numbers are being rethought. The panel
                 and its maths are intact in BacklogDrawer; flip this back
                 to `showCapacityPanel` to bring them back. */
              showCapacityPanel={false}
              compactMetrics={viewMode === 'plan'}
              settings={settings}
              throughput={activeThroughput}
              onOpenSettings={() => setIsSettingsOpen(true)}
              activeModalTaskId={activeModalTaskId}
              isDraggingTaskFromTimeline={isDraggingTaskFromTimeline}
              confirmationMessage={backlogPlacementConfirmation}
              onOpenTaskEditModal={handleOpenTaskEditModal}
              onSelectTask={handleOpenTaskEditModal}
              onAddToAgentDay={handleAddBacklogTaskToAgentDay}
              onCreateBacklogTask={handleCreateBacklogTask}
              onDeleteTask={handleDeleteTask}
              onDropTaskIntoBucket={handleMoveTaskToBacklog}
              onRequestUnscheduleJobSlot={handleRequestUnscheduleJobSlot}
              onClearTaskReview={handleClearTaskReview}
              workspaceId={activeWorkspaceId || null}
              jobsReloadNonce={jobsReloadNonce}
              onPlaceCard={handlePlaceJobCard}
              onOpenJob={openJob}
              windowsByJob={windowsByJob}
              onDragJob={setDragJob}
            />
          </div>
        </div>
      </div>
      )}

      {/* Centered Edit Modal over dimmed scrim */}
      <EditModal
        isOpen={activeModalEntity !== null}
        entity={activeModalEntity}
        onClose={() => setActiveModalEntity(null)}
        onSaveTask={handleSaveTaskFromModal}
        onSaveTimeline={handleSaveTimelineFromModal}
        settings={settings}
        onSaveAgent={handleSaveAgent}
        onDeleteAgent={handleDeleteAgent}
        onDeleteTimeline={handleDeleteTimeline}
        onConfirmBulkPublish={handleConfirmBulkPublish}
        onConfirmPublish={handlePublishTimeline}
        onReopenTimeline={handleReopenTimeline}
        planningWindowStart={activeWorkspace?.planningWindowStart}
        planningWindowEnd={activeWorkspace?.planningWindowEnd}
        jobWindow={
          activeModalEntity?.type === 'task' && activeModalEntity.task.workItemId
            ? windowsByJob.get(Number(activeModalEntity.task.workItemId)) ?? null
            : null
        }
        onOpenJob={openJob}
      />

      {/* Settings: cost rates & model pricing */}
      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        throughput={activeThroughput}
        onClose={() => setIsSettingsOpen(false)}
        onSave={setSettings}
      />

      {/* Workspace Settings: planning window + this project's throughput */}
      <WorkspaceSettingsModal
        isOpen={isWorkspaceSettingsOpen}
        workspace={activeWorkspace}
        onClose={() => setIsWorkspaceSettingsOpen(false)}
        onSave={handleUpdateWorkspaceSettings}
        onOpenGlobalSettings={() => setIsSettingsOpen(true)}
        isAdmin={isAccountAdmin}
        onPlanChanged={handlePlanChanged}
      />

      {/* Agents (PLAN-2, US-PLAN-2-03): account-wide, not workspace-scoped */}
      <AgentProfilesModal isOpen={isAgentProfilesOpen} onClose={() => setIsAgentProfilesOpen(false)} />

      {/* Templates (PLAN-3, US-PLAN-3-04): build/edit a template's maps + agent roster */}
      <TemplatesModal
        isOpen={isTemplatesOpen}
        onClose={() => setIsTemplatesOpen(false)}
        onTemplatesChanged={() => {
          listTemplates()
            .then(({ templates: t }) => setTemplates(t))
            .catch(() => {});
        }}
      />

      {/* Repeat this plan (REPEAT-1 stories 01-06): preview, then make 1 to 8 plans. Hidden until switched on. */}
      {activeWorkspace && (
        <RepeatPlanModal
          isOpen={isRepeatOpen}
          workspaceId={Number(activeWorkspace.id)}
          onClose={() => setIsRepeatOpen(false)}
          onPlansChanged={() => {
            listWorkspaces(showArchivedRef.current)
              .then(({ workspaces: entries }) => setWorkspaces(entries.map(adaptWorkspace)))
              .catch(() => {});
            setRepeatHistoryNonce(n => n + 1);
          }}
          onOpenPlan={(id) => handleSelectWorkspace(String(id))}
        />
      )}

      {/* New plan from a template (US-PLN-9-07) */}
      <CreateWorkspaceModal
        isOpen={isCreateWorkspaceModalOpen}
        templates={templates}
        isLoadingTemplates={isLoadingTemplates}
        onClose={() => setIsCreateWorkspaceModalOpen(false)}
        onCreate={handleCreateWorkspaceFromTemplate}
        onCreateBlank={handleCreateBlankWorkspace}
      />

      {/* Jobs (GAP-FIX W1, slimmed by BOARD-1): create a job from a map and
          read one job's detail — lines, exceptions, activity. Scheduling
          lives on the board now (JobsColumn + drag). */}
      <JobsModal
        isOpen={isJobsOpen}
        workspaceId={activeWorkspaceId || null}
        workspaceName={activeWorkspace?.name ?? ''}
        windowsByJob={windowsByJob}
        onClose={() => setIsJobsOpen(false)}
        onOpenJob={openJob}
        onChanged={() => {
          bumpJobsColumn();
          void refreshBoard();
        }}
      />

      {/* PUX-4-02 — overload check: one question, Place / Cancel. */}
      {overloadAsk && (
        <div className="fixed inset-0 z-[60] bg-neutral-950/30 flex items-center justify-center p-4" onClick={() => answerOverload(false)}>
          <div
            role="alertdialog"
            data-testid="overload-confirm"
            className="bg-white rounded-lg shadow-xl border border-neutral-200 w-full max-w-sm p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-neutral-900">{overloadAsk.message}</p>
            <div className="flex justify-end gap-2">
              <button type="button" data-testid="overload-cancel" onClick={() => answerOverload(false)} className="px-3 py-1.5 text-xs text-neutral-700 hover:text-neutral-900">
                Cancel
              </button>
              <button type="button" data-testid="overload-place" onClick={() => answerOverload(true)} className="px-3 py-1.5 bg-neutral-900 text-white rounded-md text-xs font-semibold hover:bg-neutral-800">
                Place anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEMAND-1 story 05 — add a job to the end of a live day: one question, Add / Cancel. */}
      {liveAddAsk && (
        <div className="fixed inset-0 z-[60] bg-neutral-950/30 flex items-center justify-center p-4" onClick={() => answerLiveAdd(false)}>
          <div
            role="alertdialog"
            data-testid="live-add-confirm"
            className="bg-white rounded-lg shadow-xl border border-neutral-200 w-full max-w-sm p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-neutral-900">{liveAddAsk.message}</p>
            <div className="flex justify-end gap-2">
              <button type="button" data-testid="live-add-cancel" onClick={() => answerLiveAdd(false)} className="px-3 py-1.5 text-xs text-neutral-700 hover:text-neutral-900">
                Cancel
              </button>
              <button type="button" data-testid="live-add-yes" onClick={() => answerLiveAdd(true)} className="px-3 py-1.5 bg-neutral-900 text-white rounded-md text-xs font-semibold hover:bg-neutral-800">
                Add to end of day
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PUX-1 — one job, side panel; the board stays visible beside it. */}
      {/* Keyed by job: switching jobs REMOUNTS every editor inside, so a
          half-typed time window / items / exception sheet can never be saved
          onto the next job (Opus review, 2026-11-07). */}
      <JobPanel
        key={openJobId ?? 'none'}
        workItemId={openJobId}
        placements={openJobId != null ? jobPlacementMap.get(String(openJobId)) ?? [] : []}
        timeWindow={openJobId != null ? windowsByJob.get(openJobId) ?? null : null}
        planWindow={{start: activeWorkspace?.planningWindowStart ?? null, end: activeWorkspace?.planningWindowEnd ?? null}}
        onClose={closeJob}
        onOpenJob={openJob}
        onJumpTo={handleJumpToPlacement}
        onWindowChanged={(workItemId, w) => {
          setWindowsByJob((prev) => {
            const next = new Map(prev);
            if (w) next.set(workItemId, {...w, work_item_id: workItemId});
            else next.delete(workItemId);
            return next;
          });
        }}
        onChanged={() => {
          bumpJobsColumn();
          void refreshBoard();
        }}
      />

      {/* Component Sheet & Deliverables Modal (§11 & §8) */}
      <ComponentSheetModal
        isOpen={isComponentSheetOpen}
        onClose={() => setIsComponentSheetOpen(false)}
        onSelectScenario={handleSelectScenario}
      />

      {/* QUE-1 (US-QUE-1-06) — confirm before a job slot leaves its day. */}
      <UnscheduleConfirmModal
        target={unscheduleConfirmTarget}
        isWorking={isUnscheduling}
        onCancel={handleCancelUnscheduleConfirm}
        onConfirm={() => void handleConfirmUnschedule()}
      />
    </div>
  );
}

/**
 * MOB-1 — the planner on a phone: a day-and-dispatch tool for a scheduler on site.
 *
 * Layout (below 768px only; the desktop never renders this):
 *   plan name ▾ ............ ⋯      plan picker · everything else
 *   ‹  Tue, Dec 8  ›                 day stepper (tap the date for the list)
 *   [All] [Sam 3] [Ana 1] …          one person at a time
 *   person header: start time · load · Publish
 *   task cards (tap = edit, ⋯ = move / unassign)
 *   [ + Add task ]                   thumb button
 *   Day | Unscheduled | Jobs         bottom tabs
 *
 * NO PLANNER LOGIC LIVES HERE. Every write calls a PlannerApp handler the
 * desktop board also calls; the rules are in phoneModel (shared or imported).
 */
import type React from 'react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDown, ArrowDownToLine, ArrowRightLeft, ArrowUp, Briefcase, CalendarDays, ChevronDown,
  ChevronLeft, ChevronRight, Clock, Inbox, Lock, MoreHorizontal, Pencil, Plus, Send, Settings,
  Trash2, Undo2, UserPlus, Users, AlertCircle, Copy, LayoutGrid, Eye, EyeOff,
} from 'lucide-react';
import type {Agent, Task, Timeline, Workspace} from '../types';
import {listBacklogWork, type BacklogCard} from '../plannerApi';
import {cardSubtitle} from '../boardModel';
import {logEvent} from '../../ops/logEvent';
import AgentKindMark from '../components/AgentKindMark';
import {PhoneSheet, SheetRow} from './PhoneSheet';
import {
  cardActions, checkAddTask, formatMinutes, phoneDay, pickPerson, planDays, publishState,
  reorderBySwap, stepDay, type CardAction, type PhonePersonDay,
} from './phoneModel';

export interface PhonePlannerProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  onSelectWorkspace: (id: string) => void;
  onCreatePlan: () => void;
  onRenameWorkspace: (id: string, name: string) => void;
  onOpenWorkspaceSettings: () => void;
  onOpenTemplates: () => void;
  onOpenAgentProfiles: () => void;
  onOpenRepeat?: () => void;

  /** Every agent in the plan, hidden ones included (People lists them all). */
  agents: Agent[];
  timelines: Timeline[];
  tasks: Task[];
  backlogTasks: Task[];
  activeDay: string;
  onChangeDay: (day: string) => void;

  onOpenTask: (taskId: string) => void;
  onOpenTimeline: (timelineId: string) => void;
  onOpenJob: (workItemId: number) => void;
  /** Resolves to null on success, or the message to show next to the form. */
  onAddTask: (agentId: string, day: string, title: string, minutes: number) => Promise<string | null>;
  onReorder: (timelineId: string, reordered: Task[]) => void;
  onMoveTo: (taskId: string, agentId: string, day: string) => void;
  onReturnToUnscheduled: (taskId: string) => void;
  onRemoveTask: (taskId: string) => void;
  onUnassignJob: (workTaskId: number, jobTitle: string, dayLabel: string) => void;

  onPublish: (timelineId: string) => void;
  onRepublish: (timelineId: string) => void;
  onPublishDay: () => void;

  workspaceId: string | null;
  jobsReloadNonce: number;
  onCreateBacklogTask: (title: string, minutes: number) => void;
  onAssignBacklogTask: (taskId: string, agentId: string, day: string) => void;
  onAssignCard: (card: BacklogCard, agentId: string, day: string) => Promise<boolean>;

  onToggleAgent: (agentId: string) => void;
  onShowAllAgents: () => void;
  onAddAgent: () => void;
  onEditAgent: (agentId: string) => void;

  /** The desktop Jobs column, rendered full width in the Jobs tab. */
  jobsList: React.ReactNode;
  /** The desktop week grid, shown in its own scroll box (deferred story 11). */
  weekGrid: React.ReactNode;
}

type Tab = 'day' | 'unscheduled' | 'jobs';

/** "Tue, Dec 8" from "2026-12-08" (local, no timezone shift). */
export function dayLabel(day: string): string {
  if (!day) return '';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});
}

const track = (step: string, outcome: 'success' | 'failure', message?: string) =>
  void logEvent({feature: 'MOB-1', step, outcome, severity: outcome === 'failure' ? 'warn' : 'info', message: message ?? step, metadata: {surface: 'phone'}});

export function PhonePlanner(props: PhonePlannerProps) {
  const {activeWorkspace, activeDay, agents, timelines, tasks} = props;
  const [tab, setTab] = useState<Tab>('day');
  const [week, setWeek] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Sheets
  const [sheet, setSheet] = useState<
    | null
    | {kind: 'plans'}
    | {kind: 'more'}
    | {kind: 'days'}
    | {kind: 'people'}
    | {kind: 'rename'}
    | {kind: 'add'}
    | {kind: 'card'; task: Task; index: number; person: PhonePersonDay}
    | {kind: 'move'; mode: 'move'; task: Task; fromAgentId: string}
    | {kind: 'move'; mode: 'assign-task'; task: Task}
    | {kind: 'move'; mode: 'assign-card'; card: BacklogCard}
  >(null);
  const close = () => setSheet(null);

  const days = useMemo(() => planDays(activeWorkspace), [activeWorkspace]);
  const people = useMemo(() => phoneDay(agents, activeDay, timelines, tasks), [agents, activeDay, timelines, tasks]);
  const currentId = pickPerson(people, selectedId);
  const current = people.find((p) => p.agent.id === currentId) ?? null;
  const visibleAgents = agents.filter((a) => a.isVisible);

  // Keep the selected chip in view.
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (!showAll && currentId) chipRefs.current.get(currentId)?.scrollIntoView({block: 'nearest', inline: 'center'});
  }, [currentId, showAll]);

  // Unscheduled: the same summary read the desktop drawer uses, refreshed with the board.
  const [cards, setCards] = useState<BacklogCard[]>([]);
  const [cardsError, setCardsError] = useState<string | null>(null);
  useEffect(() => {
    if (!props.workspaceId) {
      setCards([]);
      return;
    }
    let live = true;
    listBacklogWork(Number(props.workspaceId), {summary: true})
      .then((d) => live && (setCards(d.backlog), setCardsError(null)))
      .catch((e) => live && setCardsError(e instanceof Error ? e.message : "Couldn't load the waiting work."));
    return () => {
      live = false;
    };
  }, [props.workspaceId, props.jobsReloadNonce, tasks]);
  const waitingCount = cards.length + props.backlogTasks.length;

  const prev = activeWorkspace ? stepDay(activeDay, -1, activeWorkspace.planningWindowStart, activeWorkspace.planningWindowEnd) : null;
  const next = activeWorkspace ? stepDay(activeDay, 1, activeWorkspace.planningWindowStart, activeWorkspace.planningWindowEnd) : null;

  const runCardAction = (action: CardAction, task: Task, index: number, person: PhonePersonDay) => {
    close();
    const tl = person.timeline;
    if (!tl) return;
    switch (action) {
      case 'move_up':
      case 'move_down': {
        const re = reorderBySwap(person.tasks, index, action === 'move_up' ? 'up' : 'down');
        if (re) {
          props.onReorder(tl.id, re);
          track('phone.task_reordered', 'success');
        }
        return;
      }
      case 'move_to':
        setSheet({kind: 'move', mode: 'move', task, fromAgentId: person.agent.id});
        return;
      case 'unassign_job':
        props.onUnassignJob(Number(task.workTaskId), task.jobTitle || `Job #${task.workItemId}`, `${person.agent.name} · ${dayLabel(tl.plannedDate)}`);
        return;
      case 'return_to_unscheduled':
        props.onReturnToUnscheduled(task.id);
        track('phone.task_unscheduled', 'success');
        return;
      case 'remove':
        if (confirm(`Remove "${task.title}" from the plan?`)) props.onRemoveTask(task.id);
        return;
    }
  };

  if (week) {
    return (
      <div className="flex flex-col h-full w-full min-w-0 bg-white">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-amber-200 bg-amber-50 text-sm text-amber-900">
          <span className="flex-1">Week view works best on a wider screen.</span>
          <button type="button" onClick={() => setWeek(false)} className="min-h-11 px-3 rounded-lg bg-neutral-900 text-white text-sm font-semibold">
            Switch to Day
          </button>
        </div>
        <div data-testid="phone-week-box" className="flex-1 min-h-0 overflow-auto">
          <div className="min-w-[720px] h-full flex flex-col">{props.weekGrid}</div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="planner-phone" className="relative flex flex-col h-full w-full min-w-0 bg-neutral-50 text-neutral-900">
      {/* ── Plan row ─────────────────────────────────────────────── */}
      <div className="shrink-0 flex items-center gap-1 pl-2 pr-1 h-12 bg-white border-b border-neutral-200">
        <button
          type="button"
          data-testid="phone-plan-picker"
          onClick={() => setSheet({kind: 'plans'})}
          className="flex-1 min-w-0 min-h-11 flex items-center gap-1 px-2 rounded-lg active:bg-neutral-100 text-left"
        >
          <span className="truncate text-[15px] font-semibold">{activeWorkspace?.name ?? 'Choose a plan'}</span>
          <ChevronDown className="w-4 h-4 shrink-0 text-neutral-500" />
        </button>
        <button
          type="button"
          aria-label="More"
          data-testid="phone-more"
          onClick={() => setSheet({kind: 'more'})}
          className="w-11 h-11 flex items-center justify-center rounded-full active:bg-neutral-100"
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </div>

      {/* ── Body ─────────────────────────────────────────────────── */}
      {tab === 'day' && (
        <>
          <div className="shrink-0 bg-white border-b border-neutral-200">
            <div className="flex items-center justify-between px-1 h-12">
              <button
                type="button"
                aria-label="Previous day"
                disabled={!prev}
                onClick={() => prev && props.onChangeDay(prev)}
                className="w-11 h-11 flex items-center justify-center rounded-full active:bg-neutral-100 disabled:opacity-30"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                data-testid="phone-day-label"
                onClick={() => setSheet({kind: 'days'})}
                className="min-h-11 px-3 flex items-center gap-1.5 rounded-lg text-[15px] font-semibold active:bg-neutral-100"
              >
                <CalendarDays className="w-4 h-4 text-neutral-500" />
                {dayLabel(activeDay)}
              </button>
              <button
                type="button"
                aria-label="Next day"
                disabled={!next}
                onClick={() => next && props.onChangeDay(next)}
                className="w-11 h-11 flex items-center justify-center rounded-full active:bg-neutral-100 disabled:opacity-30"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            {/* Person chips — scroll sideways in their own row, never the page. */}
            <div data-testid="phone-person-chips" className="flex gap-2 px-3 pb-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className={`shrink-0 min-h-11 min-w-11 px-3 rounded-full border text-sm font-medium ${
                  showAll ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white border-neutral-300 text-neutral-700'
                }`}
              >
                All
              </button>
              {people.map((p) => {
                const on = !showAll && p.agent.id === currentId;
                return (
                  <button
                    key={p.agent.id}
                    ref={(el) => {
                      if (el) chipRefs.current.set(p.agent.id, el);
                      else chipRefs.current.delete(p.agent.id);
                    }}
                    type="button"
                    data-testid="phone-person-chip"
                    onClick={() => {
                      setSelectedId(p.agent.id);
                      setShowAll(false);
                    }}
                    className={`shrink-0 min-h-11 max-w-[11rem] pl-2.5 pr-3 rounded-full border text-sm font-medium flex items-center gap-1.5 ${
                      on ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white border-neutral-300 text-neutral-800'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{backgroundColor: p.agent.color}} />
                    <span className="truncate">{p.agent.name}</span>
                    <span className={`text-xs ${on ? 'text-neutral-300' : 'text-neutral-500'}`}>{p.tasks.length}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-40">
            {people.length === 0 ? (
              <EmptyState
                text={visibleAgents.length === 0 && agents.length > 0 ? 'Everyone is hidden.' : 'Nobody is in this plan yet.'}
                action={
                  agents.length > 0 ? (
                    <button type="button" onClick={props.onShowAllAgents} className="min-h-11 px-4 rounded-lg bg-neutral-900 text-white text-sm font-semibold">
                      Show all
                    </button>
                  ) : (
                    <button type="button" onClick={props.onAddAgent} className="min-h-11 px-4 rounded-lg bg-neutral-900 text-white text-sm font-semibold">
                      Add person
                    </button>
                  )
                }
              />
            ) : showAll ? (
              <ul data-testid="phone-all-people" className="p-3 flex flex-col gap-2">
                {people.map((p) => (
                  <li key={p.agent.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(p.agent.id);
                        setShowAll(false);
                      }}
                      className="w-full min-h-[64px] flex items-center gap-3 px-3 py-2 rounded-xl bg-white border border-neutral-200 text-left active:bg-neutral-100"
                    >
                      <span className="w-3 h-3 rounded-full shrink-0" style={{backgroundColor: p.agent.color}} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-semibold truncate">{p.agent.name}</span>
                        <span className="block text-xs text-neutral-500">
                          {p.tasks.length} task{p.tasks.length === 1 ? '' : 's'} · {formatMinutes(p.totalMinutes)} of {p.capacityHours}h
                        </span>
                      </span>
                      <DayStatus person={p} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : current ? (
              <PersonDay
                person={current}
                workspace={activeWorkspace}
                activeDay={activeDay}
                onOpenTask={props.onOpenTask}
                onOpenJob={props.onOpenJob}
                onOpenTimeline={props.onOpenTimeline}
                onPublish={props.onPublish}
                onRepublish={props.onRepublish}
                onAdd={() => setSheet({kind: 'add'})}
                onCardMenu={(task, index) => setSheet({kind: 'card', task, index, person: current})}
              />
            ) : null}
          </div>

          {people.length > 0 && (
            <button
              type="button"
              data-testid="planner-phone-add-task"
              onClick={() => setSheet({kind: 'add'})}
              className="absolute left-3 bottom-[4.75rem] z-20 min-h-12 px-5 rounded-full bg-neutral-900 text-white text-[15px] font-semibold shadow-lg flex items-center gap-2 active:bg-neutral-700"
            >
              <Plus className="w-5 h-5" /> Add task
            </button>
          )}
        </>
      )}

      {tab === 'unscheduled' && (
        <Unscheduled
          cards={cards}
          cardsError={cardsError}
          backlogTasks={props.backlogTasks}
          onCreate={props.onCreateBacklogTask}
          onOpenTask={props.onOpenTask}
          onAssignCard={(card) => setSheet({kind: 'move', mode: 'assign-card', card})}
          onAssignTask={(task) => setSheet({kind: 'move', mode: 'assign-task', task})}
        />
      )}

      {tab === 'jobs' && (
        <div data-testid="phone-jobs" className="flex-1 min-h-0 flex flex-col pb-16 bg-white">
          {props.jobsList}
        </div>
      )}

      {/* ── Bottom tabs ──────────────────────────────────────────── */}
      <nav className="absolute bottom-0 inset-x-0 z-20 h-16 pb-[env(safe-area-inset-bottom)] bg-white border-t border-neutral-200 grid grid-cols-3">
        <TabButton icon={<CalendarDays className="w-5 h-5" />} label="Day" on={tab === 'day'} onClick={() => setTab('day')} />
        <TabButton
          icon={<Inbox className="w-5 h-5" />}
          label="Unscheduled"
          badge={waitingCount}
          on={tab === 'unscheduled'}
          onClick={() => setTab('unscheduled')}
        />
        <TabButton icon={<Briefcase className="w-5 h-5" />} label="Jobs" on={tab === 'jobs'} onClick={() => setTab('jobs')} />
      </nav>

      {/* ── Sheets ───────────────────────────────────────────────── */}
      {sheet?.kind === 'plans' && (
        <PhoneSheet title="Plans" onClose={close} testId="phone-plans-sheet">
          {props.workspaces.map((w) => (
            <SheetRow
              key={w.id}
              label={w.name}
              hint={w.id === activeWorkspace?.id ? 'Open now' : w.isArchived ? 'Archived' : undefined}
              onClick={() => {
                close();
                props.onSelectWorkspace(w.id);
              }}
            />
          ))}
          <div className="border-t border-neutral-200" />
          <SheetRow icon={<Plus className="w-5 h-5" />} label="New plan" onClick={() => (close(), props.onCreatePlan())} />
        </PhoneSheet>
      )}

      {sheet?.kind === 'more' && (
        <PhoneSheet title="More" onClose={close} testId="phone-more-sheet">
          <SheetRow
            icon={<Send className="w-5 h-5" />}
            label="Publish day"
            hint={`Publish every ready person's ${dayLabel(activeDay)}`}
            testId="phone-publish-day"
            onClick={() => (close(), props.onPublishDay())}
          />
          <SheetRow icon={<Users className="w-5 h-5" />} label="People" hint="Who is in this plan; add a person" onClick={() => setSheet({kind: 'people'})} />
          <SheetRow icon={<LayoutGrid className="w-5 h-5" />} label="Week schedule" hint="Best on a wider screen" onClick={() => (close(), setWeek(true))} />
          <div className="border-t border-neutral-200" />
          <SheetRow icon={<Pencil className="w-5 h-5" />} label="Rename plan" onClick={() => setSheet({kind: 'rename'})} disabled={!activeWorkspace} />
          <SheetRow icon={<Settings className="w-5 h-5" />} label="Workspace settings" hint="Planning window, archive" onClick={() => (close(), props.onOpenWorkspaceSettings())} />
          {props.onOpenRepeat && <SheetRow icon={<Copy className="w-5 h-5" />} label="Repeat this plan" onClick={() => (close(), props.onOpenRepeat!())} />}
          <SheetRow icon={<LayoutGrid className="w-5 h-5" />} label="Templates" onClick={() => (close(), props.onOpenTemplates())} />
          <SheetRow icon={<UserPlus className="w-5 h-5" />} label="Agent profiles (account)" onClick={() => (close(), props.onOpenAgentProfiles())} />
        </PhoneSheet>
      )}

      {sheet?.kind === 'days' && (
        <PhoneSheet title="Go to a day" onClose={close}>
          {days.map((d) => (
            <SheetRow key={d} label={dayLabel(d)} hint={d === activeDay ? 'Showing now' : undefined} onClick={() => (close(), props.onChangeDay(d))} />
          ))}
        </PhoneSheet>
      )}

      {sheet?.kind === 'people' && (
        <PhoneSheet
          title="People in this plan"
          onClose={close}
          testId="phone-people-sheet"
          footer={
            <button
              type="button"
              data-testid="phone-add-person"
              onClick={() => (close(), props.onAddAgent())}
              className="w-full min-h-12 rounded-xl bg-neutral-900 text-white text-[15px] font-semibold flex items-center justify-center gap-2"
            >
              <UserPlus className="w-5 h-5" /> Add person
            </button>
          }
        >
          {agents.map((a) => (
            <div key={a.id} className="flex items-center min-h-[56px] pl-4 pr-1 border-b border-neutral-100">
              <button type="button" onClick={() => (close(), props.onEditAgent(a.id))} className="flex-1 min-w-0 min-h-11 flex items-center gap-2 text-left">
                <span className="w-3 h-3 rounded-full shrink-0" style={{backgroundColor: a.color}} />
                <span className={`truncate text-[15px] ${a.isVisible ? 'text-neutral-900' : 'text-neutral-400'}`}>{a.name}</span>
                <AgentKindMark agent={a} />
              </button>
              <button
                type="button"
                aria-label={a.isVisible ? `Hide ${a.name}` : `Show ${a.name}`}
                onClick={() => props.onToggleAgent(a.id)}
                className="w-11 h-11 flex items-center justify-center rounded-full text-neutral-600 active:bg-neutral-100"
              >
                {a.isVisible ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
              </button>
            </div>
          ))}
          <a href="/team" className="block px-4 py-3 text-sm text-blue-700 underline">
            Invite someone to the account (Manage users)
          </a>
        </PhoneSheet>
      )}

      {sheet?.kind === 'rename' && activeWorkspace && (
        <RenameSheet
          name={activeWorkspace.name}
          onClose={close}
          onSave={(name) => {
            props.onRenameWorkspace(activeWorkspace.id, name);
            close();
          }}
        />
      )}

      {sheet?.kind === 'add' && (
        <AddTaskSheet
          people={people}
          days={days}
          defaultAgentId={currentId}
          defaultDay={activeDay}
          onClose={close}
          onSave={async (agentId, day, title, minutes) => {
            const err = await props.onAddTask(agentId, day, title, minutes);
            track('phone.task_added', err ? 'failure' : 'success', err ?? undefined);
            if (!err) {
              if (day !== activeDay) props.onChangeDay(day);
              setSelectedId(agentId);
              setShowAll(false);
            }
            return err;
          }}
        />
      )}

      {sheet?.kind === 'card' && (
        <PhoneSheet title={sheet.task.title || 'Task'} onClose={close} testId="phone-card-sheet">
          {(() => {
            const acts = cardActions(sheet.task, sheet.index, sheet.person.tasks.length, sheet.person.isPublished);
            const row = (a: CardAction, icon: React.ReactNode, label: string, hint?: string, danger?: boolean) =>
              acts.includes(a) && (
                <SheetRow key={a} testId={`phone-card-${a}`} icon={icon} label={label} hint={hint} danger={danger} onClick={() => runCardAction(a, sheet.task, sheet.index, sheet.person)} />
              );
            return (
              <>
                <SheetRow icon={<Pencil className="w-5 h-5" />} label="Edit" onClick={() => (close(), props.onOpenTask(sheet.task.id))} />
                {sheet.task.workItemId && (
                  <SheetRow icon={<Briefcase className="w-5 h-5" />} label="Open job" onClick={() => (close(), props.onOpenJob(Number(sheet.task.workItemId)))} />
                )}
                {row('move_up', <ArrowUp className="w-5 h-5" />, 'Move up')}
                {row('move_down', <ArrowDown className="w-5 h-5" />, 'Move down')}
                {row('move_to', <ArrowRightLeft className="w-5 h-5" />, 'Move to…', 'Another person or day')}
                {row('unassign_job', <Undo2 className="w-5 h-5" />, 'Unassign', 'Back to Unscheduled, waiting for a day')}
                {row('return_to_unscheduled', <ArrowDownToLine className="w-5 h-5" />, 'Return to Unscheduled')}
                {row('remove', <Trash2 className="w-5 h-5" />, 'Remove', undefined, true)}
                {acts.length === 0 && (
                  <p className="px-4 py-3 text-sm text-neutral-500 flex items-center gap-2">
                    <Lock className="w-4 h-4" /> This day is published, so its tasks can't be moved here.
                  </p>
                )}
              </>
            );
          })()}
        </PhoneSheet>
      )}

      {sheet?.kind === 'move' && (
        <MoveSheet
          title={sheet.mode === 'move' ? 'Move to…' : 'Assign to…'}
          subject={sheet.mode === 'assign-card' ? cardTitle(sheet.card) : sheet.task.title}
          people={visibleAgents}
          days={days}
          defaultAgentId={sheet.mode === 'move' ? sheet.fromAgentId : currentId}
          defaultDay={activeDay}
          confirmLabel={sheet.mode === 'move' ? 'Move here' : 'Assign'}
          onClose={close}
          onConfirm={async (agentId, day) => {
            if (sheet.mode === 'move') {
              props.onMoveTo(sheet.task.id, agentId, day);
              track('phone.task_moved', 'success');
            } else if (sheet.mode === 'assign-task') {
              props.onAssignBacklogTask(sheet.task.id, agentId, day);
              track('phone.task_assigned', 'success');
            } else {
              const ok = await props.onAssignCard(sheet.card, agentId, day);
              track('phone.job_assigned', ok ? 'success' : 'failure');
              if (!ok) return;
            }
            close();
          }}
        />
      )}
    </div>
  );
}

// ── Pieces ─────────────────────────────────────────────────────────────

function cardTitle(c: BacklogCard): string {
  return `${c.job_title || `Job #${c.work_item_id}`} · ${c.lens_label}`;
}

function TabButton({icon, label, on, onClick, badge}: {icon: React.ReactNode; label: string; on: boolean; onClick: () => void; badge?: number}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={`relative flex flex-col items-center justify-center gap-0.5 text-xs font-medium ${on ? 'text-neutral-900' : 'text-neutral-500'}`}
    >
      {icon}
      {label}
      {!!badge && (
        <span className="absolute top-1.5 left-1/2 ml-2 min-w-5 h-5 px-1 rounded-full bg-amber-500 text-white text-[11px] font-semibold flex items-center justify-center">
          {badge}
        </span>
      )}
      {on && <span className="absolute top-0 inset-x-6 h-0.5 bg-neutral-900 rounded-full" />}
    </button>
  );
}

function EmptyState({text, action}: {text: string; action?: React.ReactNode}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <p className="text-[15px] text-neutral-600">{text}</p>
      {action}
    </div>
  );
}

function DayStatus({person}: {person: PhonePersonDay}) {
  if (!person.timeline) return <span className="text-xs text-neutral-400">No day yet</span>;
  if (person.isPublished)
    return <span className="shrink-0 text-xs font-medium px-2 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">Published</span>;
  return <span className="shrink-0 text-xs font-medium px-2 py-1 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200">Draft</span>;
}

function PersonDay({
  person,
  workspace,
  activeDay,
  onOpenTask,
  onOpenJob,
  onOpenTimeline,
  onPublish,
  onRepublish,
  onAdd,
  onCardMenu,
}: {
  person: PhonePersonDay;
  workspace: Workspace | null;
  activeDay: string;
  onOpenTask: (id: string) => void;
  onOpenJob: (id: number) => void;
  onOpenTimeline: (id: string) => void;
  onPublish: (id: string) => void;
  onRepublish: (id: string) => void;
  onAdd: () => void;
  onCardMenu: (task: Task, index: number) => void;
}) {
  const {agent, timeline} = person;
  const pub = publishState(timeline, person.tasks, workspace);
  const capMin = person.capacityHours * 60;
  const pct = capMin > 0 ? Math.min(100, Math.round((person.totalMinutes / capMin) * 100)) : 0;
  return (
    <div className="p-3 flex flex-col gap-3">
      {/* Person header: start time · load · publish */}
      <section data-testid="phone-person-header" className="rounded-xl bg-white border border-neutral-200 p-3 flex flex-col gap-2.5" style={{borderTopColor: agent.color, borderTopWidth: 4}}>
        <div className="flex items-center gap-2">
          <h2 className="flex-1 min-w-0 truncate text-base font-semibold">{agent.name}</h2>
          {timeline && (
            <button
              type="button"
              data-testid="phone-start-time"
              onClick={() => onOpenTimeline(timeline.id)}
              className="min-h-11 px-3 rounded-lg border border-neutral-200 flex items-center gap-1.5 text-sm font-mono text-neutral-700 active:bg-neutral-100"
              aria-label={`Day starts ${timeline.startTime}. Change start time`}
            >
              <Clock className="w-4 h-4" /> {timeline.startTime}
            </button>
          )}
        </div>
        <div>
          <div className="flex justify-between text-xs text-neutral-600 mb-1">
            <span className={person.isOverCapacity ? 'text-amber-700 font-semibold' : ''}>
              {formatMinutes(person.totalMinutes)} of {person.capacityHours}h{person.isOverCapacity ? ' · over capacity' : ''}
            </span>
            <DayStatus person={person} />
          </div>
          <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
            <div className={`h-full ${person.isOverCapacity ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{width: `${pct}%`}} />
          </div>
        </div>
        {pub.kind === 'publish' && (
          <>
            <button
              type="button"
              data-testid="phone-publish"
              disabled={!pub.ready}
              onClick={() => timeline && onPublish(timeline.id)}
              className="min-h-11 rounded-lg bg-neutral-900 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:bg-neutral-300"
            >
              <Send className="w-4 h-4" /> Publish {agent.name.split(' ')[0]}'s day
            </button>
            {!pub.ready && (
              <ul data-testid="phone-publish-reasons" className="text-xs text-amber-800 flex flex-col gap-0.5">
                {pub.reasons.map((r) => (
                  <li key={r} className="flex gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {r}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {pub.kind === 'republish' && timeline && (
          <button
            type="button"
            data-testid="phone-republish"
            onClick={() => onRepublish(timeline.id)}
            className="min-h-11 rounded-lg border border-neutral-300 text-sm font-semibold flex items-center justify-center gap-2 active:bg-neutral-100"
          >
            <Send className="w-4 h-4" /> Republish
          </button>
        )}
        {pub.kind === 'locked' && <p className="text-xs text-neutral-500 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Published, and work has started — it can't be republished.</p>}
      </section>

      {person.tasks.length === 0 ? (
        <EmptyState
          text={`Nothing planned for ${agent.name} on ${dayLabel(activeDay)}.`}
          action={
            <button type="button" onClick={onAdd} className="min-h-11 px-4 rounded-lg border border-neutral-300 bg-white text-sm font-semibold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add task
            </button>
          }
        />
      ) : (
        <ol data-testid="phone-task-list" className="flex flex-col gap-2">
          {person.tasks.map((t, i) => {
            const sub = cardSubtitle(t);
            return (
              <li key={t.id} data-testid="phone-task-card" className="rounded-xl bg-white border border-neutral-200 flex items-stretch">
                <button type="button" onClick={() => onOpenTask(t.id)} className="flex-1 min-w-0 min-h-[60px] px-3 py-2.5 text-left active:bg-neutral-50 rounded-l-xl">
                  <span className="flex items-center gap-2 text-xs text-neutral-500 font-mono">
                    {person.isPublished && <Lock className="w-3 h-3" />}#{i + 1}
                    {t.planned_start && <span>{t.planned_start}</span>}
                    <span>· {formatMinutes(t.duration || 0)}</span>
                  </span>
                  <span className="block text-[15px] font-medium text-neutral-900 leading-snug mt-0.5 break-words">{t.title}</span>
                  {sub && <span className="block text-xs text-amber-800 mt-0.5 truncate">{sub}</span>}
                  {t.status === 'needs_info' && (
                    <span className="mt-1.5 flex items-start gap-1 text-xs text-red-700">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {t.needsInfoReason || 'Missing required information'}
                    </span>
                  )}
                </button>
                {t.workItemId && (
                  <button
                    type="button"
                    aria-label="Open job"
                    onClick={() => onOpenJob(Number(t.workItemId))}
                    className="w-11 shrink-0 flex items-center justify-center text-neutral-500 active:bg-neutral-100"
                  >
                    <Briefcase className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Actions for ${t.title}`}
                  data-testid="phone-task-actions"
                  onClick={() => onCardMenu(t, i)}
                  className="w-12 shrink-0 flex items-center justify-center text-neutral-600 border-l border-neutral-100 active:bg-neutral-100 rounded-r-xl"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function Unscheduled({
  cards,
  cardsError,
  backlogTasks,
  onCreate,
  onOpenTask,
  onAssignCard,
  onAssignTask,
}: {
  cards: BacklogCard[];
  cardsError: string | null;
  backlogTasks: Task[];
  onCreate: (title: string, minutes: number) => void;
  onOpenTask: (id: string) => void;
  onAssignCard: (c: BacklogCard) => void;
  onAssignTask: (t: Task) => void;
}) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const c = checkAddTask({title, minutes: ''});
    if (!c.ok) {
      setError(c.errors.title ?? null);
      return;
    }
    onCreate(c.title, c.minutes);
    track('phone.backlog_added', 'success');
    setTitle('');
    setError(null);
  };
  const empty = cards.length === 0 && backlogTasks.length === 0;
  return (
    <div data-testid="phone-unscheduled" className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-20">
      <form
        className="p-3 bg-white border-b border-neutral-200"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="block text-xs font-medium text-neutral-600 mb-1" htmlFor="phone-backlog-add">
          Add to Unscheduled
        </label>
        <div className="flex gap-2">
          <input
            id="phone-backlog-add"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task name"
            className="flex-1 min-w-0 min-h-11 px-3 rounded-lg border border-neutral-300 text-base"
          />
          <button type="submit" className="min-h-11 px-4 rounded-lg bg-neutral-900 text-white text-sm font-semibold">
            Add
          </button>
        </div>
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      </form>
      {cardsError && <p className="m-3 text-sm text-red-700">{cardsError}</p>}
      {empty ? (
        <EmptyState text="Nothing unscheduled — everything is placed on a day." />
      ) : (
        <ul className="p-3 flex flex-col gap-2">
          {cards.map((c) => (
            <li key={c.card_key} data-testid="phone-waiting-card" className="rounded-xl bg-white border border-neutral-200 p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-medium leading-snug break-words">{c.job_title || `Job #${c.work_item_id}`}</p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {c.lens_label} · {c.step_count} step{c.step_count === 1 ? '' : 's'} · {formatMinutes(c.expected_minutes || 0)}
                </p>
              </div>
              <button type="button" data-testid="phone-assign-card" onClick={() => onAssignCard(c)} className="shrink-0 min-h-11 px-4 rounded-lg bg-neutral-900 text-white text-sm font-semibold">
                Assign…
              </button>
            </li>
          ))}
          {backlogTasks.map((t) => (
            <li key={t.id} className="rounded-xl bg-white border border-neutral-200 flex items-center gap-2 pr-3">
              <button type="button" onClick={() => onOpenTask(t.id)} className="flex-1 min-w-0 min-h-[60px] px-3 py-2 text-left">
                <span className="block text-[15px] font-medium break-words">{t.title}</span>
                <span className="block text-xs text-neutral-500">{formatMinutes(t.duration || 0)}</span>
              </button>
              <button type="button" onClick={() => onAssignTask(t)} className="shrink-0 min-h-11 px-4 rounded-lg border border-neutral-300 text-sm font-semibold">
                Assign…
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({label, htmlFor, error, children}: {label: string; htmlFor: string; error?: string; children: React.ReactNode}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      {children}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

const inputCls = 'w-full min-h-12 px-3 rounded-lg border border-neutral-300 bg-white text-base';

function AddTaskSheet({
  people,
  days,
  defaultAgentId,
  defaultDay,
  onClose,
  onSave,
}: {
  people: PhonePersonDay[];
  days: string[];
  defaultAgentId: string | null;
  defaultDay: string;
  onClose: () => void;
  onSave: (agentId: string, day: string, title: string, minutes: number) => Promise<string | null>;
}) {
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('');
  const [agentId, setAgentId] = useState(defaultAgentId ?? people[0]?.agent.id ?? '');
  const [day, setDay] = useState(days.includes(defaultDay) ? defaultDay : days[0] ?? defaultDay);
  const [errors, setErrors] = useState<{title?: string; minutes?: string}>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const titleRef = useRef<HTMLInputElement>(null);

  const dirty = title.trim() !== '' || minutes.trim() !== '';
  const tryClose = () => {
    if (dirty && !saving && !confirm('Discard this task?')) return;
    onClose();
  };

  const save = async (again: boolean) => {
    if (saving) return;
    const c = checkAddTask({title, minutes});
    setErrors(c.errors);
    setServerError(null);
    if (!c.ok || !agentId) return;
    setSaving(true);
    const err = await onSave(agentId, day, c.title, c.minutes);
    setSaving(false);
    if (err) {
      // Keep every field as typed; say why next to the form.
      setServerError(err);
      return;
    }
    if (again) {
      setTitle('');
      setSavedCount((n) => n + 1);
      titleRef.current?.focus();
    } else onClose();
  };

  return (
    <PhoneSheet
      title="Add task"
      onClose={tryClose}
      tall
      testId="phone-add-sheet"
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void save(true)}
            className="flex-1 min-h-12 rounded-xl border border-neutral-300 text-[15px] font-semibold disabled:opacity-50"
          >
            Save + another
          </button>
          <button
            type="button"
            data-testid="phone-add-save"
            disabled={saving}
            onClick={() => void save(false)}
            className="flex-1 min-h-12 rounded-xl bg-neutral-900 text-white text-[15px] font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      }
    >
      <form
        className="p-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        {savedCount > 0 && <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">Added {savedCount}. Keep going.</p>}
        {serverError && (
          <p role="alert" data-testid="phone-add-error" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {serverError}
          </p>
        )}
        <Field label="Task" htmlFor="phone-add-title" error={errors.title}>
          <input
            id="phone-add-title"
            ref={titleRef}
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={(e) => e.currentTarget.scrollIntoView({block: 'center'})}
            placeholder="What needs doing?"
            enterKeyHint="done"
            className={`${inputCls} ${errors.title ? 'border-red-400' : ''}`}
          />
        </Field>
        <Field label="Who" htmlFor="phone-add-who">
          <select id="phone-add-who" value={agentId} onChange={(e) => setAgentId(e.target.value)} className={inputCls}>
            {people.map((p) => (
              <option key={p.agent.id} value={p.agent.id}>
                {p.agent.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Day" htmlFor="phone-add-day">
          <select id="phone-add-day" value={day} onChange={(e) => setDay(e.target.value)} className={inputCls}>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Minutes (optional, 30 if blank)" htmlFor="phone-add-min" error={errors.minutes}>
          <input
            id="phone-add-min"
            inputMode="numeric"
            pattern="[0-9]*"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            onFocus={(e) => e.currentTarget.scrollIntoView({block: 'center'})}
            placeholder="30"
            className={`${inputCls} ${errors.minutes ? 'border-red-400' : ''}`}
          />
        </Field>
        <p className="text-xs text-neutral-500">It goes at the end of that person's day. Tap it afterwards to add notes or change its start.</p>
      </form>
    </PhoneSheet>
  );
}

function MoveSheet({
  title,
  subject,
  people,
  days,
  defaultAgentId,
  defaultDay,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  subject: string;
  people: Agent[];
  days: string[];
  defaultAgentId: string | null;
  defaultDay: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (agentId: string, day: string) => Promise<void>;
}) {
  const [agentId, setAgentId] = useState(defaultAgentId ?? people[0]?.id ?? '');
  const [day, setDay] = useState(days.includes(defaultDay) ? defaultDay : days[0] ?? defaultDay);
  const [busy, setBusy] = useState(false);
  return (
    <PhoneSheet
      title={title}
      onClose={onClose}
      tall
      testId="phone-move-sheet"
      footer={
        <button
          type="button"
          data-testid="phone-move-confirm"
          disabled={!agentId || !day || busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm(agentId, day);
            setBusy(false);
          }}
          className="w-full min-h-12 rounded-xl bg-neutral-900 text-white text-[15px] font-semibold disabled:opacity-50"
        >
          {busy ? 'Working…' : `${confirmLabel}${agentId ? ` · ${people.find((p) => p.id === agentId)?.name ?? ''}` : ''} · ${dayLabel(day)}`}
        </button>
      }
    >
      <p className="px-4 pt-3 text-sm text-neutral-600 break-words">{subject}</p>
      <h3 className="px-4 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Who</h3>
      <div role="radiogroup" aria-label="Who">
        {people.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={agentId === p.id}
            onClick={() => setAgentId(p.id)}
            className={`w-full min-h-[52px] flex items-center gap-3 px-4 text-left ${agentId === p.id ? 'bg-neutral-100' : ''}`}
          >
            <span className={`w-5 h-5 rounded-full border-2 shrink-0 ${agentId === p.id ? 'border-neutral-900 bg-neutral-900 ring-2 ring-white ring-inset' : 'border-neutral-300'}`} />
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{backgroundColor: p.color}} />
            <span className="text-[15px] truncate">{p.name}</span>
          </button>
        ))}
      </div>
      <h3 className="px-4 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Day</h3>
      <div className="px-4 pb-4">
        <select aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} className={inputCls}>
          {days.map((d) => (
            <option key={d} value={d}>
              {dayLabel(d)}
            </option>
          ))}
        </select>
      </div>
    </PhoneSheet>
  );
}

function RenameSheet({name, onClose, onSave}: {name: string; onClose: () => void; onSave: (name: string) => void}) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  return (
    <PhoneSheet
      title="Rename plan"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={() => {
            const v = value.trim();
            if (!v) return setError('Give the plan a name.');
            onSave(v);
          }}
          className="w-full min-h-12 rounded-xl bg-neutral-900 text-white text-[15px] font-semibold"
        >
          Save
        </button>
      }
    >
      <div className="p-4">
        <input aria-label="Plan name" autoFocus value={value} onChange={(e) => setValue(e.target.value)} className={inputCls} />
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      </div>
    </PhoneSheet>
  );
}

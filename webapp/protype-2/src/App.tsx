import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import MapVersionBadge from './MapVersionBadge';
import {anchorForSeam, moveOneStep} from './matrixOrder';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Send,
  Square,
  Play,
  RotateCcw,
  CheckCircle2,
  CircleDashed,
  HelpCircle,
  Info,
  ChevronDown,
  ChevronRight,
  Check,
  MessageSquare,
  LayoutGrid,
  Search,
  Plus,
  X,
  GripHorizontal,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  Bot,
  MessageCircle,
  Share2,
  Paperclip,
  Sparkles,
  AtSign,
  Box,
  Bookmark,
  MousePointer2,
  Folder,
  Settings,
  ArrowLeft,
  LogOut,
  BarChart2,
  Bug,
  ListChecks,
  Rocket,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { Message, MessageActivity, MatrixCell, CellStatus, Stage, Lens, ToolTraceEntry, isMetricsActorFields, parseMetricValue, calcStageHealth } from './types';
import type {MetricsActorFields} from './types';
import {cloneCellSnapshot, hasPendingCellChanges, resolveCellPersistenceBaseline} from './cellPersistence';
import { STAGES as INITIAL_STAGES, LENSES as INITIAL_LENSES, ACTOR_TEMPLATES, METRICS_THRESHOLDS, getMetricColor, METRICS_ACTOR_ENABLED } from './constants';
import JourneyMatrixTabulator from './JourneyMatrixTabulator';
import { JourneyHealthWidget } from './JourneyHealthWidget';
import {ActorSetupWizard} from './ActorSetupWizard';
import type {ActorWizardInput} from './ActorSetupWizard';
import {StageEditPanel} from './StageEditPanel';
import StepNeeds from './requirements/StepNeeds';
import {buildCellReferenceLabel, buildCellShorthand, buildSelectedCellContext} from './cellIdentifiers';
import type {CellUpdateSummary} from './cellIdentifiers';
import {
  addJourneyLens,
  updateLensActorFields,
  addJourneyStage,
  reorderJourneyStages,
  reorderJourneyLenses,
  buildSelectedCellPayload,
  createConversation,
  createDraftJourneyMap,
  deleteConversation,
  deleteMessage,
  getConversation,
  listConversations,
  listJourneyMaps,
  createJourneyLink,
  friendlyError,
  loadJourneyArchitectureBundle,
  listJourneyLinksForMap,
  listInboundLinksForMap,
  getMapLinks,
  updateJourneyLink,
  deleteJourneyLink,
  getJourneyCell,
  loadJourneyMapBundle,
  removeJourneyLens,
  removeJourneyStage,
  renameJourneyLens,
  renameJourneyStage,
  updateStageDetails,
  sendAiMessage,
  fetchToolLogs,
  updateConversation,
  updateJourneyCell,
  saveJourneySettings,
  saveSmartAiSettings,
  type ConversationListItem,
  type XanoAgentConversation,
  type XanoJourneyMap,
  type HydratedJourneyMapBundle,
  type JourneySettings,
  type SmartAiSettings,
  type InterviewDepth,
  type InsightStandard,
  type LensPriority,
  SMART_AI_DEFAULTS,
  type JourneyLinkType,
  type ParentJourneyContext,
  fetchScorecard,
  type ScorecardResult,
  listJourneyLensPlannedWork,
  setLensPlannedWork,
  listJourneyStageOwners,
  publishMapVersion,
  getMapReadiness,
  getMapKind,
  setMapKind as saveMapKind,
  listMapVersions,
  type MapVersionsResponse,
  type GateFailure,
} from './xano';
import {doesPlannedWork} from './stageOwnerModel';
import {computeMapReadiness, computeKnowledgeReadiness, type ReadinessLensInput, type ReadinessStageInput, type ReadinessCellInput} from './readiness';
import {KIND_CHOICES, KIND_LOCKED_MESSAGE, knowledgeStagesFromMap, normalizeKind, publishNote, type MapKind} from './mapkind/kindModel';
import {LINK_TYPE_HELP, stageExceptionTargets, type LiveCellLink} from './exceptions/exceptionLinks';
import type {CellLinkInfo} from './journeyMatrixTabulatorHelpers';
import {buildStripView, removeLinkFailureText} from './links/linkAppFixes';
import {buildCalledFrom, buildCellLinkMap, cellLinksFor, panelLinkRules, removeConfirmText, toBadge, type CellLink, type MapLinksAnswer} from './links/linkBadges';
import {listItemTypes} from './catalog/catalogApi';
import {listMethods} from './catalog/catalogApi';
import type {ItemType, CatalogMethod} from './catalog/catalogTypes';
import {createItemsRow, deleteItemsRow, setItemsRowItems, saveItemsCell, getItemsRowItems, type ChosenItemDetail} from './items/itemsApi';
import {createCommunicationRow, saveCommunicationRules} from './communication/communicationApi';
import {CommunicationCellEditor, type CommunicationCellEditorHandle} from './communication/CommunicationCellEditor';
import {describeRule, type CommRule} from './communication/ruleValidation';
import {COMMUNICATION_TEMPLATE_KEY, isSystemRow} from './communication/systemRow';
import {communicationFindings, type FrozenRule} from './communication/gateFindings';
import {buildCommunicationBlock} from './communication/snapshotBlock';
import {ItemsCellEditor, type ItemsCellEditorHandle} from './items/ItemsCellEditor';
import {ItemsPickerModal} from './items/ItemsPickerModal';

type InitialLoadState = 'loading' | 'ready' | 'empty' | 'error';

const buildScaffoldCells = (stages: Stage[], lenses: Lens[]): MatrixCell[] =>
  stages.flatMap((stage) =>
    lenses.map((lens) => ({
      id: `${stage.id}-${lens.id}`,
      stageId: stage.id,
      stageKey: stage.key ?? stage.id,
      lensId: lens.id,
      lensKey: lens.key ?? lens.id,
      content: '',
      status: 'open' as CellStatus,
      isLocked: false,
    })),
  );

const SCAFFOLD_CELLS = buildScaffoldCells(INITIAL_STAGES, INITIAL_LENSES);

const DEFAULT_MATRIX_EDIT_ERROR = 'Create or load a persisted journey map before editing the matrix.';

const normalizePersistedCellStatus = (value: CellStatus | null | undefined, fallback: CellStatus): CellStatus => {
  if (value === 'confirmed' || value === 'draft' || value === 'open') {
    return value;
  }
  return fallback;
};

const resolveXanoId = (entity: {id: string; xanoId?: number}, entityName: string) => {
  if (typeof entity.xanoId === 'number' && Number.isFinite(entity.xanoId)) {
    return entity.xanoId;
  }

  const parsedId = Number(entity.id);
  if (Number.isInteger(parsedId) && parsedId > 0) {
    return parsedId;
  }

  throw new Error(`Cannot persist ${entityName} edits because this record is not backed by a saved Xano row yet.`);
};

// Prefer the server's own sentence (XanoHttpError.serverMessage — e.g. "That
// column order doesn't match this map's columns, so nothing was changed.
// (E-ORD-001)") over the technical "Xano POST /x failed (400): {...}" blob.
// The blob stays in error.message for logs; a person should never see it.
const getErrorMessage = (error: unknown, fallback: string) => {
  const serverMessage = (error as {serverMessage?: string | null} | null)?.serverMessage;
  if (serverMessage) return serverMessage;
  return error instanceof Error ? error.message : fallback;
};

// ── Transparency Layer helpers ──────────────────────────────────────────────

const TOOL_CATEGORY_ICON: Record<string, string> = {
  read: '🔍',
  write: '✏️',
  status: '🔒',
  structure: '🏗️',
};

/** Returns a coloured dot className based on the tool's output_summary. */
function getStatusDotClass(entry: ToolTraceEntry): string {
  if (entry.toolCategory === 'read') return 'bg-zinc-300'; // ⚪ neutral
  const out = entry.outputSummary ?? '';
  if (/^applied|filled|written/i.test(out)) return 'bg-emerald-500'; // 🟢
  if (/^skipped|^failed/i.test(out)) return 'bg-red-500';             // 🔴
  return 'bg-zinc-300';
}

interface ActivityPanelProps {
  msgId: string;
  activity: MessageActivity;
  isTraceExpanded: boolean;
  isReasoningExpanded: boolean;
  onToggleTrace: () => void;
  onToggleReasoning: () => void;
  showReasoning?: boolean;
}

function ActivityPanel({
  activity,
  isTraceExpanded,
  isReasoningExpanded,
  onToggleTrace,
  onToggleReasoning,
  showReasoning = true,
}: ActivityPanelProps) {
  const toolTrace: ToolTraceEntry[] = activity.toolTrace ?? [];
  const hasTrace = toolTrace.length > 0;
  const hasThinking = Boolean(activity.thinking);
  const readCount = toolTrace.filter((t) => t.toolCategory === 'read').length;

  const showChip =
    activity.cellsUpdated > 0 ||
    activity.structureChanged ||
    hasTrace;

  if (!showChip) return null;

  return (
    <div className="ml-8 mt-0.5 space-y-1.5">
      {/* Layer 1: compact activity chip */}
      <button
        type="button"
        onClick={hasTrace ? onToggleTrace : undefined}
        className={`flex items-center gap-1.5 text-[10px] text-zinc-400 font-medium transition-colors ${
          hasTrace ? 'cursor-pointer hover:text-zinc-600' : 'cursor-default'
        }`}
      >
        {readCount > 0 && <span>📖 {readCount} read</span>}
        {readCount > 0 && activity.cellsUpdated > 0 && <span className="text-zinc-300">·</span>}
        {activity.cellsUpdated > 0 && (
          <span>✏️ {activity.cellsUpdated} updated</span>
        )}
        {activity.structureChanged && (
          <>
            {(readCount > 0 || activity.cellsUpdated > 0) && <span className="text-zinc-300">·</span>}
            <span>🏗️ Structure changed</span>
          </>
        )}
        {(activity.cellsUpdated > 0 || activity.structureChanged || readCount > 0) && (
          <>
            <span className="text-zinc-300">·</span>
            <span>{activity.progress.percentage}% complete</span>
          </>
        )}
        {hasTrace && (
          <span className="text-zinc-300 ml-0.5">
            {isTraceExpanded
              ? <ChevronDown className="w-2.5 h-2.5 inline" />
              : <ChevronRight className="w-2.5 h-2.5 inline" />}
          </span>
        )}
      </button>

      {/* Layer 2: tool trace panel */}
      {isTraceExpanded && hasTrace && (
        <div className="border border-zinc-100 rounded-lg bg-zinc-50/70 overflow-hidden divide-y divide-zinc-100">
          {toolTrace.map((entry, idx) => (
            <div key={idx} className="flex items-start gap-2 px-2.5 py-1.5 text-[10px]">
              <span className="shrink-0 mt-1.5">
                <span className={`inline-block w-1.5 h-1.5 rounded-full ${getStatusDotClass(entry)}`} />
              </span>
              <span className="shrink-0 mt-px">
                {TOOL_CATEGORY_ICON[entry.toolCategory] ?? '🔧'}
              </span>
              <div className="min-w-0 flex-1">
                <span className="font-medium text-zinc-700">{entry.toolName}</span>
                {entry.inputSummary && (
                  <>
                    <span className="text-zinc-300 mx-1">·</span>
                    <span className="text-zinc-500">{entry.inputSummary}</span>
                  </>
                )}
                {entry.outputSummary && entry.outputSummary !== entry.inputSummary && (
                  <>
                    <span className="text-zinc-300 mx-1">→</span>
                    <span className="text-zinc-400">{entry.outputSummary}</span>
                  </>
                )}
              </div>
            </div>
          ))}

          {/* Layer 3 toggle — only when thinking is present */}
          {hasThinking && (
            <button
              type="button"
              onClick={onToggleReasoning}
              className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 transition-colors"
            >
              <span>💭</span>
              <span>{isReasoningExpanded ? 'Hide AI reasoning' : 'Show AI reasoning'}</span>
              {isReasoningExpanded
                ? <ChevronDown className="w-2.5 h-2.5 ml-auto" />
                : <ChevronRight className="w-2.5 h-2.5 ml-auto" />}
            </button>
          )}
        </div>
      )}

      {/* Layer 3: reasoning panel — hidden when show_reasoning is off */}
      {showReasoning && isReasoningExpanded && hasThinking && (
        <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-100 text-[10px] text-zinc-400 italic leading-relaxed">
          {activity.thinking}
        </div>
      )}
    </div>
  );
}

// ── Build Summary Panel (ARO-05) — collapsible per-phase table after build ──

interface PhaseSummaryEntry {
  phase_key: string;
  tools_called: number;
  cells_written: number;
  step_limit_warning: boolean;
}

function phaseStatusIcon(entry: PhaseSummaryEntry): string {
  if (entry.tools_called === 0) return '❌';
  if (entry.step_limit_warning) return '⚠️';
  return '✅';
}

function BuildSummaryPanel({ phases }: { phases: PhaseSummaryEntry[] }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const filledCount = phases.reduce((sum, p) => sum + p.cells_written, 0);
  return (
    <div className="mt-2">
      <button
        onClick={() => setIsExpanded((v) => !v)}
        className="flex items-center gap-1.5 text-[10px] text-emerald-600 font-medium hover:text-emerald-800 transition-colors"
      >
        <span>📋 Build Summary</span>
        <span className="text-zinc-400">— {phases.length} phases · {filledCount} cells filled</span>
        {isExpanded ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronRight className="w-2.5 h-2.5" />}
      </button>
      {isExpanded && (
        <div className="mt-1 border border-zinc-100 rounded-lg overflow-hidden">
          <table className="w-full text-[10px]">
            <thead>
              <tr className="bg-zinc-50 text-zinc-400 uppercase tracking-wider">
                <th className="text-left px-2.5 py-1.5 font-medium">Phase</th>
                <th className="text-center px-2 py-1.5 font-medium">Status</th>
                <th className="text-right px-2 py-1.5 font-medium">Tools</th>
                <th className="text-right px-2.5 py-1.5 font-medium">Cells</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {phases.map((p) => (
                <tr key={p.phase_key} className="bg-white hover:bg-zinc-50/80">
                  <td className="px-2.5 py-1 font-mono text-zinc-700">{p.phase_key}</td>
                  <td className="px-2 py-1 text-center">{phaseStatusIcon(p)}</td>
                  <td className="px-2 py-1 text-right text-zinc-500">{p.tools_called}</td>
                  <td className="px-2.5 py-1 text-right text-zinc-700 font-medium">{p.cells_written}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Debug Panel (Layer 4) — toggle via localStorage:emgram_debug_mode ────────

const TOOL_CATEGORY_COLOR: Record<string, string> = {
  read    : 'text-blue-500',
  write   : 'text-emerald-600',
  status  : 'text-violet-500',
  structure: 'text-amber-500',
};

interface DebugPanelProps {
  journeyMapId: number;
  turnId: string;
  stepLimitWarning: boolean;
}

function DebugPanel({ journeyMapId, turnId, stepLimitWarning }: DebugPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [toolCalls, setToolCalls] = useState<import('./xano').ToolLogEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExpand = useCallback(async () => {
    const next = !isExpanded;
    setIsExpanded(next);
    if (next && toolCalls === null && !loading) {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchToolLogs(journeyMapId, turnId);
        setToolCalls(result.tool_calls ?? []);
      } catch {
        setError('Failed to load tool logs');
      } finally {
        setLoading(false);
      }
    }
  }, [isExpanded, toolCalls, loading, journeyMapId, turnId]);

  return (
    <div className="ml-8 mt-0.5">
      <button
        type="button"
        onClick={handleExpand}
        className="flex items-center gap-1.5 text-[10px] text-amber-500 font-medium hover:text-amber-700 transition-colors"
      >
        <span>🔧 Debug</span>
        {toolCalls !== null && <span className="text-zinc-400">— {toolCalls.length} tool calls</span>}
        {isExpanded
          ? <ChevronDown className="w-2.5 h-2.5" />
          : <ChevronRight className="w-2.5 h-2.5" />}
      </button>

      {isExpanded && (
        <div className="mt-1 border border-amber-100 rounded-lg bg-amber-50/50 overflow-hidden">
          {stepLimitWarning && (
            <div className="px-2.5 py-1.5 bg-amber-100 text-[10px] text-amber-700 font-medium">
              ⚠ Step limit warning — agent may have been cut off before completing all operations
            </div>
          )}
          {loading && (
            <div className="px-2.5 py-2 text-[10px] text-zinc-400">Loading tool logs…</div>
          )}
          {error && (
            <div className="px-2.5 py-2 text-[10px] text-red-500">{error}</div>
          )}
          {!loading && !error && toolCalls !== null && toolCalls.length === 0 && (
            <div className="px-2.5 py-2 text-[10px] text-zinc-400">No tool log records found for this turn.</div>
          )}
          {!loading && toolCalls !== null && toolCalls.length > 0 && (
            <div className="divide-y divide-amber-100">
              {toolCalls.map((call, idx) => {
                const isSkipped = call.output_summary?.toLowerCase().includes('skipped') || call.output_summary?.toLowerCase().includes('not_found');
                return (
                  <div
                    key={call.id ?? idx}
                    className={`flex items-start gap-2 px-2.5 py-1.5 text-[10px] ${isSkipped ? 'bg-amber-100/60' : ''}`}
                  >
                    <span className="text-zinc-400 shrink-0 w-4 text-right">{call.execution_order}</span>
                    <span className={`shrink-0 font-medium ${TOOL_CATEGORY_COLOR[call.tool_category] ?? 'text-zinc-500'}`}>
                      {call.tool_name}
                    </span>
                    {call.input_summary && (
                      <span className="text-zinc-500 truncate">{call.input_summary}</span>
                    )}
                    {call.output_summary && (
                      <>
                        <span className="text-zinc-300 shrink-0">→</span>
                        <span className={`truncate ${isSkipped ? 'text-amber-600 font-medium' : 'text-zinc-400'}`}>
                          {call.output_summary}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="px-2.5 py-1 border-t border-amber-100 text-[9px] text-zinc-400 font-mono">
            turn_id: {turnId}
          </div>
        </div>
      )}
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────

// AUTH-1 (US-AUTH-1-05) — plain-language copy for each readiness.ts reason
// code. Reason codes themselves stay stable identifiers (readiness.ts never
// emits prose); this is the one place that turns a code into a sentence.
const READINESS_REASON_COPY: Record<string, string> = {
  NO_WORK_TYPE_NAME: 'Map needs a title',
  NO_STAGES: 'Add at least one stage',
  NO_STAGE_NAME: 'Stage needs a name',
  NO_OWNER: 'No owner set for this stage',
  OWNER_NOT_WORK_ROLE: "Owner doesn't do planned work — pick a different owner or turn the switch on",
  NO_TASK: "Owner's cell is missing a task",
  NO_DURATION: "Owner's cell is missing a duration",
  PARTIAL_WORK_CELL: 'A work cell is half-filled — needs both a task and a duration',
  // MAPKIND-1 (US-MAPKIND-1-05) — knowledge maps only.
  STAGE_HAS_NO_TEXT: 'Write what this stage says',
};

export default function App({ journeyMapId }: { journeyMapId?: number }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const architectureId = searchParams.get('arch') ? Number(searchParams.get('arch')) : null;
  const fromScenarios = searchParams.get('tab') === 'scenarios';
  const [isDebugMode, setIsDebugMode] = useState(() => localStorage.getItem('emgram_debug_mode') === 'true');
  const toggleDebugMode = useCallback(() => {
    setIsDebugMode((v: boolean) => {
      const next = !v;
      localStorage.setItem('emgram_debug_mode', String(next));
      return next;
    });
  }, []);
  const { user, logout } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [cells, setCells] = useState<MatrixCell[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [lenses, setLenses] = useState<Lens[]>([]);
  const [journeyMapRecord, setJourneyMapRecord] = useState<XanoJourneyMap | null>(null);
  const [cellLinkMap, setCellLinkMap] = useState<Map<number, CellLinkInfo>>(new Map());
  // EXC-1 (US-EXC-1-01) — every live link on this map (cellLinkMap keeps
  // only one per cell), for the stage-header "exception →" chip.
  const [liveCellLinks, setLiveCellLinks] = useState<LiveCellLink[]>([]);
  // LINK-1 story 05 — every link of every cell (with target title/status and the Items-cell flag), and the maps that
  // link TO this one, from the one shared reader. null = not loaded (the older single-marker data is the fallback).
  const [mapLinks, setMapLinks] = useState<MapLinksAnswer | null>(null);
  const linksMapIdRef = useRef<number | null>(null);
  const [linkEditId, setLinkEditId] = useState<number | null>(null);
  const [linkEditLabel, setLinkEditLabel] = useState('');
  const [linkEditType, setLinkEditType] = useState<JourneyLinkType>('exception');
  const [linkEditError, setLinkEditError] = useState<string | null>(null);
  const [linkEditBusy, setLinkEditBusy] = useState(false);
  const [pendingRemoveLink, setPendingRemoveLink] = useState<CellLink | null>(null);
  const [calledFromOpen, setCalledFromOpen] = useState(false);
  // EXC-1 — the server's exception-link warnings, read when the checklist opens.
  const [exceptionWarnings, setExceptionWarnings] = useState<GateFailure[]>([]);
  // Cell-level link creation state
  const [siblingMaps, setSiblingMaps] = useState<XanoJourneyMap[]>([]);
  const [siblingMapsLoaded, setSiblingMapsLoaded] = useState(false);
  const [cellLinkType, setCellLinkType] = useState<JourneyLinkType>('exception');
  const [cellLinkTargetId, setCellLinkTargetId] = useState<number | 'new' | ''>('');
  const [cellLinkNewTitle, setCellLinkNewTitle] = useState('');
  const [cellLinkCreating, setCellLinkCreating] = useState(false);
  const [cellLinkError, setCellLinkError] = useState<string | null>(null);
  const [cellLinkSuccess, setCellLinkSuccess] = useState(false);
  const [conversationRecord, setConversationRecord] = useState<XanoAgentConversation | null>(null);
  const [initialLoadState, setInitialLoadState] = useState<InitialLoadState>('loading');
  const [isXanoSyncing, setIsXanoSyncing] = useState(true);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [lastUpdateSummaries, setLastUpdateSummaries] = useState<CellUpdateSummary[]>([]);
  const [xanoError, setXanoError] = useState<string | null>(null);
  const [matrixSyncSource, setMatrixSyncSource] = useState<'local' | 'map-only' | 'crud' | 'business'>('local');
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [selectedCellSnapshot, setSelectedCellSnapshot] = useState<MatrixCell | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isChatMode, setIsChatMode] = useState(false); // false = Interview Mode, true = Chat Mode
  // SCM: sub-mode for chat panel — 'default' | 'specialist' | 'consortium'
  const [chatSubMode, setChatSubMode] = useState<'default' | 'specialist' | 'consortium'>('default');
  const [activeSpecialistKey, setActiveSpecialistKey] = useState<string | null>(null);
  const [activeConsortiumKeys, setActiveConsortiumKeys] = useState<string[]>([]);
  // MSR: badge→popover open state
  const [isModePopoverOpen, setIsModePopoverOpen] = useState(false);
  const [isSmartAiSettingsOpen, setIsSmartAiSettingsOpen] = useState(false);
  const [smartAiSettings, setSmartAiSettings] = useState<SmartAiSettings>({...SMART_AI_DEFAULTS});
  const [isSmartAiSettingsSaving, setIsSmartAiSettingsSaving] = useState(false);
  const [smartAiSettingsError, setSmartAiSettingsError] = useState<string | null>(null);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);
  const [isQuestionMode, setIsQuestionMode] = useState(true);

  // ── Build loop state (AMBC) ──
  const [isBuildLooping, setIsBuildLooping] = useState(false);
  const [buildLoopProgress, setBuildLoopProgress] = useState(0);
  const [buildLoopTurnDisplay, setBuildLoopTurnDisplay] = useState(0);
  const isBuildLoopingRef = useRef(false);
  // ORD-1 (US-ORD-1-05) — a row insert goes through the actor wizard (the row
  // needs an actor type), so the seam's anchor is parked here until it confirms.
  const pendingLensAnchorRef = useRef<number | undefined>(undefined);
  const buildLoopTurnsRef = useRef(0);
  const buildStallCountRef = useRef(0);
  // Tracks which conversation ID has already received the auto-greeting so we don't re-send
  const greetedConvIdRef = useRef<number | null>(null);
  // ── Abort + elapsed timer ──
  const abortControllerRef = useRef<AbortController | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // ── Build summary (ARO-05) ──
  const phaseSummaryRef = useRef<PhaseSummaryEntry[]>([]);
  const [completedBuildSummary, setCompletedBuildSummary] = useState<PhaseSummaryEntry[] | null>(null);
  // ── Phase queue (BPC-01) ──
  const buildPhaseIndexRef = useRef(0);
  const BUILD_PHASES: Array<{key: string; prompt: string; builderMode: boolean}> = [
    { key: 'scaffold',    prompt: '[BUILD_PHASE:scaffold] Scaffold stages and lenses only. DO NOT fill any cells. DO NOT call batch_update or update_actor_cell_fields. Report what you created.',                                                                                                              builderMode: false },
    { key: 'identity',    prompt: '[BUILD_PHASE:identity] Fill actor identity fields (persona_description, primary_goal, standing_constraints) for all actor lenses using update_actor_identity only. DO NOT call batch_update. DO NOT write to any cells.',                                                   builderMode: false },
    { key: 'description', prompt: '[BUILD_PHASE:description] Fill the Description lens ONLY across all stages. Use batch_update only. DO NOT call update_actor_cell_fields. DO NOT touch any other lens.',                                                                                                     builderMode: true  },
    { key: 'customer',    prompt: '[BUILD_PHASE:customer] Fill Customer actor lenses ONLY (actor_type=customer) across all stages. Use update_actor_cell_fields only. DO NOT call batch_update. DO NOT touch non-customer lenses.',                                                                             builderMode: true  },
    { key: 'internal',    prompt: '[BUILD_PHASE:internal] Fill Internal actor lenses ONLY (actor_type=internal) across all stages. Use update_actor_cell_fields only. DO NOT call batch_update. DO NOT touch non-internal lenses.',                                                                            builderMode: true  },
    { key: 'structural',  prompt: '[BUILD_PHASE:structural] Fill structural lenses ONLY (Top Pain Point, Key Variable, Cascade Risk, Systems — actor_type empty) across all stages. Use batch_update only. DO NOT call update_actor_cell_fields. DO NOT touch actor lenses.',                                 builderMode: true  },
    { key: 'metrics',     prompt: '[BUILD_PHASE:metrics] Fill Metrics and Financial actor lenses ONLY (actor_type=metrics or actor_type=financial) across all stages. Use update_actor_cell_fields only. DO NOT call batch_update. DO NOT touch non-metrics lenses.',                                         builderMode: true  },
    { key: 'verify',      prompt: '[BUILD_PHASE:verify] Run cross-lens consistency check ONLY. Call get_map_state. Surface inconsistencies only. DO NOT call any write tools (batch_update, update_actor_cell_fields, mutate_structure, scaffold_structure).',                                                builderMode: false },
  ];
  const BUILD_LOOP_MAX_TURNS = BUILD_PHASES.length;
  const BUILD_COMPLETE_THRESHOLD = 95;
  const BUILD_REQUEST_REGEX = /build.*map|create.*map|generate.*map|map.*journey|fill.*map|build.*journey|walk me through|build.*anti|build.*full/i;
  const [searchTerm, setSearchTerm] = useState('');
  const [conversationList, setConversationList] = useState<ConversationListItem[]>([]);
  const [isSessionPickerOpen, setIsSessionPickerOpen] = useState(false);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [isRenamingSession, setIsRenamingSession] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  // transparency layer: tracks which panel (trace | reasoning | null) is open per message id
  const [expandedPanels, setExpandedPanels] = useState<Record<string, 'trace' | 'reasoning' | null>>({});
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [journeySettings, setJourneySettings] = useState<JourneySettings>({});
  const [settingsDraft, setSettingsDraft] = useState<JourneySettings>({});
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [showActorWizard, setShowActorWizard] = useState(false);
  const [actorWizardEditTarget, setActorWizardEditTarget] = useState<Lens | null>(null);
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [isSavingStage, setIsSavingStage] = useState(false);
  const [inboundContext, setInboundContext] = useState<ParentJourneyContext | null>(null);
  // ── TL-3: Parent map breadcrumb ──
  const [parentMapTitle, setParentMapTitle] = useState<string | null>(null);
  // ── TL-5: Leakage panel toggle ──
  const [isLeakagePanelOpen, setIsLeakagePanelOpen] = useState(false);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [publishStubMessage, setPublishStubMessage] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [serverBlockers, setServerBlockers] = useState<GateFailure[] | null>(null);
  // ── MAPKIND-1 (US-MAPKIND-1-05): Action or Knowledge, and whether it is fixed (published) ──
  const [mapKindInfo, setMapKindInfo] = useState<{kind: MapKind; locked: boolean}>({kind: 'action', locked: false});
  const [kindError, setKindError] = useState<string | null>(null);
  // ── GAP-FIX W6: what's live, and has it changed since? ──
  const [versionInfo, setVersionInfo] = useState<MapVersionsResponse | null>(null);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);
  const versionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // ── Scorecard / Health Widget (US-MET-12/14) ──
  const [scorecard, setScorecard] = useState<ScorecardResult | null>(null);
  const [scorecardBaseline, setScorecardBaseline] = useState<ScorecardResult | null>(null);
  const [widgetVisible, setWidgetVisible] = useState(true);
  const scorecardDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isChatOpen) {
      scrollToBottom();
    }
  }, [messages, isChatOpen]);

  const applyJourneyMapBundle = useCallback((bundle: HydratedJourneyMapBundle | null) => {
    setSelectedCellId(null);
    setSelectedCellSnapshot(null);

    if (!bundle) {
      setJourneyMapRecord(null);
      setConversationRecord(null);
      setMessages([]);
      setIsChatMode(false);
      setStages([]);
      setLenses([]);
      setCells([]);
      setMatrixSyncSource('local');
      setJourneySettings({});
      setSettingsDraft({});
      setSmartAiSettings({...SMART_AI_DEFAULTS});
      return;
    }

    setJourneyMapRecord(bundle.journeyMap);
    setConversationRecord(bundle.conversation);
    setMessages(bundle.messages);
    setIsChatMode(bundle.conversation?.mode === 'chat');

    // Populate journey settings from the loaded map record
    const loadedSettings: JourneySettings = {
      primary_actor:           bundle.journeyMap.primary_actor ?? null,
      journey_scope:           bundle.journeyMap.journey_scope ?? null,
      start_point:             bundle.journeyMap.start_point ?? null,
      end_point:               bundle.journeyMap.end_point ?? null,
      duration:                bundle.journeyMap.duration ?? null,
      success_metrics:         bundle.journeyMap.success_metrics ?? null,
      key_stakeholders:        bundle.journeyMap.key_stakeholders ?? null,
      dependencies:            bundle.journeyMap.dependencies ?? null,
      pain_points_summary:     bundle.journeyMap.pain_points_summary ?? null,
      opportunities:           bundle.journeyMap.opportunities ?? null,
      version:                 bundle.journeyMap.version ?? null,
      measurement_frequency:   bundle.journeyMap.measurement_frequency ?? null,
      measurement_period_label: bundle.journeyMap.measurement_period_label ?? null,
      average_deal_value:      bundle.journeyMap.average_deal_value ?? null,
      miss_rate:               bundle.journeyMap.miss_rate ?? null,
      conversion_rate:         bundle.journeyMap.conversion_rate ?? null,
      map_level:               (bundle.journeyMap.map_level as JourneySettings['map_level']) ?? null,
    };
    setJourneySettings(loadedSettings);
    setSettingsDraft(loadedSettings);

    // Load smart AI settings — merge persisted values over defaults so null fields fall back cleanly
    setSmartAiSettings({...SMART_AI_DEFAULTS, ...(bundle.journeyMap.smart_ai_settings ?? {})});

    // ── MATRIX LOAD TRACE ──
    console.group(`[BUNDLE] map ${bundle.journeyMap.id} source=${bundle.source}`);
    console.log('hasHydratedMatrix:', bundle.hasHydratedMatrix);
    console.log('stages:', bundle.stages.length, bundle.stages.map(s => `${s.id}:${s.label}`));
    console.log('lenses:', bundle.lenses.length, bundle.lenses.map(l => `${l.id}:${l.label}`));
    console.log('cells:', bundle.cells.length);
    console.groupEnd();
    // ── END TRACE ──

    if (bundle.hasHydratedMatrix) {
      setStages(bundle.stages);
      setLenses(bundle.lenses);
      setCells(bundle.cells);
      setMatrixSyncSource(bundle.source);
      return;
    }

    console.warn('[BUNDLE] hasHydratedMatrix=false → falling back to INITIAL_LENSES');
    setStages(INITIAL_STAGES);
    setLenses(INITIAL_LENSES);
    setCells(SCAFFOLD_CELLS);
    setMatrixSyncSource('map-only');
  }, []);

  const refreshCurrentJourneyMap = useCallback(
    async (currentJourneyMap?: XanoJourneyMap | null) => {
      const nextJourneyMap = currentJourneyMap ?? journeyMapRecord;
      if (!nextJourneyMap) {
        throw new Error(DEFAULT_MATRIX_EDIT_ERROR);
      }

      const hydratedBundle = await loadJourneyMapBundle(nextJourneyMap.id, nextJourneyMap);
      applyJourneyMapBundle(hydratedBundle);
      setInitialLoadState('ready');
    },
    [applyJourneyMapBundle, journeyMapRecord],
  );

  // AUTH-1/STAGE-1 — hydrate each lens's explicit does_planned_work override.
  // A separate fetch (not part of the main bundle) so it never risks the
  // existing load path; the table has no map filter, so this runs once per
  // map load and matches rows back to the loaded lenses by xanoId.
  useEffect(() => {
    if (!journeyMapRecord?.id) return;
    let cancelled = false;
    listJourneyLensPlannedWork()
      .then((overrides) => {
        if (cancelled) return;
        const overrideByLensId = new Map(overrides.map((o) => [o.journey_lens, o.does_planned_work]));
        setLenses((current) => {
          let changed = false;
          const next = current.map((lens) => {
            if (lens.xanoId == null) return lens;
            const override = overrideByLensId.has(lens.xanoId) ? overrideByLensId.get(lens.xanoId)! : null;
            if ((lens.plannedWorkOverride ?? null) === override) return lens;
            changed = true;
            return {...lens, plannedWorkOverride: override};
          });
          return changed ? next : current;
        });
      })
      .catch(() => {
        // Non-fatal: readiness falls back to the actor_type default when overrides can't load.
      });
    return () => {
      cancelled = true;
    };
  }, [journeyMapRecord?.id]);

  // MAPKIND-1 (US-MAPKIND-1-05) — read the map's kind. A map with no kind row is an
  // action map, and a failed read must never block the map, so both fall back to action.
  useEffect(() => {
    setKindError(null);
    if (!journeyMapRecord?.id) {
      setMapKindInfo({kind: 'action', locked: false});
      return;
    }
    let cancelled = false;
    getMapKind(journeyMapRecord.id)
      .then((r) => {
        if (!cancelled) setMapKindInfo({kind: normalizeKind(r.kind), locked: r.locked === true});
      })
      .catch(() => {
        if (!cancelled) setMapKindInfo({kind: 'action', locked: false});
      });
    return () => {
      cancelled = true;
    };
  }, [journeyMapRecord?.id]);

  const handleChooseKind = useCallback(
    (next: MapKind) => {
      if (!journeyMapRecord?.id || mapKindInfo.locked || next === mapKindInfo.kind) return;
      const previous = mapKindInfo;
      setKindError(null);
      setMapKindInfo({...previous, kind: next}); // show the choice at once; undone below if the server refuses
      void saveMapKind(journeyMapRecord.id, next).catch((error) => {
        setMapKindInfo(previous);
        setKindError(getErrorMessage(error, 'Unable to change the kind of this map.'));
      });
    },
    [journeyMapRecord?.id, mapKindInfo],
  );

  // AUTH-1 — hydrate each stage's real owner_lens_id. journey_stage has no such
  // column (STAGE-1's side-table workaround — see journey_stage_owner), so the
  // bundle's plain stage list never carries it; this is a separate fetch for
  // the same reason as the planned-work one above.
  useEffect(() => {
    if (!journeyMapRecord?.id) return;
    let cancelled = false;
    listJourneyStageOwners()
      .then((owners) => {
        if (cancelled) return;
        const ownerByStageId = new Map(owners.map((o) => [o.journey_stage, o.owner_lens_id]));
        setStages((current) => {
          let changed = false;
          const next = current.map((stage) => {
            if (stage.xanoId == null) return stage;
            const ownerLensId = ownerByStageId.has(stage.xanoId) ? ownerByStageId.get(stage.xanoId)! : null;
            if ((stage.ownerLensId ?? null) === ownerLensId) return stage;
            changed = true;
            return {...stage, ownerLensId};
          });
          return changed ? next : current;
        });
      })
      .catch(() => {
        // Non-fatal: readiness falls back to NO_OWNER when this can't load.
      });
    return () => {
      cancelled = true;
    };
  }, [journeyMapRecord?.id]);

  // ── GAP-FIX W6 ────────────────────────────────────────────────────────────
  // The badge's whole job is to be TRUE, so a failure here shows nothing
  // rather than a stale answer: a version badge that quietly keeps saying
  // "in sync" after the check stopped working would be worse than no badge.
  const refreshVersionInfo = useCallback(async (mapId: number) => {
    setIsLoadingVersions(true);
    try {
      setVersionInfo(await listMapVersions(mapId));
    } catch {
      setVersionInfo(null);
    } finally {
      setIsLoadingVersions(false);
    }
  }, []);

  // Each call rebuilds the map's snapshot and re-hashes it server-side, so
  // it is debounced well past the scorecard's 2s — "have I published this?"
  // is a question about the last few minutes, not the last keystroke.
  const debouncedRefreshVersionInfo = useCallback((mapId: number) => {
    if (versionDebounceRef.current) clearTimeout(versionDebounceRef.current);
    versionDebounceRef.current = setTimeout(() => { void refreshVersionInfo(mapId); }, 5000);
  }, [refreshVersionInfo]);

  // PUB-1 (US-PUB-1-02/06) — Publish version. The button is already disabled
  // while the browser's own readiness says no, but the server checks again
  // and is the one that decides: if it refuses, its reasons replace the
  // local ones in the checklist, because the server saw the saved data and
  // the browser only sees what's on screen.
  const handlePublishVersion = useCallback(async () => {
    if (!journeyMapRecord?.id) return;
    setIsPublishing(true);
    setXanoError(null);
    setServerBlockers(null);
    try {
      const result = await publishMapVersion(journeyMapRecord.id);
      const versionNo = result.map_version?.version_no;
      setPublishStubMessage(
        versionNo != null
          ? `Published version ${versionNo}. This version is frozen — live work pins to it.`
          : 'Published. (The publish gate is off for this account, so no version was frozen.)',
      );
      setJourneyMapRecord((current) => (current ? {...current, status: 'active'} : current));
      setMapKindInfo((current) => ({...current, locked: true})); // MAPKIND-1: the kind is fixed from the first publish
      void refreshVersionInfo(journeyMapRecord.id); // GAP-FIX W6: the badge has to move the moment the version does
    } catch (error) {
      // A gate refusal is a 400 with E-PUB-001; re-read the server's own
      // reasons so the checklist shows exactly what IT objected to.
      try {
        const readiness = await getMapReadiness(journeyMapRecord.id);
        if (!readiness.ready) {
          setServerBlockers(readiness.blockers);
          setIsChecklistOpen(true);
        }
      } catch {
        // Readiness is only here to explain a failure; never let it mask one.
      }
      setXanoError(getErrorMessage(error, 'Unable to publish this version.'));
    } finally {
      setIsPublishing(false);
    }
  }, [journeyMapRecord?.id, refreshVersionInfo]);

  const handleTogglePlannedWork = useCallback(
    (lensId: string) => {
      const lens = lenses.find((l) => l.id === lensId);
      if (!lens?.xanoId) return;
      const current = doesPlannedWork(lens.actorType ?? null, lens.plannedWorkOverride ?? null);
      const next = !current;
      setLenses((prev) => prev.map((l) => (l.id === lensId ? {...l, plannedWorkOverride: next} : l)));
      void setLensPlannedWork(lens.xanoId, next).catch((error) => {
        setLenses((prev) => prev.map((l) => (l.id === lensId ? {...l, plannedWorkOverride: lens.plannedWorkOverride ?? null} : l)));
        setXanoError(getErrorMessage(error, 'Unable to update the planned-work switch.'));
      });
    },
    [lenses],
  );

  // ── Scorecard refresh (US-MET-14) ──────────────────────────────────────────
  const refreshScorecard = useCallback(async (mapId: number, isInitial = false) => {
    if (!METRICS_ACTOR_ENABLED) return;
    try {
      const result = await fetchScorecard(mapId);
      setScorecard(result);
      if (isInitial) setScorecardBaseline(result);
    } catch { /* scorecard is non-critical — swallow errors */ }
  }, []);

  const debouncedRefreshScorecard = useCallback((mapId: number) => {
    if (scorecardDebounceRef.current) clearTimeout(scorecardDebounceRef.current);
    scorecardDebounceRef.current = setTimeout(() => { void refreshScorecard(mapId); }, 2000);
  }, [refreshScorecard]);


  const syncLatestJourneyMap = useCallback(async () => {
    setIsXanoSyncing(true);
    setXanoError(null);

    try {
      const maps = await listJourneyMaps();
      const latestMap = [...maps].sort((left, right) => {
        const leftCreatedAt = Number(left.created_at ?? 0);
        const rightCreatedAt = Number(right.created_at ?? 0);
        if (rightCreatedAt !== leftCreatedAt) {
          return rightCreatedAt - leftCreatedAt;
        }
        return right.id - left.id;
      })[0] ?? null;

      if (!latestMap) {
        applyJourneyMapBundle(null);
        setInitialLoadState('empty');
        return;
      }

      const hydratedBundle = await loadJourneyMapBundle(latestMap.id, latestMap);
      applyJourneyMapBundle(hydratedBundle);
      setInitialLoadState('ready');
    } catch (error) {
      applyJourneyMapBundle(null);
      setXanoError(error instanceof Error ? error.message : 'Unable to reach Xano.');
      setInitialLoadState((currentState) => (currentState === 'ready' ? 'ready' : 'error'));
    } finally {
      setIsXanoSyncing(false);
    }
  }, [applyJourneyMapBundle]);

  // When a specific journeyMapId is provided (from URL), load that map directly.
  // Otherwise fall back to loading the most recently updated map.
  useEffect(() => {
    if (typeof journeyMapId === 'number') {
      setIsXanoSyncing(true);
      setXanoError(null);
      loadJourneyMapBundle(journeyMapId)
        .then((bundle) => {
          applyJourneyMapBundle(bundle);
          setInitialLoadState('ready');
          void refreshScorecard(journeyMapId, true);
          void refreshVersionInfo(journeyMapId);
        })
        .catch((err) => {
          applyJourneyMapBundle(null);
          setXanoError(err instanceof Error ? err.message : 'Unable to load journey map.');
          setInitialLoadState('error');
        })
        .finally(() => setIsXanoSyncing(false));
    } else {
      void syncLatestJourneyMap();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journeyMapId]);

  // Load sibling maps from the architecture bundle (lazy — only when architectureId is set).
  useEffect(() => {
    if (!architectureId || siblingMapsLoaded) return;
    loadJourneyArchitectureBundle(architectureId)
      .then((bundle) => {
        setSiblingMaps(bundle.journey_maps.filter((m) => m.id !== journeyMapRecord?.id));
        setSiblingMapsLoaded(true);
      })
      .catch(() => setSiblingMapsLoaded(true));
  }, [architectureId, siblingMapsLoaded, journeyMapRecord?.id]);

  // Load inbound parent context — runs once when the map and architecture are both known.
  useEffect(() => {
    if (!architectureId || !journeyMapRecord) { setInboundContext(null); return; }
    const mapId = journeyMapRecord.id;
    listInboundLinksForMap(mapId)
      .then(async (links) => {
        if (links.length === 0) { setInboundContext(null); return; }
        // Take most-recently-created inbound link.
        const link = [...links].sort((a, b) => Number(b.created_at ?? 0) - Number(a.created_at ?? 0))[0]!;
        // Fetch source cell and parent map bundle (gives title + stages + lenses) in parallel.
        const [sourceCell, parentMapBundle] = await Promise.all([
          getJourneyCell(link.source_cell),
          loadJourneyMapBundle(link.source_map),
        ]);
        const stageLabel = parentMapBundle.stages.find((s) => s.xanoId === sourceCell.stage)?.label ?? `Stage ${sourceCell.stage}`;
        const lensLabel = parentMapBundle.lenses.find((l) => l.xanoId === sourceCell.lens)?.label ?? `Lens ${sourceCell.lens}`;
        setInboundContext({
          link_type: link.link_type,
          parent_map_id: link.source_map,
          parent_map_title: parentMapBundle.journeyMap.title ?? `Map ${link.source_map}`,
          source_cell_id: link.source_cell,
          source_stage_label: stageLabel,
          source_lens_label: lensLabel,
          trigger_content: sourceCell.content ?? null,
        });
      })
      .catch(() => setInboundContext(null));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [architectureId, journeyMapRecord?.id]);

  // TL-3: Fetch parent map title when parent_map_id is set.
  useEffect(() => {
    const parentId = journeyMapRecord?.parent_map_id;
    if (!parentId) { setParentMapTitle(null); return; }
    loadJourneyMapBundle(parentId)
      .then((b) => setParentMapTitle(b.journeyMap.title ?? `Map ${parentId}`))
      .catch(() => setParentMapTitle(`Map ${parentId}`));
  }, [journeyMapRecord?.parent_map_id]);

  // Reset link form when the user selects a different cell.
  useEffect(() => {
    setCellLinkType('exception');
    setCellLinkTargetId('');
    setCellLinkNewTitle('');
    setCellLinkError(null);
    setCellLinkSuccess(false);
  }, [selectedCellId]);

  // Load journey links for the current map to power breakpoint indicators in the matrix.
  const reloadMapLinks = useCallback(async (): Promise<void> => {
    const mapId = journeyMapRecord?.id;
    linksMapIdRef.current = mapId ?? null;
    if (!mapId) { setCellLinkMap(new Map()); setLiveCellLinks([]); setMapLinks(null); return; }
    const [flat, full] = await Promise.allSettled([listJourneyLinksForMap(mapId), getMapLinks(mapId)]);
    if (linksMapIdRef.current !== mapId) return; // the person moved to another map meanwhile
    if (flat.status === 'fulfilled') {
      const links = flat.value;
      setCellLinkMap(
        new Map(links.map((l) => [l.source_cell, {linkType: l.link_type as JourneyLinkType, targetMapId: l.target_map}])),
      );
      setLiveCellLinks(links.map((l) => ({sourceCellId: l.source_cell, linkType: l.link_type, targetMapId: l.target_map})));
    } else {
      setCellLinkMap(new Map());
      setLiveCellLinks([]);
    }
    setMapLinks(full.status === 'fulfilled' ? full.value : null);
  }, [journeyMapRecord?.id]);

  useEffect(() => {
    setLinkEditId(null);
    setLinkEditError(null);
    setCalledFromOpen(false);
    void reloadMapLinks();
  }, [reloadMapLinks]);

  const cellLinkBadges = useMemo(() => buildCellLinkMap(mapLinks), [mapLinks]);
  const calledFrom = useMemo(() => buildCalledFrom(mapLinks?.linked_from ?? [], mapLinks?.linked_from_total ?? 0), [mapLinks]);
  // The app has no read-only viewer mode today (maps load for their owner only), so every shown map is editable;
  // the rule for a viewer is still in panelLinkRules and tested, ready for when a viewer role exists.
  const canEditMapLinks = true;
  // The strip needs only linked_from; the parent's cell (inboundContext) just adds detail when it could be read.
  const stripView = useMemo(() => buildStripView(calledFrom, inboundContext), [calledFrom, inboundContext]);

  const startLinkEdit = (l: CellLink) => {
    setLinkEditId(l.link_id);
    setLinkEditLabel(l.label ?? '');
    setLinkEditType(l.link_type as JourneyLinkType);
    setLinkEditError(null);
  };

  // A refused save keeps what the person typed and shows the server's own sentence next to it (nothing is reset).
  const saveLinkEdit = async () => {
    if (linkEditId == null) return;
    setLinkEditBusy(true);
    setLinkEditError(null);
    try {
      await updateJourneyLink(linkEditId, {link_type: linkEditType, label: linkEditLabel.trim()});
      setLinkEditId(null);
      await reloadMapLinks();
    } catch (err) {
      setLinkEditError(friendlyError(err, 'Could not save this link.'));
    } finally {
      setLinkEditBusy(false);
    }
  };

  const confirmRemoveLink = async () => {
    const l = pendingRemoveLink;
    if (!l) return;
    setLinkEditBusy(true);
    try {
      await deleteJourneyLink(l.link_id);
      setPendingRemoveLink(null);
      setLinkEditId(null);
      await reloadMapLinks();
    } catch (err) {
      setPendingRemoveLink(null);
      // The editor may not be open (a broken link has no editor), so the refusal goes to the page banner too.
      const text = removeLinkFailureText(friendlyError(err, ''));
      setLinkEditError(text);
      setXanoError(text);
      void reloadMapLinks(); // the link stays shown if the server kept it
    } finally {
      setLinkEditBusy(false);
    }
  };

  const handleCreateCellLink = async () => {
    if (!selectedCell?.xanoId || !journeyMapRecord || !architectureId || !cellLinkTargetId) return;
    setCellLinkCreating(true);
    setCellLinkError(null);
    try {
      let targetMapId: number;
      if (cellLinkTargetId === 'new') {
        const bundle = await createDraftJourneyMap({
          title: cellLinkNewTitle.trim() || 'Untitled Journey Map',
          status: 'draft',
          journey_architecture_id: architectureId,
        });
        targetMapId = bundle.journeyMap.id;
        setSiblingMaps((prev) => [...prev, bundle.journeyMap]);
      } else {
        targetMapId = cellLinkTargetId;
      }
      const link = await createJourneyLink(architectureId, {
        source_map_id: journeyMapRecord.id,
        source_cell_id: selectedCell.xanoId,
        target_map_id: targetMapId,
        link_type: cellLinkType,
      });
      // Show breakpoint indicator immediately on the cell
      setCellLinkMap((prev) => {
        const next = new Map(prev);
        next.set(selectedCell.xanoId!, { linkType: link.link_type, targetMapId: link.target_map });
        return next;
      });
      setLiveCellLinks((prev) => [...prev, {sourceCellId: selectedCell.xanoId!, linkType: link.link_type, targetMapId: link.target_map}]);
      setCellLinkSuccess(true);
      void reloadMapLinks();
      if (cellLinkTargetId === 'new') {
        navigate(`/maps/${targetMapId}?arch=${architectureId}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setCellLinkError(
        msg.includes('already exists')
          ? 'This cell already links to that map.'
          : msg.includes('E-LINK-006')
            ? friendlyError(err, 'This Items cell builds its sub-journey links from its methods. Add the map as a method instead.')
            : 'Failed to create link. Please try again.',
      );
    } finally {
      setCellLinkCreating(false);
    }
  };

  const handleCreateXanoDraft = useCallback(async () => {
    setIsXanoSyncing(true);
    setXanoError(null);

    try {
      const createdBundle = await createDraftJourneyMap({
        title: `Prototype 2 Smoke Test ${new Date().toLocaleString()}`,
        status: 'draft',
        settings: {source: 'webapp/protype-2 frontend integration'},
      });

      applyJourneyMapBundle(createdBundle);
      setInitialLoadState('ready');
    } catch (error) {
      setXanoError(error instanceof Error ? error.message : 'Unable to create journey map.');
      setInitialLoadState((currentState) => (currentState === 'ready' ? 'ready' : 'error'));
    } finally {
      setIsXanoSyncing(false);
    }
  }, [applyJourneyMapBundle]);

  const refreshConversationList = useCallback(async () => {
    if (!journeyMapRecord) return;
    setIsLoadingSessions(true);
    try {
      const items = await listConversations(journeyMapRecord.id);
      setConversationList(items);
    } catch {
      // Silently fail — list is non-critical
    } finally {
      setIsLoadingSessions(false);
    }
  }, [journeyMapRecord]);

  const handleToggleSessionPicker = useCallback(() => {
    setIsSessionPickerOpen((open) => {
      if (!open) {
        void refreshConversationList();
      }
      return !open;
    });
    setIsRenamingSession(null);
    setConfirmDeleteId(null);
  }, [refreshConversationList]);

  const handleSwitchSession = useCallback(async (conversationId: number) => {
    if (!journeyMapRecord) return;
    setIsLoadingSessions(true);
    setXanoError(null);
    try {
      const result = await getConversation(journeyMapRecord.id, conversationId);
      setConversationRecord(result.conversation);
      setMessages(result.messages);
      setIsChatMode(result.conversation.mode === 'chat');
      setIsSessionPickerOpen(false);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to load conversation.'));
    } finally {
      setIsLoadingSessions(false);
    }
  }, [journeyMapRecord]);

  const handleCreateSession = useCallback(async () => {
    if (!journeyMapRecord) return;
    setIsLoadingSessions(true);
    setXanoError(null);
    try {
      const mode = isChatMode ? 'chat' as const : 'interview' as const;
      const newConversation = await createConversation({journeyMapId: journeyMapRecord.id, mode});
      setConversationRecord(newConversation);
      setMessages([]);
      setIsSessionPickerOpen(false);
      setLastUpdateSummaries([]);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to create conversation.'));
    } finally {
      setIsLoadingSessions(false);
    }
  }, [journeyMapRecord, isChatMode]);

  const handleRenameSession = useCallback(async (conversationId: number, title: string) => {
    if (!journeyMapRecord || !title.trim()) return;
    try {
      const updated = await updateConversation({journeyMapId: journeyMapRecord.id, conversationId, title: title.trim()});
      if (conversationRecord?.id === conversationId) {
        setConversationRecord(updated);
      }
      setConversationList((list) => list.map((item) => item.id === conversationId ? {...item, title: updated.title} : item));
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to rename conversation.'));
    } finally {
      setIsRenamingSession(null);
    }
  }, [journeyMapRecord, conversationRecord?.id]);

  const handleDeleteSession = useCallback(async (conversationId: number) => {
    if (!journeyMapRecord) return;
    setXanoError(null);
    try {
      await deleteConversation(journeyMapRecord.id, conversationId);
      const nextList = conversationList.filter((item) => item.id !== conversationId);
      setConversationList(nextList);
      if (conversationRecord?.id === conversationId) {
        const next = nextList[0]; // list is already sorted by last_message_at desc
        if (next) {
          const result = await getConversation(journeyMapRecord.id, next.id);
          setConversationRecord(result.conversation);
          setMessages(result.messages);
          setIsChatMode(result.conversation.mode === 'chat');
          setLastUpdateSummaries([]);
        } else {
          setConversationRecord(null);
          setMessages([]);
          setLastUpdateSummaries([]);
        }
      }
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to delete conversation.'));
    } finally {
      setConfirmDeleteId(null);
    }
  }, [journeyMapRecord, conversationRecord?.id, conversationList]);

  const handleDeleteMessage = useCallback(async (msgId: string) => {
    if (!journeyMapRecord || !conversationRecord) return;
    const numericId = parseInt(msgId, 10);
    if (isNaN(numericId)) return;
    try {
      await deleteMessage(journeyMapRecord.id, conversationRecord.id, numericId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to delete message.'));
    }
  }, [journeyMapRecord, conversationRecord]);

  const showWorkspace = initialLoadState === 'ready';
  const isScaffoldFallback = Boolean(journeyMapRecord) && matrixSyncSource === 'map-only';
  const selectedCell = cells.find((cell) => cell.id === selectedCellId) ?? null;
  const selectedStageLabel = selectedCell ? stages.find((stage) => stage.id === selectedCell.stageId)?.label ?? null : null;
  const selectedLensLabel = selectedCell ? lenses.find((lens) => lens.id === selectedCell.lensId)?.label ?? null : null;
  const selectedCellReference = buildCellReferenceLabel(selectedStageLabel, selectedLensLabel);
  const selectedCellShorthand = buildCellShorthand(selectedCell, stages, lenses);
  const selectedCellContext = buildSelectedCellContext({cell: selectedCell, stages, lenses, journeyMapId: journeyMapRecord?.id});
  const selectedCellLens = selectedCell ? lenses.find((l) => l.id === selectedCell.lensId) ?? null : null;

  // AUTH-1 (US-AUTH-1-01) — true when ANY field on the cell has been touched
  // (task, duration, notes, or any template field). Untouched work cells are
  // never required; only a cell with something in it must be fully filled.
  const cellHasAnyContent = (cell: MatrixCell): boolean => {
    if (cell.content && cell.content.trim() !== '') return true;
    if (cell.actorFields && typeof cell.actorFields === 'object') {
      return Object.values(cell.actorFields as Record<string, unknown>).some(
        (v) => v != null && String(v).trim() !== '',
      );
    }
    // Deliberately NOT checking timeDurationValue here: a never-touched cell's
    // time_duration_value defaults to 0 at the DB level, same as a real "0
    // minutes" entry — there's no way to tell them apart from this field
    // alone, so treating 0 as "touched" would flag every untouched work cell
    // in the map as PARTIAL_WORK_CELL. Task/content presence is the reliable signal.
    return false;
  };

  // AUTH-1 (US-AUTH-1-01/04) — map readiness, recomputed whenever the map's
  // title, stages, lenses, or cells change. Feeds the ready marks, progress
  // line, checklist, and (eventually, PUB-1) the publish gate.
  // COMM-1 story 03 - the same rule findings the publish gate gives (twin of communication/gate_findings),
  // shown in the checklist at once. The server checks again on Publish version; it is the real gate.
  const communicationGate = useMemo(() => {
    const commLenses = lenses.filter((l) => l.templateKey === COMMUNICATION_TEMPLATE_KEY);
    const cellByStage = new Map<string, string>();
    const ruleByKey = new Map<string, FrozenRule>();
    if (commLenses.length === 0) return {blockers: [], warnings: [], cellByStage, ruleByKey};
    const commLensIds = new Set(commLenses.map((l) => l.id));
    const stageKeyById = new Map(stages.map((s) => [s.id, s.key ?? s.id]));
    const rules: FrozenRule[] = [];
    for (const cell of cells) {
      if (!commLensIds.has(cell.lensId)) continue;
      const stageKey = stageKeyById.get(cell.stageId);
      if (!stageKey) continue;
      if (!cellByStage.has(stageKey)) cellByStage.set(stageKey, cell.id);
      // A hand-edited or malformed cell (rules not a list, or a non-object entry) must not crash the page.
      const raw = (cell.actorFields as {rules?: unknown} | null)?.rules;
      const saved = (Array.isArray(raw) ? raw : []).filter((r): r is CommRule => !!r && typeof r === 'object');
      for (const r of saved) {
        const frozen = {...r, stage_key: stageKey} as FrozenRule;
        rules.push(frozen);
        if (frozen.rule_key) ruleByKey.set(frozen.rule_key, frozen);
      }
    }
    const stageKeys = stages.map((s) => s.key ?? s.id);
    const block = buildCommunicationBlock(stageKeys, rules) ?? [];
    const found = communicationFindings({
      stages: stageKeys.map((key) => ({key})),
      rules: block,
      communicationRowCount: commLenses.length,
      kind: String(mapKindInfo.kind ?? 'action'),
    });
    return {...found, cellByStage, ruleByKey};
  }, [lenses, stages, cells, mapKindInfo.kind]);

  const mapReadiness = useMemo(() => {
    // MAPKIND-1 (US-MAPKIND-1-05) — a knowledge map is read and signed off, never planned, so its
    // checklist is the light one (name, stages, written text). Twin of the server gate's knowledge branch.
    if (mapKindInfo.kind === 'knowledge') {
      return computeKnowledgeReadiness({workTypeName: journeyMapRecord?.title ?? null}, knowledgeStagesFromMap(stages, cells));
    }
    const readinessLenses: ReadinessLensInput[] = lenses.map((lens) => ({
      key: lens.key ?? lens.id,
      actorType: lens.actorType ?? null,
      doesPlannedWorkOverride: lens.plannedWorkOverride ?? null,
    }));

    const readinessStages: ReadinessStageInput[] = stages.map((stage) => {
      const ownerLens = stage.ownerLensId != null ? lenses.find((l) => l.xanoId === stage.ownerLensId) : undefined;
      return {
        key: stage.key ?? stage.id,
        label: stage.label,
        ownerLensKey: ownerLens ? ownerLens.key ?? ownerLens.id : null,
      };
    });

    const cellsByStage: Record<string, ReadinessCellInput[]> = {};
    stages.forEach((stage) => {
      const stageKey = stage.key ?? stage.id;
      cellsByStage[stageKey] = lenses.map((lens) => {
        const cell = cells.find((c) => c.stageId === stage.id && c.lensId === lens.id);
        const actorFieldsRecord = (cell?.actorFields ?? null) as Record<string, unknown> | null;
        const task =
          actorFieldsRecord && typeof actorFieldsRecord.task_objective === 'string'
            ? (actorFieldsRecord.task_objective as string)
            : null;
        return {
          lensKey: lens.key ?? lens.id,
          task,
          durationValue: cell?.timeDurationValue ?? null,
          durationUnit: cell?.timeDurationUnit ?? null,
          hasAnyContent: cell ? cellHasAnyContent(cell) : false,
        };
      });
    });

    return computeMapReadiness({workTypeName: journeyMapRecord?.title ?? null}, readinessStages, readinessLenses, cellsByStage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journeyMapRecord?.title, stages, lenses, cells, mapKindInfo.kind]);

  // COMM-1 story 03 (Opus review) - the rule check is part of "ready": Publish version and the
  // readiness pill must agree with the checklist, not only with the stage checks.
  const publishReady = mapReadiness.ready && communicationGate.blockers.length === 0;

  // stage.key/id → ready, for the matrix's per-stage ready marks.
  const stageReadinessMap = useMemo(
    () => Object.fromEntries(mapReadiness.perStage.map((s) => [s.stageKey, s.ready])),
    [mapReadiness],
  );

  // EXC-1 (US-EXC-1-01) — stage id → titles of the maps its exception links hand work to.
  const stageExceptionTargetsMap = useMemo(() => {
    const stageOfCell = new Map<number, string>();
    for (const c of cells) if (c.xanoId != null) stageOfCell.set(c.xanoId, c.stageId);
    const titles = new Map<number, string>(siblingMaps.map((m) => [m.id, m.title ?? `map #${m.id}`]));
    return stageExceptionTargets(liveCellLinks, stageOfCell, titles);
  }, [cells, siblingMaps, liveCellLinks]);

  // EXC-1 — the server's exception-link warnings (published? Items row?
  // same architecture?) need database facts the browser doesn't have, so
  // they are read from the readiness endpoint whenever the checklist opens.
  useEffect(() => {
    if (!isChecklistOpen || !journeyMapRecord?.id) return;
    let cancelled = false;
    getMapReadiness(journeyMapRecord.id)
      .then((r) => {
        if (!cancelled) setExceptionWarnings((r.warnings ?? []).filter((w) => w.code.startsWith('exception_map_')));
      })
      .catch(() => { if (!cancelled) setExceptionWarnings([]); });
    return () => { cancelled = true; };
  }, [isChecklistOpen, journeyMapRecord?.id, liveCellLinks]);

  /**
   * SE-B3: Memoized stage health for the detail panel.
   * Prefers explicit stage_health; falls back to calcStageHealth from sibling fields.
   */
  const metricsStageHealth = useMemo<number | null>(() => {
    if (!selectedCell?.actorFields || !isMetricsActorFields(selectedCell.actorFields)) return null;
    const f = selectedCell.actorFields;
    const explicit = parseMetricValue(f.stage_health);
    return explicit ?? calcStageHealth(f);
  }, [selectedCell?.actorFields]);

  // Ref so the build loop can call the latest version without stale-closure issues
  // Auto-greeting: fires when chat opens on a fresh conversation with no messages
  const handleGreeting = useCallback(async () => {
    if (!journeyMapRecord || !conversationRecord) return;
    if (greetedConvIdRef.current === conversationRecord.id) return;
    greetedConvIdRef.current = conversationRecord.id;

    setIsSendingMessage(true);
    setXanoError(null);
    try {
      const aiThread = await sendAiMessage({
        journeyMapId: journeyMapRecord.id,
        conversationId: conversationRecord.id,
        content: '[GREET]',
        mode: isChatMode ? 'chat' : 'interview',
        journeySettings,
      });
      setMessages(aiThread.messages);
      if (aiThread.suggestedPrompts?.length) setSuggestedPrompts(aiThread.suggestedPrompts);
    } catch {
      // silently ignore — user can still type
    } finally {
      setIsSendingMessage(false);
    }
  }, [journeyMapRecord, conversationRecord, isChatMode, journeySettings]);

  // Trigger the greeting when chat opens with a fresh empty session
  useEffect(() => {
    if (!isChatOpen) return;
    if (messages.length > 0) return;
    if (isSendingMessage) return;
    if (!journeyMapRecord || !conversationRecord) return;
    const timer = setTimeout(() => void handleGreeting(), 350);
    return () => clearTimeout(timer);
  }, [isChatOpen, messages.length, isSendingMessage, journeyMapRecord, conversationRecord, handleGreeting]);

  // Reset greeted flag when conversation changes so the new session gets its own greeting
  useEffect(() => {
    if (conversationRecord?.id && greetedConvIdRef.current !== conversationRecord.id) {
      // Only reset if messages are empty (genuinely new session, not a loaded history)
      if (messages.length === 0) greetedConvIdRef.current = null;
    }
  }, [conversationRecord?.id, messages.length]);

  const handleSendMessageRef = useRef<(continuationConvId?: number) => Promise<void>>(async () => {});

  const handleSendMessage = useCallback(async (continuationConvId?: number) => {
    const isContinuation = continuationConvId !== undefined;
    // For phase continuation, use the current phase prompt; otherwise use user input
    const currentPhase = isContinuation ? BUILD_PHASES[buildPhaseIndexRef.current] : null;
    const messageText = currentPhase ? currentPhase.prompt : inputText.trim();

    if (!messageText) return;
    if (!journeyMapRecord) {
      if (!isContinuation) setXanoError('Create or load a journey map before sending a message.');
      return;
    }

    // US-BPC-07: detect build request before arming so we can skip Turn 0
    const isBuildRequest = !isContinuation && !isChatMode && BUILD_REQUEST_REGEX.test(messageText);

    if (!isContinuation) {
      // Create a fresh AbortController for this send chain
      abortControllerRef.current?.abort();
      abortControllerRef.current = new AbortController();

      setIsSendingMessage(true);
      setXanoError(null);
      setInputText('');

      // Detect a full-map build request and arm the phase queue loop
      if (isBuildRequest) {
        isBuildLoopingRef.current = true;
        buildLoopTurnsRef.current = 0;
        buildPhaseIndexRef.current = 0;
        buildStallCountRef.current = 0;
        phaseSummaryRef.current = [];
        setCompletedBuildSummary(null);
        setIsBuildLooping(true);
        setBuildLoopProgress(0);
        setBuildLoopTurnDisplay(0);
      }

      // Show user message immediately (always the raw user text)
      setMessages((prev) => [
        ...prev,
        { id: `optimistic-${Date.now()}`, role: 'expert' as const, content: messageText, timestamp: new Date() },
      ]);
    }

    // US-BPC-07: on a build request, send the scaffold phase prompt as the very first
    // agent message instead of the raw user text — eliminates the 60-90s Turn 0 dead zone.
    const agentContent = isBuildRequest
      ? BUILD_PHASES[0].prompt
      : messageText;

    const currentMode = isChatMode ? 'chat' as const : 'interview' as const;
    const selectedCellPayload = buildSelectedCellPayload(selectedCellContext);
    const resolvedConvId = isContinuation ? continuationConvId : conversationRecord?.id;

    try {
      const aiThread = await sendAiMessage({
        journeyMapId: journeyMapRecord.id,
        conversationId: resolvedConvId,
        content: agentContent,
        mode: currentMode,
        selectedCell: isContinuation ? undefined : selectedCellPayload,
        journeySettings: isContinuation ? undefined : journeySettings,
        parentContext: inboundContext,
        signal: abortControllerRef.current?.signal,
        builderMode: currentPhase?.builderMode ?? false,
        specialistActorKey: chatSubMode === 'specialist' ? activeSpecialistKey : null,
        consortiumActorKeys: chatSubMode === 'consortium' && activeConsortiumKeys.length > 0 ? activeConsortiumKeys : null,
      });

      // ── TRACE LOGGING — remove once actor-field write chain is verified ──
      console.group(`[AI TURN] ${isContinuation ? 'continuation' : 'user'} | map ${journeyMapRecord.id}`);
      console.log('progress:', aiThread.progress);
      console.log('cellUpdates count:', aiThread.cellUpdates.length);
      console.log('cellUpdates:', aiThread.cellUpdates.map(u => ({
        cell_id: u.cell_id,
        stage_id: u.stage_id,
        lens_id: u.lens_id,
        content: u.content,
        actor_fields: u.actor_fields,
        status: u.status,
      })));
      console.log('stepLimitWarning:', aiThread.stepLimitWarning);
      console.log('toolTrace:', aiThread.toolTrace?.map((t: ToolTraceEntry) => `${t.toolCategory}:${t.toolName} → ${t.outputSummary}`));
      console.groupEnd();
      // ── END TRACE LOGGING ──

      setConversationRecord(aiThread.conversation);
      setIsChatMode(aiThread.conversation?.mode === 'chat');
      if (!isContinuation) setSuggestedPrompts(aiThread.suggestedPrompts.length > 0 ? aiThread.suggestedPrompts : []);
      setBuildLoopProgress(aiThread.progress.percentage);

      // Build activity metadata for the last AI message (Layers 1-3 transparency)
      const activity: MessageActivity = {
        cellsUpdated: aiThread.cellUpdates.length,
        cellsSkipped: 0,
        structureChanged: aiThread.structuralChanges.stages_changed || aiThread.structuralChanges.lenses_changed,
        progress: aiThread.progress,
        updatedCells: aiThread.cellUpdates.map((u) => {
          const stg = stages.find((s) => s.xanoId === u.stage_id);
          const lns = lenses.find((l) => l.xanoId === u.lens_id);
          return { stageLabel: stg?.label ?? `Stage ${u.stage_id}`, lensLabel: lns?.label ?? `Lens ${u.lens_id}` };
        }),
        toolTrace: aiThread.toolTrace,
        thinking: aiThread.thinking,
        turnId: aiThread.turnId,
        stepLimitWarning: aiThread.stepLimitWarning,
      };

      const taggedMessages = aiThread.messages.map((msg, idx) =>
        msg.role === 'ai' && idx === aiThread.messages.length - 1 ? { ...msg, activity } : msg
      );
      setMessages(taggedMessages);

      // US-BIM-03: auto-expand trace panel for every turn during an active build loop
      if (isBuildLoopingRef.current) {
        const lastAiMsg = [...aiThread.messages].reverse().find((m) => m.role === 'ai');
        if (lastAiMsg?.id) {
          setExpandedPanels((prev) => ({ ...prev, [lastAiMsg.id]: 'trace' }));
        }
      }

      // Apply cell updates from the AI agent to the matrix
      if (aiThread.cellUpdates.length > 0) {
        setCells((currentCells) =>
          currentCells.map((cell) => {
            const update = aiThread.cellUpdates.find(
              (u) => u.cell_id === cell.xanoId || u.cell_id === cell.journeyCellId,
            );
            if (!update) return cell;
            return {
              ...cell,
              content: update.content ?? cell.content,
              // BUG-09: apply actor_fields from AI writes so matrix updates without a page refresh
              actorFields: update.actor_fields !== undefined ? update.actor_fields : cell.actorFields,
              status: (update.status as CellStatus) ?? cell.status,
              isLocked: update.is_locked ?? cell.isLocked,
            };
          }),
        );
      }

      // If structural changes occurred, reload the full bundle
      if (aiThread.structuralChanges.stages_changed || aiThread.structuralChanges.lenses_changed) {
        const bundle = await loadJourneyMapBundle(journeyMapRecord.id, journeyMapRecord);
        applyJourneyMapBundle(bundle);
      }

      // The AI can add, change or remove links; re-read them so the badges are current.
      void reloadMapLinks();

      // ── Phase queue build loop (BPC-01) ──
      if (isBuildLoopingRef.current) {
        // Collect per-phase summary entry (ARO-05)
        const completedPhaseIdx = buildPhaseIndexRef.current;
        phaseSummaryRef.current.push({
          phase_key: BUILD_PHASES[completedPhaseIdx]?.key ?? `phase_${completedPhaseIdx}`,
          tools_called: aiThread.toolTrace?.length ?? 0,
          cells_written: aiThread.cellUpdates.length,
          step_limit_warning: aiThread.stepLimitWarning ?? false,
        });

        // Advance to the next phase
        buildPhaseIndexRef.current += 1;
        buildLoopTurnsRef.current += 1;
        const nextPhaseProgress = Math.round((buildPhaseIndexRef.current / BUILD_PHASES.length) * 100);
        setBuildLoopProgress(nextPhaseProgress);
        setBuildLoopTurnDisplay(buildPhaseIndexRef.current);

        const allPhasesComplete = buildPhaseIndexRef.current >= BUILD_PHASES.length;
        const isComplete = aiThread.progress.percentage >= BUILD_COMPLETE_THRESHOLD;

        if (!allPhasesComplete && !isComplete) {
          // Fire the next phase
          await handleSendMessageRef.current(aiThread.conversation?.id ?? resolvedConvId);
        } else {
          isBuildLoopingRef.current = false;
          setIsBuildLooping(false);
          abortControllerRef.current = null;
          // Freeze the phase summary for display (ARO-05)
          setCompletedBuildSummary([...phaseSummaryRef.current]);
        }
      }
    } catch (error) {
      isBuildLoopingRef.current = false;
      setIsBuildLooping(false);
      abortControllerRef.current = null;
      // Suppress AbortError — user clicked stop intentionally
      if (error instanceof Error && error.name === 'AbortError') return;
      if (!isContinuation) setInputText(messageText);
      setXanoError(getErrorMessage(error, 'Unable to send AI message.'));
    } finally {
      // Keep isSendingMessage true while phases are still running
      if (!isContinuation && !isBuildLoopingRef.current) setIsSendingMessage(false);
    }
  }, [conversationRecord?.id, inputText, isChatMode, chatSubMode, activeSpecialistKey, activeConsortiumKeys, journeyMapRecord, selectedCellContext, lenses, stages, inboundContext, journeySettings, applyJourneyMapBundle, reloadMapLinks]);

  // Keep the ref in sync so recursive continuation calls always use the latest version
  useEffect(() => { handleSendMessageRef.current = handleSendMessage; }, [handleSendMessage]);

  // ── Elapsed timer — ticks every second while the AI is processing ──
  useEffect(() => {
    if (!isSendingMessage) { setElapsedSeconds(0); return; }
    setElapsedSeconds(0);
    const interval = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [isSendingMessage]);

  // ── Stop build / abort in-flight request ──
  const handleStopBuild = useCallback(() => {
    isBuildLoopingRef.current = false;
    setIsBuildLooping(false);
    setIsSendingMessage(false);
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setMessages((prev) => [
      ...prev,
      {
        id: `build-stopped-${Date.now()}`,
        role: 'ai' as const,
        content: `Build stopped by user at ${buildLoopProgress}% — you can resume anytime.`,
        timestamp: new Date(),
        isBuildWarning: true,
      },
    ]);
  }, [buildLoopProgress]);

  // Resume build loop after a stall or max-turns stop (AMBC-06)
  const handleResumeBuild = useCallback(() => {
    if (!conversationRecord?.id) return;
    isBuildLoopingRef.current = true;
    buildLoopTurnsRef.current = 0;
    buildPhaseIndexRef.current = 0;
    buildStallCountRef.current = 0;
    phaseSummaryRef.current = [];
    setCompletedBuildSummary(null);
    abortControllerRef.current = new AbortController();
    setIsBuildLooping(true);
    setIsSendingMessage(true);
    void handleSendMessageRef.current(conversationRecord.id);
  }, [conversationRecord?.id]);

  const handleSaveAllSettings = useCallback(async () => {
    if (!journeyMapRecord) return;
    setIsSavingSettings(true);
    setSettingsSaved(false);
    try {
      await saveJourneySettings(journeyMapRecord.id, settingsDraft);
      setJourneySettings(settingsDraft);
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch {
      // non-critical
    } finally {
      setIsSavingSettings(false);
    }
  }, [journeyMapRecord, settingsDraft]);

  const handleSmartAiSettingChange = useCallback(async (patch: Partial<SmartAiSettings>) => {
    if (!journeyMapRecord) return;
    setSmartAiSettings((prev) => ({...prev, ...patch}));
    setIsSmartAiSettingsSaving(true);
    setSmartAiSettingsError(null);
    try {
      await saveSmartAiSettings(journeyMapRecord.id, patch);
    } catch {
      setSmartAiSettingsError('Unable to save — please try again.');
    } finally {
      setIsSmartAiSettingsSaving(false);
    }
  }, [journeyMapRecord]);

  const persistCellChanges = useCallback(
    async (cell: MatrixCell | null | undefined, rollbackCell?: MatrixCell | null) => {
      if (!cell) {
        return true;
      }

      const baselineCell = resolveCellPersistenceBaseline(rollbackCell, selectedCellSnapshot);
      if (!hasPendingCellChanges(cell, baselineCell)) {
        return true;
      }

      setIsXanoSyncing(true);
      setXanoError(null);

      try {
        const durationChanged =
          (cell.timeDurationValue ?? null) !== (baselineCell?.timeDurationValue ?? null) ||
          (cell.timeDurationUnit ?? null) !== (baselineCell?.timeDurationUnit ?? null);

        const persistedCell = await updateJourneyCell({
          journeyCellId: resolveXanoId(cell, 'cell'),
          content: cell.content,
          status: cell.status,
          isLocked: Boolean(cell.isLocked),
          actorFields: cell.actorFields,
          // AUTH-1 (US-AUTH-1-02): per-cell duration, only sent when it actually
          // changed — mirrors the "omitted key = don't touch" convention the
          // backend's $raw_input|has: check relies on (see api 44). value and
          // unit must arrive paired (both present or both absent) — the unit
          // picker always has a selected value, so a unit-only change (value
          // still null) is sent as neither, not as value:null+unit:"x", which
          // trips the backend's pairing precondition (E-TIME-003).
          ...(durationChanged && cell.timeDurationValue != null
            ? {timeDurationValue: cell.timeDurationValue, timeDurationUnit: cell.timeDurationUnit ?? null}
            : {}),
        });

        const nextCell: MatrixCell = {
          ...cell,
          xanoId: persistedCell.id,
          journeyCellId: persistedCell.id,
          journeyMapId: persistedCell.journey_map,
          content: persistedCell.content ?? '',
          stageXanoId: persistedCell.stage,
          stageKey: cell.stageKey ?? cell.stageId,
          status: normalizePersistedCellStatus(persistedCell.status, cell.status),
          isLocked: Boolean(persistedCell.is_locked),
          lensXanoId: persistedCell.lens,
          lensKey: cell.lensKey ?? cell.lensId,
          lastUpdated: persistedCell.last_updated_at ? new Date(persistedCell.last_updated_at) : new Date(),
          actorFields: (persistedCell.actor_fields ?? cell.actorFields) as MatrixCell['actorFields'],
        };

        setCells((currentCells) => currentCells.map((entry) => (entry.id === cell.id ? nextCell : entry)));

        if (selectedCellId === cell.id) {
          setSelectedCellSnapshot(cloneCellSnapshot(nextCell));
        }

        // Debounced scorecard refresh after cell save (SE-D1)
        if (persistedCell.journey_map) debouncedRefreshScorecard(persistedCell.journey_map);
        // GAP-FIX W6: editing a cell is exactly what makes a published map stale.
        if (persistedCell.journey_map) debouncedRefreshVersionInfo(persistedCell.journey_map);

        return true;
      } catch (error) {
        if (baselineCell) {
          setCells((currentCells) => currentCells.map((entry) => (entry.id === cell.id ? baselineCell : entry)));

          if (selectedCellId === cell.id) {
            setSelectedCellSnapshot(cloneCellSnapshot(baselineCell));
          }
        }

        setXanoError(getErrorMessage(error, 'Unable to save cell changes.'));
        return false;
      } finally {
        setIsXanoSyncing(false);
      }
    },
    [selectedCellId, selectedCellSnapshot, debouncedRefreshScorecard, debouncedRefreshVersionInfo],
  );

  const handleSelectCell = useCallback(
    (nextCellId: string) => {
      void (async () => {
        if (selectedCellId === nextCellId) {
          return;
        }

        const didPersistCurrentCell = await persistCellChanges(selectedCell);
        if (!didPersistCurrentCell) {
          return;
        }

        const nextSelectedCell = cells.find((cell) => cell.id === nextCellId) ?? null;
        setSelectedCellId(nextCellId);
        setSelectedCellSnapshot(cloneCellSnapshot(nextSelectedCell));
      })();
    },
    [cells, persistCellChanges, selectedCell, selectedCellId],
  );

  // ITEM-1 bugfix (2026-10-25): an Items cell keeps its draft (the scaling
  // choice and the per-item minutes) inside ItemsCellEditor, so the generic
  // persist below never saw it -- "Save & Close" closed the panel and threw
  // the typing away with no message. Commit that draft FIRST, and if the
  // server refuses it, leave the panel open so the typing and the reason
  // stay on screen. The ref is null for every other kind of cell, because
  // the editor is only mounted for the Items row.
  const itemsCellEditorRef = useRef<ItemsCellEditorHandle | null>(null);
  // COMM-1 story 02 - the same rule for a Communication cell's rules draft.
  const communicationCellEditorRef = useRef<CommunicationCellEditorHandle | null>(null);

  const handleCloseSelectedCell = useCallback(() => {
    void (async () => {
      const didSaveItemsCell = await (itemsCellEditorRef.current?.saveIfChanged() ?? Promise.resolve(true));
      if (!didSaveItemsCell) {
        return;
      }

      const didSaveCommunicationCell = await (communicationCellEditorRef.current?.saveIfChanged() ?? Promise.resolve(true));
      if (!didSaveCommunicationCell) {
        return;
      }

      const didPersistCurrentCell = await persistCellChanges(selectedCell);
      if (!didPersistCurrentCell) {
        return;
      }

      setSelectedCellId(null);
      setSelectedCellSnapshot(null);
    })();
  }, [persistCellChanges, selectedCell]);

  const updateCellStatus = (id: string, status: CellStatus) => {
    setCells((currentCells) => currentCells.map((cell) => (cell.id === id ? {...cell, status} : cell)));
  };

  const updateCellContent = (id: string, content: string) => {
    setCells((currentCells) => currentCells.map((cell) => (cell.id === id ? {...cell, content} : cell)));
  };

  const updateCellActorField = (id: string, fieldKey: string, value: string) => {
    setCells((currentCells) =>
      currentCells.map((cell) =>
        cell.id === id
          ? {...cell, actorFields: {...(cell.actorFields as Record<string, string | null> ?? {}), [fieldKey]: value || null}}
          : cell,
      ),
    );
  };

  /** Updates a numeric MetricsActorFields field, converting the raw input string to number | null. */
  const updateCellMetricField = (id: string, fieldKey: string, raw: string) => {
    const num = raw.trim() === '' ? null : Number(raw);
    const value = num === null || isNaN(num) ? null : num;
    setCells((currentCells) =>
      currentCells.map((cell) =>
        cell.id === id
          ? {...cell, actorFields: {...(cell.actorFields as Record<string, unknown> ?? {}), [fieldKey]: value}}
          : cell,
      ),
    );
  };

  const toggleCellLock = (id: string) => {
    setCells((currentCells) => currentCells.map((cell) => (cell.id === id ? {...cell, isLocked: !cell.isLocked} : cell)));
  };

  // AUTH-1 (US-AUTH-1-02) — per-cell duration, local state only; persisted on
  // save/blur by persistCellChanges, same as every other cell field.
  const updateCellTimeDuration = (id: string, value: number | null, unit: string | null) => {
    setCells((currentCells) =>
      currentCells.map((cell) => (cell.id === id ? {...cell, timeDurationValue: value, timeDurationUnit: unit} : cell)),
    );
  };

  const updateStageLabel = (id: string, label: string) => {
    const currentStage = stages.find((stage) => stage.id === id);
    if (!currentStage) {
      return;
    }

    const nextLabel = label.trim();
    if (!nextLabel) {
      setXanoError('Stage label is required.');
      return;
    }

    if (nextLabel === currentStage.label) {
      return;
    }

    // Spread preserves the canonical key — only the display label changes.
    setStages((currentStages) => currentStages.map((stage) => (stage.id === id ? {...stage, label: nextLabel} : stage)));
    setLastUpdateSummaries([]);

    void (async () => {
      setIsXanoSyncing(true);
      setXanoError(null);

      try {
        await renameJourneyStage({journeyStageId: resolveXanoId(currentStage, 'stage'), label: nextLabel});
      } catch (error) {
        setStages((currentStages) => currentStages.map((stage) => (stage.id === id ? {...stage, label: currentStage.label} : stage)));
        setXanoError(getErrorMessage(error, 'Unable to rename stage.'));
      } finally {
        setIsXanoSyncing(false);
      }
    })();
  };

  const updateLensLabel = (id: string, label: string) => {
    const currentLens = lenses.find((lens) => lens.id === id);
    if (!currentLens) {
      return;
    }

    const nextLabel = label.trim();
    if (!nextLabel) {
      setXanoError('Lens label is required.');
      return;
    }

    if (nextLabel === currentLens.label) {
      return;
    }

    // Spread preserves the canonical key — only the display label changes.
    setLenses((currentLenses) => currentLenses.map((lens) => (lens.id === id ? {...lens, label: nextLabel} : lens)));
    setLastUpdateSummaries([]);

    void (async () => {
      setIsXanoSyncing(true);
      setXanoError(null);

      try {
        await renameJourneyLens({journeyLensId: resolveXanoId(currentLens, 'lens'), label: nextLabel});
      } catch (error) {
        setLenses((currentLenses) => currentLenses.map((lens) => (lens.id === id ? {...lens, label: currentLens.label} : lens)));
        setXanoError(getErrorMessage(error, 'Unable to rename lens.'));
      } finally {
        setIsXanoSyncing(false);
      }
    })();
  };

  // ORD-1 (US-ORD-1-04/05) — afterStageId: undefined = append (the toolbar
  // button), 0 = insert first, an id = insert directly after that column.
  const addStage = async (afterStageId?: number) => {
    const didPersistCurrentCell = await persistCellChanges(selectedCell);
    if (!didPersistCurrentCell) {
      return;
    }

    if (!journeyMapRecord) {
      setXanoError(DEFAULT_MATRIX_EDIT_ERROR);
      return;
    }

    setIsXanoSyncing(true);
    setXanoError(null);
    setLastUpdateSummaries([]);

    try {
      await addJourneyStage({journeyMapId: journeyMapRecord.id, afterStageId});
      await refreshCurrentJourneyMap(journeyMapRecord);
      debouncedRefreshVersionInfo(journeyMapRecord.id);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to add stage.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const removeStage = async (id: string) => {
    if (stages.length <= 1) {
      return;
    }

    const stageToRemove = stages.find((stage) => stage.id === id);
    if (!stageToRemove) {
      return;
    }

    const didPersistCurrentCell = await persistCellChanges(selectedCell);
    if (!didPersistCurrentCell) {
      return;
    }

    setIsXanoSyncing(true);
    setXanoError(null);
    setLastUpdateSummaries([]);

    try {
      await removeJourneyStage({journeyStageId: resolveXanoId(stageToRemove, 'stage')});
      await refreshCurrentJourneyMap(journeyMapRecord);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to remove stage.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const addLens = async (actorInput?: ActorWizardInput, afterLensId?: number) => {
    const didPersistCurrentCell = await persistCellChanges(selectedCell);
    if (!didPersistCurrentCell) {
      return;
    }

    if (!journeyMapRecord) {
      setXanoError(DEFAULT_MATRIX_EDIT_ERROR);
      return;
    }

    setIsXanoSyncing(true);
    setXanoError(null);
    setLastUpdateSummaries([]);

    try {
      await addJourneyLens({
        journeyMapId: journeyMapRecord.id,
        ...(actorInput && {
          label: actorInput.label,
          actorType: actorInput.actorType,
          templateKey: actorInput.templateKey,
          rolePrompt: actorInput.rolePrompt,
          personaDescription: actorInput.personaDescription,
          primaryGoal: actorInput.primaryGoal,
          standingConstraints: actorInput.standingConstraints,
        }),
        afterLensId,
      });
      await refreshCurrentJourneyMap(journeyMapRecord);
      debouncedRefreshVersionInfo(journeyMapRecord.id);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to add lens.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const handleActorWizardConfirm = async (input: ActorWizardInput) => {
    if (actorWizardEditTarget?.xanoId) {
      // Edit mode — PATCH existing lens actor fields
      await updateLensActorFields({
        journeyLensId: actorWizardEditTarget.xanoId,
        label: input.label,
        actorType: input.actorType,
        templateKey: input.templateKey,
        rolePrompt: input.rolePrompt,
        personaDescription: input.personaDescription,
        primaryGoal: input.primaryGoal,
        standingConstraints: input.standingConstraints,
        costRateValue: input.costRateValue,
        costRateUnit: input.costRateUnit,
      });
      if (journeyMapRecord) {
        await refreshCurrentJourneyMap(journeyMapRecord);
      }
    } else {
      // Create mode — add a new lens row (at the seam that opened the wizard, if any)
      await addLens(input, pendingLensAnchorRef.current);
    }
    pendingLensAnchorRef.current = undefined;
    setShowActorWizard(false);
    setActorWizardEditTarget(null);
  };

  // ── ITEM-1 — the Items row: create/remove, choose items, save a cell ─────
  const itemsLens = lenses.find((l) => l.templateKey === 'items-v1') ?? null;
  // COMM-1 story 01 - the Communication row (a system row): at most one per map.
  const communicationLens = lenses.find((l) => l.templateKey === COMMUNICATION_TEMPLATE_KEY) ?? null;
  const [catalogItemTypes, setCatalogItemTypes] = useState<ItemType[]>([]);
  const [catalogMethods, setCatalogMethods] = useState<CatalogMethod[]>([]);
  const [itemsChosenSet, setItemsChosenSet] = useState<ChosenItemDetail[]>([]);
  const [showItemsPicker, setShowItemsPicker] = useState(false);

  const refreshItemsCatalogAndChosenSet = useCallback(async () => {
    if (!journeyMapRecord?.id) return;
    try {
      const [itemTypesResult, methodsResult, chosenResult] = await Promise.all([
        listItemTypes(false),
        listMethods(false),
        getItemsRowItems(journeyMapRecord.id),
      ]);
      setCatalogItemTypes(itemTypesResult.items);
      setCatalogMethods(methodsResult.methods);
      setItemsChosenSet(chosenResult.items);
    } catch {
      // Non-fatal: the Items editor degrades to "no items chosen yet"
      // rather than blocking the rest of the map from loading.
    }
  }, [journeyMapRecord?.id]);

  useEffect(() => {
    void refreshItemsCatalogAndChosenSet();
  }, [refreshItemsCatalogAndChosenSet, itemsLens?.xanoId]);

  const handleAddItemsRow = async () => {
    if (!journeyMapRecord) return;
    setIsXanoSyncing(true);
    setXanoError(null);
    try {
      await createItemsRow(journeyMapRecord.id);
      await refreshCurrentJourneyMap(journeyMapRecord);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to add the Items row.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const handleAddCommunicationRow = async () => {
    if (!journeyMapRecord) return;
    setIsXanoSyncing(true);
    setXanoError(null);
    try {
      await createCommunicationRow(journeyMapRecord.id);
      await refreshCurrentJourneyMap(journeyMapRecord);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to add the Communication row.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const handleSaveCommunicationRules = async (journeyCellId: number, rules: CommRule[]) => {
    if (!journeyMapRecord) return;
    await saveCommunicationRules(journeyMapRecord.id, journeyCellId, rules as unknown as Array<Record<string, string>>);
    await refreshCurrentJourneyMap(journeyMapRecord);
  };

  const handleChooseItems = (_lensId: string) => {
    // Refresh here too, not just on map load — the account's catalog
    // (and this map's own chosen set) can have changed since this map
    // was opened, e.g. a new item added on the Catalog page in another
    // tab. Found live while testing: without this, a freshly created
    // catalog item never appeared in the picker until a full reload.
    void refreshItemsCatalogAndChosenSet();
    setShowItemsPicker(true);
  };

  const handleSaveItemsPicker = async (itemTypeIds: number[]) => {
    if (!journeyMapRecord) return;
    await setItemsRowItems(journeyMapRecord.id, itemTypeIds);
    await refreshCurrentJourneyMap(journeyMapRecord);
    await refreshItemsCatalogAndChosenSet();
  };

  // A native window.confirm() blocks the whole page (including browser
  // automation) until dismissed, and doesn't match this app's own
  // pattern for a destructive action (a small in-page confirm, same
  // visual language as CatalogPage.tsx's ConfirmDialog). Found live
  // while testing this exact handler.
  const [pendingRemoveItemsRow, setPendingRemoveItemsRow] = useState(false);

  const handleRemoveItemsRow = (_lensId: string) => {
    setPendingRemoveItemsRow(true);
  };

  const confirmRemoveItemsRow = async () => {
    setPendingRemoveItemsRow(false);
    if (!journeyMapRecord) return;
    setIsXanoSyncing(true);
    setXanoError(null);
    try {
      await deleteItemsRow(journeyMapRecord.id);
      await refreshCurrentJourneyMap(journeyMapRecord);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to remove the Items row.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const handleSaveItemsCell = async (
    journeyCellId: number,
    input: {scales_with: string; lines: Array<{item_key: string; method_key: string; minutes_per_unit: number | null}>},
  ) => {
    if (!journeyMapRecord) return;
    await saveItemsCell(journeyMapRecord.id, journeyCellId, input);
    await refreshCurrentJourneyMap(journeyMapRecord);
    await reloadMapLinks(); // the server rebuilds this cell's sub-journey links on save
  };

  // ── ORD-1 (US-ORD-1-05) — insert on the seam, move with arrows ────────────
  // The server is the only thing that writes an order and it re-validates
  // every list (E-ORD-001 / E-ORD-002). After any attempt — success or
  // refusal — the matrix reloads from the server, so the screen always shows
  // what is really stored, never the client's guess.

  const xanoIdsOf = (items: {id: string; xanoId?: number}[], name: string) =>
    items.map((item) => resolveXanoId(item, name));

  const handleInsertStageAt = (seamIndex: number) => {
    if (isXanoSyncing) return;
    let afterStageId: number | undefined;
    try {
      afterStageId = anchorForSeam(xanoIdsOf(stages, 'stage'), seamIndex);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to insert a column here.'));
      return;
    }
    void addStage(afterStageId);
  };

  const handleInsertLensAt = (seamIndex: number) => {
    if (isXanoSyncing) return;
    try {
      pendingLensAnchorRef.current = anchorForSeam(xanoIdsOf(lenses, 'lens'), seamIndex);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to insert a row here.'));
      return;
    }
    setActorWizardEditTarget(null);
    setShowActorWizard(true);
  };

  const runReorder = async (send: (mapId: number) => Promise<void>, failMessage: string) => {
    if (!journeyMapRecord) {
      setXanoError(DEFAULT_MATRIX_EDIT_ERROR);
      return;
    }
    const didPersistCurrentCell = await persistCellChanges(selectedCell);
    if (!didPersistCurrentCell) return;

    setIsXanoSyncing(true);
    setXanoError(null);
    setLastUpdateSummaries([]);
    let failure: unknown = null;
    try {
      await send(journeyMapRecord.id);
      debouncedRefreshVersionInfo(journeyMapRecord.id);
    } catch (error) {
      failure = error;
    }
    try {
      await refreshCurrentJourneyMap(journeyMapRecord);
    } catch (error) {
      failure = failure ?? error;
    }
    if (failure) setXanoError(getErrorMessage(failure, failMessage));
    setIsXanoSyncing(false);
  };

  const handleMoveStage = (stageId: string, dir: -1 | 1) => {
    if (isXanoSyncing) return;
    const target = stages.find((stage) => stage.id === stageId);
    if (!target) return;
    let next: number[] | null;
    try {
      next = moveOneStep(xanoIdsOf(stages, 'stage'), resolveXanoId(target, 'stage'), dir);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to move that column.'));
      return;
    }
    if (!next) return;
    const stageIds = next;
    void runReorder(
      (journeyMapId) => reorderJourneyStages({journeyMapId, stageIds}),
      'Unable to move that column, so nothing was changed.',
    );
  };

  const handleMoveLens = (lensId: string, dir: -1 | 1) => {
    if (isXanoSyncing) return;
    const target = lenses.find((lens) => lens.id === lensId);
    if (!target) return;
    let next: number[] | null;
    try {
      next = moveOneStep(xanoIdsOf(lenses, 'lens'), resolveXanoId(target, 'lens'), dir);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to move that row.'));
      return;
    }
    if (!next) return;
    const lensIds = next;
    void runReorder(
      (journeyMapId) => reorderJourneyLenses({journeyMapId, lensIds}),
      'Unable to move that row, so nothing was changed.',
    );
  };

  const handleEditActorOpen = (lens: Lens) => {
    setActorWizardEditTarget(lens);
    setShowActorWizard(true);
  };

  const handleLensEditFromMatrix = (lensId: string) => {
    const lens = lenses.find((l) => l.id === lensId);
    if (lens) {
      handleEditActorOpen(lens);
    }
  };

  const handleEditStageOpen = (stageId: string) => {
    setEditingStageId(stageId);
  };

  const handleStageDetailsSave = async (data: {label: string; primaryActorLens: string | null; ownerLensId?: number | null; stageGoal: string | null; timeDurationValue: number | null; timeDurationUnit: string | null; plannedDuration: number | null; actualDuration: number | null}) => {
    if (!editingStageId) return;
    const currentStage = stages.find((s) => s.id === editingStageId);
    if (!currentStage?.xanoId) return;

    // Optimistic update
    setStages((prev) =>
      prev.map((s) =>
        s.id === editingStageId
          ? {...s, label: data.label, primaryActorLens: data.primaryActorLens ?? undefined, stageGoal: data.stageGoal ?? undefined}
          : s,
      ),
    );
    setEditingStageId(null);

    setIsSavingStage(true);
    try {
      const updated = await updateStageDetails(currentStage.xanoId, {
        label: data.label,
        stageGoal: data.stageGoal,
        primaryActorLens: data.primaryActorLens,
        ownerLensId: data.ownerLensId,
      });
      // Sync back with server values. owner_lens_id always reflects the
      // CURRENT owner per api 211's own contract (re-queried fresh on every
      // PATCH) — using it here, not data.ownerLensId, means an edit that left
      // ownership untouched still picks up the real value instead of staying
      // null forever (journey_stage has no such column; the bundle's plain
      // stage list never carries it — see AUTH-1's journey_stage_owner fetch).
      setStages((prev) =>
        prev.map((s) =>
          s.id === editingStageId || s.xanoId === updated.id
            ? {
                ...s,
                label: updated.label,
                stageGoal: updated.stage_goal ?? undefined,
                primaryActorLens: updated.primary_actor_lens ?? undefined,
                ownerLensId: updated.owner_lens_id ?? null,
              }
            : s,
        ),
      );

      // Save time duration + plan vs actual to the primary actor's cell if provided
      const hasDurationUpdate = data.primaryActorLens && (
        data.timeDurationValue != null || data.plannedDuration != null || data.actualDuration != null
      );
      if (hasDurationUpdate) {
        const targetCell = cells.find(
          (c) => c.stageId === editingStageId && c.lensId === data.primaryActorLens,
        );
        if (targetCell?.journeyCellId) {
          await updateJourneyCell({
            journeyCellId: targetCell.journeyCellId,
            // The backend requires value and unit to arrive paired (both present
            // or both absent) — the unit <select> always has a value (defaults to
            // "minutes"), so it must be omitted whenever the value itself is null,
            // or a plan/actual-only save (e.g. both are 0 from a seeded cell) trips
            // the pairing precondition (E-TIME-003) even though duration was never touched.
            ...(data.timeDurationValue != null
              ? {timeDurationValue: data.timeDurationValue, timeDurationUnit: data.timeDurationUnit}
              : {}),
            plannedDuration: data.plannedDuration,
            actualDuration: data.actualDuration,
          });
        }
      }
    } catch (error) {
      // Rollback
      setStages((prev) =>
        prev.map((s) =>
          s.xanoId === currentStage.xanoId ? currentStage : s,
        ),
      );
      setXanoError(getErrorMessage(error, 'Unable to save stage details.'));
    } finally {
      setIsSavingStage(false);
    }
  };

  const removeLens = async (id: string) => {
    if (lenses.length <= 1) {
      return;
    }

    const lensToRemove = lenses.find((lens) => lens.id === id);
    if (!lensToRemove) {
      return;
    }

    const didPersistCurrentCell = await persistCellChanges(selectedCell);
    if (!didPersistCurrentCell) {
      return;
    }

    setIsXanoSyncing(true);
    setXanoError(null);
    setLastUpdateSummaries([]);

    try {
      await removeJourneyLens({journeyLensId: resolveXanoId(lensToRemove, 'lens')});
      await refreshCurrentJourneyMap(journeyMapRecord);
    } catch (error) {
      setXanoError(getErrorMessage(error, 'Unable to remove lens.'));
    } finally {
      setIsXanoSyncing(false);
    }
  };

  const userInitials = user?.name
    ? user.name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-zinc-50 font-sans">
      {/* Editor top bar */}
      <div className="h-10 border-b border-zinc-200 bg-white flex items-center justify-between px-4 shrink-0 z-20">
        <button
          onClick={() => navigate(
            architectureId
              ? fromScenarios
                ? `/architectures/${architectureId}?tab=scenarios`
                : `/architectures/${architectureId}`
              : '/dashboard'
          )}
          className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span className="font-medium">
            {architectureId ? (fromScenarios ? 'Scenarios' : 'Architecture') : 'Dashboard'}
          </span>
        </button>
        {/* TL-3: Parent map breadcrumb */}
        {parentMapTitle && journeyMapRecord?.parent_map_id && (
          <button
            onClick={() => navigate(`/maps/${journeyMapRecord.parent_map_id}`)}
            className="flex items-center gap-1 text-xs text-indigo-500 hover:text-indigo-800 transition-colors shrink-0 ml-2"
            title={`Go to parent: ${parentMapTitle}`}
          >
            <ArrowLeft className="w-3 h-3" />
            <span className="font-medium truncate max-w-[100px]">{parentMapTitle}</span>
          </button>
        )}
        <span className="text-xs font-semibold text-zinc-700 truncate max-w-xs px-2">
          {journeyMapRecord?.title ?? ''}
        </span>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-zinc-800 text-white flex items-center justify-center text-[10px] font-bold">{userInitials}</div>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            title="Sign out"
            className="p-1 text-zinc-400 hover:text-zinc-700 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Workspace body: left nav rail + existing content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">

      {/* Parent Journey Context Strip — shown when this map is a child (anti-journey / exception / sub-journey) */}
      {stripView && (() => {
        const LINK_TYPE_LABEL: Record<string, string> = {exception: 'Exception', anti_journey: 'Anti-Journey', sub_journey: 'Sub-Journey'};
        const LINK_TYPE_ICON: Record<string, string> = {exception: '⚠', anti_journey: '↩', sub_journey: '⤵'};
        const truncated = stripView.trigger
          ? (stripView.trigger.length > 120
              ? stripView.trigger.slice(0, 117) + '…'
              : stripView.trigger)
          : null;
        return (
          <div className="relative shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-1.5 flex items-center gap-3 z-10">
            <span className="text-sm shrink-0" title={LINK_TYPE_LABEL[stripView.linkType]}>{LINK_TYPE_ICON[stripView.linkType]}</span>
            <span className="text-[11px] font-semibold text-amber-700 shrink-0 uppercase tracking-wider">{LINK_TYPE_LABEL[stripView.linkType]}</span>
            <span className="text-zinc-300 shrink-0">·</span>
            <span className="text-[11px] font-semibold text-zinc-600 shrink-0 truncate max-w-[120px]" title={stripView.parentTitle}>{stripView.parentTitle}</span>
            {stripView.where && (<>
              <span className="text-zinc-300 shrink-0">·</span>
              <span className="text-[11px] text-zinc-500 shrink-0">{stripView.where}</span>
            </>)}
            {truncated ? (
              <>
                <span className="text-zinc-300 shrink-0">·</span>
                <span className="text-[11px] text-zinc-500 italic truncate min-w-0" title={stripView.trigger ?? undefined}>"{truncated}"</span>
              </>
            ) : null}
            {calledFrom.moreCount > 0 && (
              <button type="button" data-testid="called-from-more" onClick={() => setCalledFromOpen((v) => !v)}
                className="ml-auto shrink-0 text-[11px] font-medium text-amber-700 hover:text-amber-900">
                +{calledFrom.moreCount} more
              </button>
            )}
            {calledFromOpen && (
              <ul data-testid="called-from-list" className="absolute right-4 top-full z-20 mt-1 w-80 max-h-64 overflow-auto rounded-md border border-amber-200 bg-white p-1 shadow-lg">
                {calledFrom.all.map((c) => (
                  <li key={c.linkId}>
                    <button type="button" disabled={!c.openable} title={c.note || undefined}
                      onClick={() => { setCalledFromOpen(false); navigate(`/maps/${c.mapId}?arch=${architectureId}`); }}
                      className={`w-full text-left rounded px-2 py-1.5 text-xs ${c.openable ? 'hover:bg-amber-50 text-zinc-700' : 'text-zinc-400 cursor-default'}`}>
                      <span className="font-semibold">{c.mapTitle}</span>{c.where && <span className="text-zinc-500"> · {c.where}</span>}
                    </button>
                  </li>
                ))}
                {calledFrom.moreCount + 1 > calledFrom.all.length && (
                  <li className="px-2 py-1.5 text-[11px] text-zinc-500">…and {calledFrom.moreCount + 1 - calledFrom.all.length} more not listed</li>
                )}
              </ul>
            )}
            {stripView.openable && <button
              onClick={() => navigate(`/maps/${stripView.parentMapId}?arch=${architectureId}`)}
              className={`${calledFrom.moreCount > 0 ? "ml-3" : "ml-auto"} shrink-0 text-[11px] font-medium text-amber-700 hover:text-amber-900 flex items-center gap-1 transition-colors`}
            >
              View source <ArrowLeft className="w-3 h-3 rotate-180" />
            </button>}
          </div>
        );
      })()}

      {/* Main Content */}
      <main ref={mainRef} className="flex-1 flex flex-col overflow-hidden relative">
        {!showWorkspace ? (
          <section className="flex-1 bg-zinc-100 p-6">
            <div className="flex h-full min-h-[520px] items-center justify-center rounded-sm border border-zinc-200 bg-white shadow-sm">
              {initialLoadState === 'loading' && (
                <div className="max-w-md px-6 text-center">
                  <RotateCcw className="mx-auto h-8 w-8 animate-spin text-zinc-400" />
                  <h2 className="mt-4 text-sm font-semibold text-zinc-900">Loading journey map from Xano</h2>
                  <p className="mt-2 text-xs leading-6 text-zinc-500">
                    Fetching the latest saved map so the matrix and chat start from backend state instead of local mock data.
                  </p>
                </div>
              )}

              {initialLoadState === 'empty' && (
                <div className="max-w-md px-6 text-center">
                  <LayoutGrid className="mx-auto h-8 w-8 text-zinc-400" />
                  <h2 className="mt-4 text-sm font-semibold text-zinc-900">No saved journey maps yet</h2>
                  <p className="mt-2 text-xs leading-6 text-zinc-500">
                    Xano is connected, but there is no persisted journey map to load on startup yet.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      onClick={() => void handleCreateXanoDraft()}
                      disabled={isXanoSyncing}
                      className="inline-flex items-center gap-2 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Create Xano Draft
                    </button>
                    <button
                      onClick={() => void syncLatestJourneyMap()}
                      disabled={isXanoSyncing}
                      className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry Load
                    </button>
                  </div>
                </div>
              )}

              {initialLoadState === 'error' && (
                <div className="max-w-lg px-6 text-center">
                  <Info className="mx-auto h-8 w-8 text-rose-500" />
                  <h2 className="mt-4 text-sm font-semibold text-zinc-900">Unable to load journey map</h2>
                  <p className="mt-2 text-xs leading-6 text-zinc-500">
                    {xanoError ?? 'The app could not reach Xano during startup.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      onClick={() => void syncLatestJourneyMap()}
                      disabled={isXanoSyncing}
                      className="inline-flex items-center gap-2 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry Load
                    </button>
                    <button
                      onClick={() => void handleCreateXanoDraft()}
                      disabled={isXanoSyncing}
                      className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Create Xano Draft
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        ) : (
          <>
            {/* Journey Map Matrix Section (Now Full Screen) */}
            <section className="flex-1 min-h-0 flex flex-col bg-zinc-100 overflow-hidden relative">
              {xanoError && (
                <div className="border-b border-rose-200 bg-rose-50 px-6 py-3 text-xs text-rose-900">
                  <div className="font-semibold">Latest Xano action failed</div>
                  <div className="mt-1 text-rose-700">{xanoError}</div>
                </div>
              )}

              {publishStubMessage && (
                <div className="border-b border-indigo-200 bg-indigo-50 px-6 py-3 text-xs text-indigo-900 flex items-center justify-between gap-3">
                  <span>{publishStubMessage}</span>
                  <button onClick={() => setPublishStubMessage(null)} className="text-indigo-400 hover:text-indigo-700">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {isScaffoldFallback && (
                <div className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-900">
                  <div className="font-semibold">Backend map loaded without persisted matrix records</div>
                  <div className="mt-1 text-amber-800">
                    Showing the local scaffold as an explicit fallback until stages, lenses, and cells are saved in Xano.
                  </div>
                </div>
              )}

              {/* Matrix Controls & Stats */}
              <div
                className={`min-h-12 border-b border-zinc-200 bg-white px-6 py-3 shrink-0 transition-[padding] duration-200 ${
                  selectedCell ? 'pr-[22rem]' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-zinc-400" />
                    <span className="text-xs font-semibold text-zinc-700 uppercase tracking-tight">Journey Matrix</span>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] font-medium">
                    <div className="flex items-center gap-1.5 text-emerald-600">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {cells.filter(c => c.status === 'confirmed').length} Confirmed
                    </div>
                    <div className="flex items-center gap-1.5 text-amber-600">
                      <CircleDashed className="w-3.5 h-3.5" />
                      {cells.filter(c => c.status === 'draft').length} Drafts
                    </div>
                    <div className="flex items-center gap-1.5 text-zinc-400">
                      <HelpCircle className="w-3.5 h-3.5" />
                      {cells.filter(c => c.status === 'open').length} Open
                    </div>
                  </div>
                  {/* AUTH-1 (US-AUTH-1-04) — map readiness progress line */}
                  {mapReadiness.total > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsChecklistOpen((v) => !v)}
                      title={mapReadiness.mapReasons.includes('NO_WORK_TYPE_NAME') ? 'Map is missing a title' : undefined}
                      className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        publishReady
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
                      }`}
                    >
                      {publishReady ? <CheckCircle2 className="w-3.5 h-3.5" /> : <CircleDashed className="w-3.5 h-3.5" />}
                      {mapReadiness.readyCount} of {mapReadiness.total} stages ready
                      {mapReadiness.mapReasons.includes('NO_WORK_TYPE_NAME') && <span className="text-amber-600">· untitled</span>}
                      {communicationGate.blockers.length > 0 && <span className="text-rose-600">· rules to fix</span>}
                    </button>
                  )}
                  {mapKindInfo.kind === 'knowledge' && (
                    <span
                      data-testid="map-kind-pill"
                      title="A knowledge map is read and signed off. It can't go in a plan."
                      className="rounded border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700"
                    >
                      Knowledge
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => void addStage()}
                    disabled={isXanoSyncing}
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Column
                  </button>
                  <button
                    onClick={() => { pendingLensAnchorRef.current = undefined; setActorWizardEditTarget(null); setShowActorWizard(true); }}
                    disabled={isXanoSyncing}
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Row
                  </button>
                  <button
                    onClick={() => void handleAddItemsRow()}
                    disabled={isXanoSyncing || Boolean(itemsLens)}
                    title={itemsLens ? 'This map already has an Items row' : 'Add the Items row (D-IR-11)'}
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Items Row
                  </button>
                  <button
                    onClick={() => void handleAddCommunicationRow()}
                    disabled={isXanoSyncing || Boolean(communicationLens)}
                    title={communicationLens ? 'This map already has a Communication row' : 'Add the Communication row: who needs to know what, per stage'}
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Communication Row
                  </button>
                  <button
                    onClick={() => selectedCell && void removeStage(selectedCell.stageId)}
                    disabled={!selectedCell || stages.length <= 1 || isXanoSyncing}
                    title={selectedStageLabel ? `Remove ${selectedStageLabel}` : 'Select a cell to remove its column'}
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Column
                  </button>
                  <button
                    onClick={() => selectedCell && void removeLens(selectedCell.lensId)}
                    disabled={!selectedCell || lenses.length <= 1 || isXanoSyncing}
                    title={selectedLensLabel ? `Remove ${selectedLensLabel}` : 'Select a cell to remove its row'}
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Row
                  </button>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} type="text" placeholder="Search matrix..." className="pl-8 pr-3 py-1.5 bg-zinc-100 border-none rounded text-xs focus:ring-1 focus:ring-zinc-300 w-48" />
                  </div>
                  {/* US-MET-19 — Journey Health chip: always-visible signal, toggles right sidebar */}
                  {METRICS_ACTOR_ENABLED && journeyMapRecord && (
                    <button
                      onClick={() => setWidgetVisible(v => !v)}
                      title="Journey Health"
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${widgetVisible ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'}`}
                    >
                      <BarChart2 className="h-3.5 w-3.5" />
                      {scorecard?.metrics_rollup?.map_health != null
                        ? scorecard.metrics_rollup.map_health.toFixed(1)
                        : '—'}
                      <span className={`text-[10px] ${scorecard?.metrics_rollup?.map_hl === 'healthy' ? 'text-emerald-500' : scorecard?.metrics_rollup?.map_hl === 'at_risk' ? 'text-amber-500' : scorecard?.metrics_rollup?.map_hl === 'critical' ? 'text-red-500' : 'text-zinc-300'}`}>●</span>
                    </button>
                  )}
                  <button
                    onClick={() => setIsSettingsOpen((v) => !v)}
                    title="Journey Settings"
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${isSettingsOpen ? 'border-zinc-400 bg-zinc-100 text-zinc-900' : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'}`}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings
                  </button>
                  {/* AUTH-1 (US-AUTH-1-05) */}
                  {mapReadiness.total > 0 && (
                    <button
                      onClick={() => setIsChecklistOpen((v) => !v)}
                      title="What's missing"
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${isChecklistOpen ? 'border-zinc-400 bg-zinc-100 text-zinc-900' : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'}`}
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      Checklist
                    </button>
                  )}
                  {/* GAP-FIX W6 — what's live, when, and whether it's drifted. */}
                  <MapVersionBadge
                    info={versionInfo}
                    isLoading={isLoadingVersions}
                    onRefresh={() => { if (journeyMapRecord?.id) void refreshVersionInfo(journeyMapRecord.id); }}
                  />
                  {/* AUTH-1 (US-AUTH-1-06) shows the state; PUB-1 (US-PUB-1-02) does the publish. */}
                  {mapReadiness.total > 0 && (
                    <button
                      disabled={!publishReady || isPublishing || !journeyMapRecord?.id}
                      onClick={() => void handlePublishVersion()}
                      title={
                        publishReady
                          ? publishNote(mapKindInfo.kind) ?? 'Freeze this map as a version'
                          : mapReadiness.ready
                          ? 'A Communication rule needs fixing first (see the checklist)'
                          : `${mapReadiness.total - mapReadiness.readyCount} stage${mapReadiness.total - mapReadiness.readyCount === 1 ? '' : 's'} not ready`
                      }
                      className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-semibold transition-colors border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-400"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      {isPublishing ? 'Publishing…' : 'Publish Version'}
                    </button>
                  )}
                  {/* TL-5: Leakage panel toggle — L3 atomic only */}
                  {journeyMapRecord?.map_level === 'atomic' && (
                    <button
                      onClick={() => setIsLeakagePanelOpen((v) => !v)}
                      title="Leakage Results"
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${isLeakagePanelOpen ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'}`}
                    >
                      <BarChart2 className="h-3.5 w-3.5" />
                      Leakage
                    </button>
                  )}
                </div>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden p-6">
                <div className="h-full min-h-0 overflow-hidden rounded-sm border border-zinc-200 bg-white shadow-sm">
                  <JourneyMatrixTabulator
                    stages={stages}
                    lenses={lenses}
                    cells={cells}
                    selectedCellId={selectedCellId}
                    searchTerm={searchTerm}
                    onSelectCell={handleSelectCell}
                    onUpdateLensLabel={updateLensLabel}
                    onUpdateStageLabel={updateStageLabel}
                    linkedCells={cellLinkMap}
                    cellLinks={cellLinkBadges}
                    onEditLens={handleLensEditFromMatrix}
                    onEditStage={handleEditStageOpen}
                    onTogglePlannedWork={handleTogglePlannedWork}
                    stageReadiness={stageReadinessMap}
                    onInsertStageAt={handleInsertStageAt}
                    onMoveStage={handleMoveStage}
                    onInsertLensAt={handleInsertLensAt}
                    onMoveLens={handleMoveLens}
                    onChooseItems={handleChooseItems}
                    onRemoveItemsRow={handleRemoveItemsRow}
                    stageExceptionTargets={stageExceptionTargetsMap}
                  />
                </div>
              </div>

              {/* Journey Settings Panel (Left Side) */}
              <AnimatePresence>
                {isSettingsOpen && (
                  <motion.div
                    initial={{ x: '-100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '-100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                    className="absolute left-0 top-0 bottom-0 w-96 bg-white border-r border-zinc-200 shadow-2xl z-40 flex flex-col"
                  >
                    <div className="h-14 flex items-center justify-between px-4 border-b border-zinc-200 bg-zinc-50 shrink-0">
                      <div className="flex items-center gap-2">
                        <Settings className="w-4 h-4 text-zinc-400" />
                        <span className="text-xs font-semibold text-zinc-700 uppercase tracking-tight">Journey Settings</span>
                      </div>
                      <button onClick={() => setIsSettingsOpen(false)} className="p-1.5 hover:bg-zinc-200 rounded text-zinc-400 transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {([
                        {field: 'primary_actor',       label: 'Primary Actor',              placeholder: 'e.g. Residential customer purchasing appliance', long: false},
                        {field: 'journey_scope',        label: 'Journey Scope',              placeholder: 'e.g. From order placement to delivery, excludes post-delivery support', long: true},
                        {field: 'start_point',          label: 'Start Point',               placeholder: 'e.g. Customer places order online', long: false},
                        {field: 'end_point',            label: 'End Point',                 placeholder: 'e.g. Delivery completed and signed off', long: false},
                        {field: 'duration',             label: 'Duration',                  placeholder: 'e.g. 7 to 14 days from order to delivery', long: false},
                        {field: 'success_metrics',      label: 'Success Metrics',           placeholder: 'e.g. On-time delivery, satisfaction score above 4.5 stars', long: true},
                        {field: 'key_stakeholders',     label: 'Key Stakeholders',          placeholder: 'e.g. Customer, driver, warehouse, AI system', long: true},
                        {field: 'dependencies',         label: 'Dependencies & Assumptions', placeholder: 'e.g. Inventory available, customer home during window', long: true},
                        {field: 'pain_points_summary',  label: 'Pain Points Summary',       placeholder: 'e.g. Last-minute cancellations, address issues', long: true},
                        {field: 'opportunities',        label: 'Opportunities',             placeholder: 'e.g. Better real-time tracking, predictive availability', long: true},
                        {field: 'version',              label: 'Version / Last Updated',    placeholder: 'e.g. Version 2.1, updated April 2026', long: false},
                      ] as {field: keyof JourneySettings; label: string; placeholder: string; long: boolean}[]).map(({field, label, placeholder, long}) => (
                        <div key={field}>
                          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">{label}</label>
                          {long ? (
                            <textarea
                              value={settingsDraft[field] ?? ''}
                              onChange={(e) => setSettingsDraft((d) => ({...d, [field]: e.target.value}))}
                              placeholder={placeholder}
                              disabled={!journeyMapRecord}
                              rows={3}
                              className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 resize-none disabled:opacity-50"
                            />
                          ) : (
                            <input
                              type="text"
                              value={settingsDraft[field] ?? ''}
                              onChange={(e) => setSettingsDraft((d) => ({...d, [field]: e.target.value}))}
                              placeholder={placeholder}
                              disabled={!journeyMapRecord}
                              className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                            />
                          )}
                        </div>
                      ))}
                      {/* MAPKIND-1 (US-MAPKIND-1-05) — Action or Knowledge. Fixed once the map is published. */}
                      <div className="border-t border-zinc-100 pt-4" data-testid="map-kind-choice">
                        <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Map kind</label>
                        <div className="space-y-1.5">
                          {KIND_CHOICES.map((choice) => (
                            <label
                              key={choice.value}
                              className={`flex items-start gap-2 rounded border p-2 text-xs ${
                                mapKindInfo.kind === choice.value ? 'border-zinc-400 bg-zinc-50' : 'border-zinc-200'
                              } ${mapKindInfo.locked || !journeyMapRecord ? 'opacity-60' : 'cursor-pointer hover:bg-zinc-50'}`}
                            >
                              <input
                                type="radio"
                                name="map-kind"
                                value={choice.value}
                                checked={mapKindInfo.kind === choice.value}
                                disabled={mapKindInfo.locked || !journeyMapRecord}
                                onChange={() => handleChooseKind(choice.value)}
                                className="mt-0.5"
                              />
                              <span>
                                <span className="font-semibold text-zinc-800">{choice.label}</span>
                                <span className="block text-[11px] text-zinc-500">{choice.help}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                        {mapKindInfo.locked && <p className="mt-1.5 text-[11px] text-zinc-500">{KIND_LOCKED_MESSAGE}</p>}
                        {kindError && <p className="mt-1.5 text-[11px] text-red-600">{kindError}</p>}
                      </div>

                      {/* Map Level selector (LA-4 / TL-4) */}
                      <div className="border-t border-zinc-100 pt-4">
                        <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">Map Level</label>
                        <select
                          value={settingsDraft.map_level ?? ''}
                          onChange={(e) => setSettingsDraft((d) => ({...d, map_level: (e.target.value || null) as JourneySettings['map_level']}))}
                          disabled={!journeyMapRecord}
                          className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                        >
                          <option value="">— Not set —</option>
                          <option value="architecture">L1 — Architecture</option>
                          <option value="actor-journey">L2 — Actor Journey</option>
                          <option value="atomic">L3 — Atomic (enables leakage analysis)</option>
                        </select>
                      </div>

                      {/* L3 Atomic — measurement fields for leakage math */}
                      {settingsDraft.map_level === 'atomic' && (
                        <div className="border-t border-orange-100 pt-4 space-y-4">
                          <p className="text-[10px] font-bold text-orange-500 uppercase tracking-wider">L3 Atomic — Leakage Inputs</p>
                          <div>
                            <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                              Measurement Frequency <span className="text-zinc-300 font-normal">(per year)</span>
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={settingsDraft.measurement_frequency ?? ''}
                              onChange={(e) => {
                                const v = e.target.value;
                                setSettingsDraft((d) => ({...d, measurement_frequency: v === '' ? null : parseInt(v, 10)}));
                              }}
                              placeholder="e.g. 15924"
                              disabled={!journeyMapRecord}
                              className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                            />
                            <p className="mt-1 text-[10px] text-zinc-400">How many times per year does this process run?</p>
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                              Measurement Period Label
                            </label>
                            <input
                              type="text"
                              value={settingsDraft.measurement_period_label ?? ''}
                              onChange={(e) => setSettingsDraft((d) => ({...d, measurement_period_label: e.target.value}))}
                              placeholder="e.g. per job, per shift, per inquiry"
                              disabled={!journeyMapRecord}
                              className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                            />
                          </div>
                          {/* Revenue at Risk (TL-4) */}
                          <div className="border-t border-orange-100 pt-3 space-y-3">
                            <p className="text-[10px] font-bold text-orange-400 uppercase tracking-wider">Revenue at Risk</p>
                            <div>
                              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                                Avg Deal Value <span className="text-zinc-300 font-normal">($)</span>
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={settingsDraft.average_deal_value ?? ''}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setSettingsDraft((d) => ({...d, average_deal_value: v === '' ? null : parseFloat(v)}));
                                }}
                                placeholder="e.g. 350.00"
                                disabled={!journeyMapRecord}
                                className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                                  Miss Rate <span className="text-zinc-300 font-normal">(0–1)</span>
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  max="1"
                                  step="0.01"
                                  value={settingsDraft.miss_rate ?? ''}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    setSettingsDraft((d) => ({...d, miss_rate: v === '' ? null : parseFloat(v)}));
                                  }}
                                  placeholder="e.g. 0.40"
                                  disabled={!journeyMapRecord}
                                  className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                                  Conversion <span className="text-zinc-300 font-normal">(0–1)</span>
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  max="1"
                                  step="0.01"
                                  value={settingsDraft.conversion_rate ?? ''}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    setSettingsDraft((d) => ({...d, conversion_rate: v === '' ? null : parseFloat(v)}));
                                  }}
                                  placeholder="e.g. 0.35"
                                  disabled={!journeyMapRecord}
                                  className="w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {!journeyMapRecord && (
                        <p className="text-[10px] text-zinc-400 italic">Create or load a journey map to edit settings.</p>
                      )}
                    </div>
                    <div className="shrink-0 border-t border-zinc-200 px-4 py-3 flex items-center justify-between bg-zinc-50">
                      {settingsSaved ? (
                        <span className="text-[11px] text-emerald-600 font-medium">✓ Saved</span>
                      ) : (
                        <span className="text-[11px] text-zinc-400">Unsaved changes</span>
                      )}
                      <button
                        onClick={() => void handleSaveAllSettings()}
                        disabled={!journeyMapRecord || isSavingSettings}
                        className="px-3 py-1.5 bg-zinc-900 text-white text-[11px] font-medium rounded hover:bg-zinc-700 disabled:opacity-40 transition-colors"
                      >
                        {isSavingSettings ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* AUTH-1 (US-AUTH-1-05) — Checklist Panel (Left Side) */}
              <AnimatePresence>
                {isChecklistOpen && (
                  <motion.div
                    initial={{x: '-100%'}}
                    animate={{x: 0}}
                    exit={{x: '-100%'}}
                    transition={{type: 'spring', damping: 25, stiffness: 200}}
                    className="absolute left-0 top-0 bottom-0 w-96 bg-white border-r border-zinc-200 shadow-2xl z-40 flex flex-col"
                  >
                    <div className="h-14 flex items-center justify-between px-4 border-b border-zinc-200 bg-zinc-50 shrink-0">
                      <div className="flex items-center gap-2">
                        <ListChecks className="w-4 h-4 text-zinc-400" />
                        <span className="text-xs font-semibold text-zinc-700 uppercase tracking-tight">Checklist</span>
                      </div>
                      <button onClick={() => setIsChecklistOpen(false)} className="p-1.5 hover:bg-zinc-200 rounded text-zinc-400 transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {/* PUB-1 — when the server refused a publish, its reasons
                          win: it checked the saved data, not the screen. */}
                      {serverBlockers && serverBlockers.length > 0 && (
                        <div className="p-3 rounded border border-rose-200 bg-rose-50 space-y-1.5">
                          <div className="text-[11px] font-semibold text-rose-900">The server refused this publish</div>
                          {serverBlockers.filter((blocker) => !(blocker.lens_key === 'communication' && communicationGate.blockers.length > 0)).map((blocker, index) => (
                            <div key={`${blocker.code}-${blocker.stage_key ?? 'map'}-${index}`} className="text-[11px] text-rose-700">
                              {blocker.stage_key ? `${blocker.stage_key}: ` : ''}
                              {blocker.message}
                            </div>
                          ))}
                        </div>
                      )}
                      {/* EXC-1 (US-EXC-1-01) — never blocks publishing; says where a handoff can't happen yet. */}
                      {exceptionWarnings.length > 0 && (
                        <div className="p-3 rounded border border-amber-200 bg-amber-50 space-y-1.5" data-testid="exception-warnings">
                          <div className="text-[11px] font-semibold text-amber-900">Handoffs to other maps</div>
                          {exceptionWarnings.map((w, index) => (
                            <div key={`${w.code}-${w.stage_key ?? 'map'}-${index}`} className="text-[11px] text-amber-800">
                              {w.message}
                            </div>
                          ))}
                        </div>
                      )}
                      {/* COMM-1 story 03 - rule problems block Publish version; noisy stages only warn.
                          Each one says which stage and opens that stage's Communication cell. */}
                      {(communicationGate.blockers.length > 0 || communicationGate.warnings.length > 0) && (
                        <div
                          className={`p-3 rounded border space-y-1.5 ${communicationGate.blockers.length > 0 ? 'border-rose-200 bg-rose-50' : 'border-amber-200 bg-amber-50'}`}
                          data-testid="communication-findings"
                        >
                          <div className="text-[11px] font-semibold text-zinc-800">Who needs to know</div>
                          {[...communicationGate.blockers, ...communicationGate.warnings].map((finding, index) => {
                            const stage = stages.find((st) => (st.key ?? st.id) === finding.stage_key);
                            const cellId = finding.stage_key ? communicationGate.cellByStage.get(finding.stage_key) : undefined;
                            const isBlocker = 'error_code' in finding;
                            return (
                              <div
                                key={`${finding.code}-${finding.stage_key ?? 'map'}-${index}`}
                                className={`text-[11px] flex items-start justify-between gap-2 ${isBlocker ? 'text-rose-700' : 'text-amber-800'}`}
                              >
                                <span>
                                  {stage ? `${stage.label}: ` : ''}
                                  {finding.message}
                                  {(() => {
                                    const ruleKey = 'rule_key' in finding ? finding.rule_key : null;
                                    const rule = ruleKey ? communicationGate.ruleByKey.get(ruleKey) : undefined;
                                    return rule ? <span className="block text-zinc-500">Rule: {describeRule(rule as CommRule)}</span> : null;
                                  })()}
                                </span>
                                {cellId && (
                                  <button type="button" className="shrink-0 underline" onClick={() => handleSelectCell(cellId)}>
                                    Open
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {mapReadiness.mapReasons.length > 0 && (
                        <div className="p-3 rounded border border-amber-200 bg-amber-50 text-[11px] text-amber-800 space-y-1">
                          {mapReadiness.mapReasons.map((reason) => (
                            <div key={reason}>{READINESS_REASON_COPY[reason] ?? reason}</div>
                          ))}
                        </div>
                      )}
                      {mapReadiness.perStage.filter((s) => !s.ready).length === 0 ? (
                        <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
                          Everything required is filled in.
                          {publishNote(mapKindInfo.kind) && <span className="block mt-1 text-emerald-800">{publishNote(mapKindInfo.kind)}</span>}
                        </div>
                      ) : (
                        mapReadiness.perStage
                          .filter((s) => !s.ready)
                          .map((stageResult) => {
                            const stage = stages.find((st) => (st.key ?? st.id) === stageResult.stageKey);
                            if (!stage) return null;
                            const needsStageEdit = stageResult.reasons.some((r) =>
                              ['NO_STAGE_NAME', 'NO_OWNER', 'OWNER_NOT_WORK_ROLE'].includes(r),
                            );
                            const ownerLens = stage.ownerLensId != null ? lenses.find((l) => l.xanoId === stage.ownerLensId) : undefined;
                            const ownerCell = ownerLens ? cells.find((c) => c.stageId === stage.id && c.lensId === ownerLens.id) : undefined;
                            return (
                              <button
                                key={stageResult.stageKey}
                                type="button"
                                onClick={() => {
                                  setIsChecklistOpen(false);
                                  if (needsStageEdit) {
                                    handleEditStageOpen(stage.id);
                                  } else if (ownerCell) {
                                    handleSelectCell(ownerCell.id);
                                  } else if (stageResult.reasons.includes('STAGE_HAS_NO_TEXT')) {
                                    // MAPKIND-1: a knowledge stage with nothing written — open its Description cell.
                                    const descLens = lenses.find((l) => (l.key ?? l.id) === 'description');
                                    const descCell = descLens ? cells.find((c) => c.stageId === stage.id && c.lensId === descLens.id) : undefined;
                                    if (descCell) handleSelectCell(descCell.id);
                                  }
                                }}
                                className="w-full text-left p-3 rounded border border-zinc-200 hover:bg-zinc-50 transition-colors"
                              >
                                <div className="text-xs font-semibold text-zinc-900 mb-1">{stage.label || 'Untitled stage'}</div>
                                <div className="space-y-0.5">
                                  {stageResult.reasons.map((reason) => (
                                    <div key={reason} className="text-[11px] text-zinc-500">
                                      {READINESS_REASON_COPY[reason] ?? reason}
                                    </div>
                                  ))}
                                </div>
                              </button>
                            );
                          })
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* TL-5: Leakage Results Panel (Right Side) */}
              <AnimatePresence>
                {isLeakagePanelOpen && journeyMapRecord?.map_level === 'atomic' && (() => {
                  // Client-side leakage math — mirrors tools/76_calculate_leakage.xs
                  const frequency = journeyMapRecord.measurement_frequency ?? 0;
                  const toHours = (val: number, unit: string | null | undefined) => {
                    if (unit === 'minutes') return val / 60;
                    if (unit === 'days') return val * 8;
                    if (unit === 'weeks') return val * 40;
                    return val; // default: hours
                  };
                  // Annotated explicitly: left to infer, the pair widens to an
                  // array and every lookup below comes back as `unknown`.
                  const lensMap = new Map<string, Lens>(lenses.map((l) => [l.id, l]));
                  let totalPerEvent = 0;
                  const incomplete: string[] = [];
                  const byStage = stages.map((stage) => {
                    let stageCost = 0;
                    cells
                      .filter((c) => c.stageId === stage.id)
                      .forEach((cell) => {
                        const lens = lensMap.get(cell.lensId ?? '');
                        const rate = lens?.costRateValue ?? null;
                        const rateUnit = lens?.costRateUnit ?? null;
                        if (cell.timeDurationValue != null && rate != null) {
                          const hours = toHours(cell.timeDurationValue, cell.timeDurationUnit);
                          let cost = 0;
                          if (rateUnit === 'per_event') cost = rate;
                          else if (rateUnit === 'per_minute') cost = hours * rate * 60;
                          else if (rateUnit === 'per_day') cost = hours * (rate / 8);
                          else if (rateUnit === 'per_week') cost = hours * (rate / 40);
                          else cost = hours * rate;
                          stageCost += cost;
                          totalPerEvent += cost;
                        } else {
                          const missing = cell.timeDurationValue == null ? 'time' : 'cost rate';
                          if (!incomplete.includes(`${stage.label} (${missing})`)) {
                            incomplete.push(`${stage.label} (${missing})`);
                          }
                        }
                      });
                    return {label: stage.label, costPerEvent: stageCost, annualCost: stageCost * frequency};
                  });
                  const annual = totalPerEvent * frequency;
                  const monthly = annual / 12;
                  const threeYr = annual * 3;
                  // Revenue at risk
                  const adv = journeyMapRecord.average_deal_value ?? null;
                  const mr = journeyMapRecord.miss_rate ?? null;
                  const cr = journeyMapRecord.conversion_rate ?? null;
                  const revenueAtRisk = (adv != null && mr != null && cr != null && frequency > 0)
                    ? adv * mr * cr * frequency
                    : null;
                  const fmt = (n: number) => n.toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0});
                  return (
                    <motion.div
                      initial={{ x: '100%' }}
                      animate={{ x: 0 }}
                      exit={{ x: '100%' }}
                      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                      className="absolute right-0 top-0 bottom-0 w-80 bg-white border-l border-zinc-200 shadow-2xl z-40 flex flex-col"
                    >
                      <div className="h-14 flex items-center justify-between px-4 border-b border-zinc-200 bg-orange-50 shrink-0">
                        <div className="flex items-center gap-2">
                          <BarChart2 className="w-4 h-4 text-orange-400" />
                          <span className="text-xs font-semibold text-orange-700 uppercase tracking-tight">Leakage Results</span>
                        </div>
                        <button onClick={() => setIsLeakagePanelOpen(false)} className="p-1.5 hover:bg-orange-100 rounded text-orange-400 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                        {/* Summary */}
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Cost of Inaction</p>
                          <div className="grid grid-cols-2 gap-2">
                            {[
                              {label: 'Per event', value: fmt(totalPerEvent)},
                              {label: 'Monthly', value: fmt(monthly)},
                              {label: 'Annual', value: fmt(annual)},
                              {label: '3-Year', value: fmt(threeYr)},
                            ].map(({label, value}) => (
                              <div key={label} className="bg-orange-50 border border-orange-100 rounded p-2">
                                <p className="text-[10px] text-zinc-400">{label}</p>
                                <p className="font-semibold text-orange-700 text-sm">{value}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                        {/* Revenue at Risk */}
                        {revenueAtRisk != null && (
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Revenue at Risk</p>
                            <div className="bg-red-50 border border-red-100 rounded p-2">
                              <p className="text-[10px] text-zinc-400">Annual revenue gap</p>
                              <p className="font-semibold text-red-700 text-sm">{fmt(revenueAtRisk)}</p>
                              <p className="text-[10px] text-zinc-400 mt-0.5">3-yr: {fmt(revenueAtRisk * 3)}</p>
                            </div>
                          </div>
                        )}
                        {/* Per-stage breakdown */}
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">By Stage</p>
                          {byStage.filter((s) => s.costPerEvent > 0).map((s) => (
                            <div key={s.label} className="flex items-center justify-between">
                              <span className="text-zinc-600 truncate max-w-[130px]">{s.label}</span>
                              <span className="font-medium text-zinc-700">{fmt(s.annualCost)}/yr</span>
                            </div>
                          ))}
                        </div>
                        {/* Incomplete fields callout (US-TL-18) */}
                        {incomplete.length > 0 && (
                          <div className="bg-amber-50 border border-amber-200 rounded p-3 space-y-1">
                            <p className="text-[10px] font-bold text-amber-600">{incomplete.length} stage{incomplete.length > 1 ? 's' : ''} missing fields — total is partial</p>
                            {incomplete.map((s) => (
                              <p key={s} className="text-[10px] text-amber-700">· {s}</p>
                            ))}
                          </div>
                        )}
                        {frequency === 0 && (
                          <p className="text-[10px] text-zinc-400 italic">Set Measurement Frequency in Settings to see totals.</p>
                        )}
                      </div>
                    </motion.div>
                  );
                })()}
              </AnimatePresence>

              {/* AI Chat Slider (Right Side) */}
              <AnimatePresence>
                {isChatOpen && (
                  <motion.div 
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                    className="absolute right-0 top-0 bottom-0 w-96 bg-white border-l border-zinc-200 shadow-2xl z-40 flex flex-col"
                  >
                <div className="border-b border-zinc-200 shrink-0 bg-zinc-50">
                  <div className="h-14 flex items-center justify-between px-4">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={handleToggleSessionPicker}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-widest leading-none transition-colors ${isSessionPickerOpen ? 'border-zinc-400 bg-zinc-100 text-zinc-900' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'} shadow-sm`}
                        >
                          {conversationRecord?.title ?? 'AI Interviewer'}
                          <ChevronDown className={`w-3 h-3 transition-transform ${isSessionPickerOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {/* MSR-05: dynamic subtitle */}
                        <span className="text-[9px] text-zinc-400 font-medium ml-0.5">
                          {!isChatMode
                            ? 'Interview Mode'
                            : chatSubMode === 'specialist' && activeSpecialistKey
                            ? `🎭 Speaking as ${lenses.find((l) => (l.key ?? l.xanoId?.toString()) === activeSpecialistKey)?.label ?? 'Actor'}`
                            : chatSubMode === 'specialist'
                            ? '🎭 Specialist — pick an actor'
                            : chatSubMode === 'consortium' && activeConsortiumKeys.length > 0
                            ? `🏛️ Panel · ${activeConsortiumKeys.length} actor${activeConsortiumKeys.length > 1 ? 's' : ''}`
                            : chatSubMode === 'consortium'
                            ? '🏛️ Consortium — pick actors'
                            : 'Chat Mode'}
                        </span>
                      </div>
                      {/* MSR-01: compact mode badge → popover */}
                      <div className="relative">
                        <button
                          type="button"
                          disabled={isSendingMessage}
                          onClick={() => setIsModePopoverOpen((o) => !o)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-widest leading-none transition-colors shadow-sm disabled:opacity-50 ${
                            chatSubMode === 'specialist'
                              ? 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
                              : chatSubMode === 'consortium'
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300'
                          }`}
                        >
                          {!isChatMode
                            ? 'Interview'
                            : chatSubMode === 'specialist' && activeSpecialistKey
                            ? `🎭 ${lenses.find((l) => (l.key ?? l.xanoId?.toString()) === activeSpecialistKey)?.label ?? 'Specialist'}`
                            : chatSubMode === 'specialist'
                            ? '🎭 Specialist'
                            : chatSubMode === 'consortium' && activeConsortiumKeys.length > 0
                            ? `🏛️ Panel (${activeConsortiumKeys.length})`
                            : chatSubMode === 'consortium'
                            ? '🏛️ Consortium'
                            : 'Chat'}
                          <ChevronDown className={`w-3 h-3 transition-transform ${isModePopoverOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Backdrop — closes popover on outside click */}
                        {isModePopoverOpen && (
                          <div className="fixed inset-0 z-40" onClick={() => setIsModePopoverOpen(false)} />
                        )}

                        {/* MSR-02: mode + actor popover */}
                        {isModePopoverOpen && (
                          <div className="absolute left-0 top-full mt-1 w-56 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 overflow-hidden">
                            {/* Mode list */}
                            <div className="p-2 space-y-0.5">
                              <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider px-1 pb-1">Switch Mode</p>
                              {([
                                { label: 'Interview', value: 'interview' as const },
                                { label: 'Chat', value: 'chat' as const },
                                { label: '🎭 Specialist', value: 'specialist' as const },
                                { label: '🏛️ Consortium', value: 'consortium' as const },
                              ]).map((m) => {
                                const isActive =
                                  m.value === 'interview' ? !isChatMode
                                  : m.value === 'chat' ? isChatMode && chatSubMode === 'default'
                                  : isChatMode && chatSubMode === m.value;
                                return (
                                  <button
                                    key={m.value}
                                    type="button"
                                    onClick={() => {
                                      if (m.value === 'interview') { setIsChatMode(false); setChatSubMode('default'); setActiveSpecialistKey(null); setActiveConsortiumKeys([]); }
                                      else if (m.value === 'chat') { setIsChatMode(true); setChatSubMode('default'); setActiveSpecialistKey(null); setActiveConsortiumKeys([]); }
                                      else if (m.value === 'specialist') { setIsChatMode(true); setChatSubMode('specialist'); setActiveConsortiumKeys([]); }
                                      else { setIsChatMode(true); setChatSubMode('consortium'); setActiveSpecialistKey(null); }
                                    }}
                                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors text-left ${isActive ? 'bg-zinc-900 text-white' : 'text-zinc-700 hover:bg-zinc-100'}`}
                                  >
                                    <span className={`w-3 h-3 rounded-full border-2 flex-shrink-0 ${isActive ? 'bg-white border-white' : 'border-zinc-300'}`} />
                                    {m.label}
                                  </button>
                                );
                              })}
                            </div>

                            {/* MSR-03/04: actor list */}
                            {(chatSubMode === 'specialist' || chatSubMode === 'consortium') && lenses.filter((l) => l.actorType).length > 0 && (
                              <>
                                <div className="border-t border-zinc-100 mx-2" />
                                <div className="p-2">
                                  <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider px-1 pb-1">
                                    {chatSubMode === 'specialist' ? 'Speaking as' : 'Panel members'}
                                  </p>
                                  <div className="space-y-0.5 max-h-44 overflow-y-auto">
                                    {lenses.filter((l) => l.actorType).map((lens) => {
                                      const key = lens.key ?? lens.xanoId?.toString() ?? '';
                                      const isSpecialistActive = chatSubMode === 'specialist' && activeSpecialistKey === key;
                                      const isConsortiumActive = chatSubMode === 'consortium' && activeConsortiumKeys.includes(key);
                                      const isActive = isSpecialistActive || isConsortiumActive;
                                      return (
                                        <button
                                          key={key}
                                          type="button"
                                          onClick={() => {
                                            if (chatSubMode === 'specialist') {
                                              setActiveSpecialistKey(isActive ? null : key);
                                            } else {
                                              setActiveConsortiumKeys((prev) => isActive ? prev.filter((k) => k !== key) : [...prev, key]);
                                            }
                                          }}
                                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] transition-colors text-left ${
                                            isActive
                                              ? chatSubMode === 'specialist' ? 'bg-violet-100 text-violet-800 font-medium' : 'bg-indigo-100 text-indigo-800 font-medium'
                                              : 'text-zinc-700 hover:bg-zinc-100'
                                          }`}
                                        >
                                          {/* Radio (specialist) or checkbox (consortium) indicator */}
                                          <span className={`w-3 h-3 flex-shrink-0 border-2 ${
                                            chatSubMode === 'specialist'
                                              ? `rounded-full ${isActive ? 'bg-violet-600 border-violet-600' : 'border-zinc-300'}`
                                              : `rounded ${isActive ? 'bg-indigo-600 border-indigo-600' : 'border-zinc-300'}`
                                          }`} />
                                          {lens.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </>
                            )}

                            {/* MSR-06: footer — clear + done */}
                            <div className="border-t border-zinc-100 px-3 py-2 flex justify-between items-center">
                              <button
                                type="button"
                                onClick={() => { setIsChatMode(true); setChatSubMode('default'); setActiveSpecialistKey(null); setActiveConsortiumKeys([]); setIsModePopoverOpen(false); }}
                                className="text-[10px] text-zinc-400 hover:text-zinc-700 transition-colors"
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsModePopoverOpen(false)}
                                className="text-[10px] font-semibold text-zinc-900 hover:text-zinc-600 transition-colors"
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {/* ARO-06: Debug mode badge */}
                      {isDebugMode && (
                        <span className="text-[9px] font-bold text-amber-500 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 select-none">DEBUG</span>
                      )}
                      {/* ARO-06: Debug mode toggle */}
                      <button
                        onClick={toggleDebugMode}
                        title={isDebugMode ? 'Debug Mode ON — click to disable' : 'Enable Debug Mode'}
                        className={`p-1.5 rounded transition-colors ${isDebugMode ? 'bg-amber-100 text-amber-600 hover:bg-amber-200' : 'hover:bg-zinc-200 text-zinc-400'}`}
                      >
                        <Bug className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => { setIsSmartAiSettingsOpen((o) => !o); setSmartAiSettingsError(null); }}
                        title="Smart AI Settings"
                        className={`p-1.5 rounded transition-colors ${isSmartAiSettingsOpen ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-200 text-zinc-400'}`}
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                      <button onClick={() => { setIsChatOpen(false); setIsSmartAiSettingsOpen(false); }} className="p-1.5 hover:bg-zinc-200 rounded text-zinc-400 transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Smart AI Settings Panel */}
                  {isSmartAiSettingsOpen && (
                    <div className="border-t border-zinc-200 bg-white overflow-y-auto max-h-[70%]">
                      <div className="p-4 space-y-5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-zinc-900 uppercase tracking-wider">Smart AI Settings</span>
                          {isSmartAiSettingsSaving && <span className="text-[10px] text-zinc-400 animate-pulse">Saving…</span>}
                        </div>
                        {smartAiSettingsError && (
                          <div className="text-[10px] text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5">{smartAiSettingsError}</div>
                        )}

                        {/* Interview Depth */}
                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block mb-0.5">Interview Depth</label>
                          <p className="text-[10px] text-zinc-400 mb-2">How deeply the AI works each stage before moving on</p>
                          <div className="flex rounded-lg border border-zinc-200 overflow-hidden text-[10px] font-semibold">
                            {(['strategic', 'discovery', 'rapid_capture'] as InterviewDepth[]).map((v) => (
                              <button key={v} disabled={!journeyMapRecord}
                                onClick={() => void handleSmartAiSettingChange({interview_depth: v})}
                                className={`flex-1 py-1.5 transition-colors ${smartAiSettings.interview_depth === v ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:bg-zinc-50'} disabled:opacity-40`}
                              >{v === 'rapid_capture' ? 'Rapid' : v.charAt(0).toUpperCase() + v.slice(1)}</button>
                            ))}
                          </div>
                        </div>

                        {/* Insight Standard */}
                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block mb-0.5">Insight Standard</label>
                          <p className="text-[10px] text-zinc-400 mb-2">Write first, then probe — Deep Dive uses 5-Whys to enrich across turns</p>
                          <div className="flex rounded-lg border border-zinc-200 overflow-hidden text-[10px] font-semibold">
                            {(['surface', 'discovery', 'deep_dive'] as InsightStandard[]).map((v) => (
                              <button key={v} disabled={!journeyMapRecord}
                                onClick={() => void handleSmartAiSettingChange({insight_standard: v})}
                                className={`flex-1 py-1.5 transition-colors ${smartAiSettings.insight_standard === v ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:bg-zinc-50'} disabled:opacity-40`}
                              >{v === 'deep_dive' ? 'Deep Dive' : v.charAt(0).toUpperCase() + v.slice(1)}</button>
                            ))}
                          </div>
                        </div>

                        {/* Lens Priority */}
                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block mb-0.5">Lens Priority</label>
                          <p className="text-[10px] text-zinc-400 mb-2">Which rows the AI focuses on first in Interview Mode</p>
                          <div className="flex rounded-lg border border-zinc-200 overflow-hidden text-[10px] font-semibold">
                            {(['balanced', 'customer', 'operations', 'engineering'] as LensPriority[]).map((v) => (
                              <button key={v} disabled={!journeyMapRecord}
                                onClick={() => void handleSmartAiSettingChange({lens_priority: v})}
                                className={`flex-1 py-1.5 transition-colors ${smartAiSettings.lens_priority === v ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:bg-zinc-50'} disabled:opacity-40`}
                              >{v.charAt(0).toUpperCase() + v.slice(1)}</button>
                            ))}
                          </div>
                        </div>

                        {/* Toggle settings */}
                        {(
                          [
                            {key: 'emotional_mapping',        label: 'Emotional Mapping',        desc: 'Always probe for customer emotional state at each touchpoint'},
                            {key: 'business_impact_framing',  label: 'Business Impact Framing',  desc: 'Frame every pain point with frequency, severity and business consequence'},
                            {key: 'auto_confirm_writes',      label: 'Auto-Confirm AI Writes',   desc: 'AI-written cells land as Confirmed (not Draft)'},
                            {key: 'show_reasoning',           label: 'Show AI Reasoning',        desc: "Show the AI's thinking process beneath each message"},
                          ] as {key: keyof SmartAiSettings; label: string; desc: string}[]
                        ).map(({key, label, desc}) => (
                          <div key={key} className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <p className="text-[10px] font-semibold text-zinc-700">{label}</p>
                              <p className="text-[10px] text-zinc-400 leading-snug mt-0.5">{desc}</p>
                            </div>
                            <button
                              disabled={!journeyMapRecord}
                              onClick={() => void handleSmartAiSettingChange({[key]: !smartAiSettings[key]})}
                              className={`shrink-0 mt-0.5 w-8 h-4 rounded-full transition-colors relative ${smartAiSettings[key] ? 'bg-zinc-900' : 'bg-zinc-200'} disabled:opacity-40`}
                            >
                              <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${smartAiSettings[key] ? 'translate-x-4' : 'translate-x-0.5'}`} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Session Picker Dropdown */}
                  {isSessionPickerOpen && (
                    <div className="border-t border-zinc-200 bg-white max-h-64 overflow-y-auto">
                      <div className="p-2">
                        <button
                          type="button"
                          onClick={() => void handleCreateSession()}
                          disabled={isLoadingSessions}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-zinc-600 hover:bg-zinc-50 transition-colors disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          New Session
                        </button>
                      </div>
                      <div className="border-t border-zinc-100">
                        {isLoadingSessions && conversationList.length === 0 && (
                          <div className="px-4 py-3 text-[10px] text-zinc-400 text-center">Loading sessions…</div>
                        )}
                        {!isLoadingSessions && conversationList.length === 0 && (
                          <div className="px-4 py-3 text-[10px] text-zinc-400 text-center">No sessions yet</div>
                        )}
                        {conversationList.map((item) => (
                          <div
                            key={item.id}
                            className={`group flex items-center gap-2 px-3 py-2 hover:bg-zinc-50 transition-colors ${conversationRecord?.id === item.id ? 'bg-zinc-100' : ''}`}
                          >
                            {isRenamingSession === item.id ? (
                              <form
                                className="flex-1 flex items-center gap-1"
                                onSubmit={(e) => { e.preventDefault(); void handleRenameSession(item.id, renameText); }}
                              >
                                <input
                                  autoFocus
                                  value={renameText}
                                  onChange={(e) => setRenameText(e.target.value)}
                                  onBlur={() => setIsRenamingSession(null)}
                                  className="flex-1 text-xs border border-zinc-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                                />
                                <button type="submit" className="p-1 text-emerald-600 hover:bg-emerald-50 rounded">
                                  <Check className="w-3 h-3" />
                                </button>
                              </form>
                            ) : confirmDeleteId === item.id ? (
                              <div className="flex-1 flex items-center justify-between">
                                <span className="text-[10px] text-rose-600 font-medium">Delete this session?</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteSession(item.id)}
                                    className="px-2 py-0.5 text-[10px] font-medium text-white bg-rose-500 rounded hover:bg-rose-600"
                                  >
                                    Yes
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-0.5 text-[10px] font-medium text-zinc-500 bg-zinc-100 rounded hover:bg-zinc-200"
                                  >
                                    No
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleSwitchSession(item.id)}
                                  className="flex-1 text-left"
                                >
                                  <div className="text-xs font-medium text-zinc-700 truncate">{item.title ?? 'Untitled'}</div>
                                  <div className="text-[9px] text-zinc-400 mt-0.5">
                                    {item.mode ?? 'interview'} · {item.message_count} msg{item.message_count !== 1 ? 's' : ''}
                                  </div>
                                </button>
                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={() => { setIsRenamingSession(item.id); setRenameText(item.title ?? ''); }}
                                    className="p-1 text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 rounded"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    className="p-1 text-zinc-400 hover:text-rose-500 hover:bg-rose-50 rounded"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-white">
                  {/* Welcome empty state — shown while greeting is loading or before first message */}
                  {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full gap-5 pt-4 pb-8 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-zinc-900 flex items-center justify-center shadow-md">
                        <Sparkles className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-zinc-800">Your AI Journey Partner</p>
                        <p className="text-xs text-zinc-400 mt-1 max-w-[220px]">
                          I read your map, ask the right questions, and help you build faster.
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 w-full max-w-[240px]">
                        {[
                          { icon: '🗺️', label: 'Build or fill the full map' },
                          { icon: '🔍', label: 'Spot gaps & contradictions' },
                          { icon: '✏️', label: 'Refine any stage or lens' },
                          { icon: '💬', label: 'Answer questions about your journey' },
                        ].map((item) => (
                          <div key={item.label} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-zinc-50 border border-zinc-100 text-left">
                            <span className="text-base leading-none">{item.icon}</span>
                            <span className="text-[11px] text-zinc-600 font-medium">{item.label}</span>
                          </div>
                        ))}
                      </div>
                      {isSendingMessage && (
                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                          <div className="flex gap-1">
                            <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce" style={{animationDelay:'0ms'}} />
                            <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce" style={{animationDelay:'150ms'}} />
                            <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce" style={{animationDelay:'300ms'}} />
                          </div>
                          Reading your map…
                        </div>
                      )}
                    </div>
                  )}
                  {messages.map((msg) => (
                    <div key={msg.id} className="space-y-1 group">
                      {/* Build warning message (AMBC-06) */}
                      {msg.isBuildWarning ? (
                        <div className="flex items-start gap-2">
                          <div className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold bg-amber-500 text-white">
                            ⚠
                          </div>
                          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-3">
                            <span>{msg.content}</span>
                            <button
                              type="button"
                              onClick={handleResumeBuild}
                              disabled={isSendingMessage}
                              className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[10px] font-semibold hover:bg-amber-600 disabled:opacity-50 transition-colors"
                            >
                              Resume →
                            </button>
                          </div>
                        </div>
                      ) : (
                      <div className={`flex items-start gap-1 ${msg.role === 'ai' ? 'justify-start' : 'justify-end'}`}>
                        {/* Delete button — left side for expert messages */}
                        {msg.role !== 'ai' && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(msg.id)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity self-center p-1 text-zinc-300 hover:text-rose-400 hover:bg-rose-50 rounded shrink-0"
                            title="Delete message"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <div className={`max-w-[85%] flex gap-2 ${msg.role === 'ai' ? '' : 'flex-row-reverse'}`}>
                          <div className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold ${msg.role === 'ai' ? 'bg-zinc-900 text-white' : 'bg-zinc-200 text-zinc-600'}`}>
                            {msg.role === 'ai' ? 'AI' : 'EX'}
                          </div>
                          <div className={`p-3 rounded-xl text-xs leading-relaxed ${msg.role === 'ai' ? 'bg-zinc-100 text-zinc-800' : 'bg-zinc-900 text-white'}`}>
                            {msg.content}
                          </div>
                        </div>
                        {/* Delete button — right side for AI messages */}
                        {msg.role === 'ai' && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(msg.id)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity self-center p-1 text-zinc-300 hover:text-rose-400 hover:bg-rose-50 rounded shrink-0"
                            title="Delete message"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      )}
                      {/* Transparency layers 1-3 */}
                      {!msg.isBuildWarning && msg.role === 'ai' && msg.activity && (
                        <ActivityPanel
                          msgId={msg.id}
                          activity={msg.activity}
                          isTraceExpanded={
                            expandedPanels[msg.id] === 'trace' ||
                            expandedPanels[msg.id] === 'reasoning'
                          }
                          isReasoningExpanded={expandedPanels[msg.id] === 'reasoning'}
                          onToggleTrace={() =>
                            setExpandedPanels((prev) => ({
                              ...prev,
                              [msg.id]:
                                prev[msg.id] === 'trace' || prev[msg.id] === 'reasoning'
                                  ? null
                                  : 'trace',
                            }))
                          }
                          onToggleReasoning={() =>
                            setExpandedPanels((prev) => ({
                              ...prev,
                              [msg.id]: prev[msg.id] === 'reasoning' ? 'trace' : 'reasoning',
                            }))
                          }
                          showReasoning={smartAiSettings.show_reasoning ?? true}
                        />
                      )}
                      {/* Layer 4: Debug panel — only when ?debug=1 and turn_id available */}
                      {!msg.isBuildWarning && isDebugMode && msg.role === 'ai' && msg.activity?.turnId && journeyMapRecord && (
                        <DebugPanel
                          journeyMapId={journeyMapRecord.id}
                          turnId={msg.activity.turnId}
                          stepLimitWarning={msg.activity.stepLimitWarning ?? false}
                        />
                      )}
                    </div>
                  ))}
                  {/* ARO-05: Build Summary Panel — shown after build completes */}
                  {completedBuildSummary && !isBuildLooping && (
                    <div className="flex items-start gap-2">
                      <div className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold bg-zinc-900 text-white">
                        AI
                      </div>
                      <div className="flex-1 min-w-0">
                        <BuildSummaryPanel phases={completedBuildSummary} />
                      </div>
                    </div>
                  )}
                  {/* Thinking / build-loop indicator — shown while the AI is processing */}
                  {isSendingMessage && (
                    <div className="flex items-start gap-2">
                      <div className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold bg-zinc-900 text-white">
                        AI
                      </div>
                      {isBuildLooping ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-700">
                          <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce [animation-delay:0ms]" />
                          <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce [animation-delay:150ms]" />
                          <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-bounce [animation-delay:300ms]" />
                          <span className="ml-1 font-medium">
                            Building map… {buildLoopProgress}% complete
                            {buildLoopTurnDisplay > 0 && ` · phase ${buildLoopTurnDisplay}/${BUILD_PHASES.length} (${BUILD_PHASES[buildLoopTurnDisplay - 1]?.key ?? ''})`}
                          </span>
                          <span className="ml-auto font-mono text-amber-600">
                            {`${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`}
                          </span>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-zinc-100 flex gap-1 items-center">
                          <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:0ms]" />
                          <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:150ms]" />
                          <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:300ms]" />
                          <span className="ml-2 text-xs text-zinc-400 font-mono">
                            {`${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  {lastUpdateSummaries.length > 0 && (
                    <div className="mx-2 p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1.5">
                      <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Cell updates</div>
                      {lastUpdateSummaries.map((summary, index) => (
                        <div key={index} className="flex items-center gap-2 text-xs">
                          <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${summary.status === 'applied' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <span className="font-medium text-zinc-700">{summary.reference}</span>
                          <span className={`text-[10px] ${summary.status === 'applied' ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {summary.status === 'applied' ? 'applied' : `skipped${summary.reason ? ` · ${summary.reason}` : ''}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="p-4 border-t border-zinc-100 bg-zinc-50/80">
                  <div className="space-y-3">
                    {suggestedPrompts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedPrompts.map(chip => (
                          <button key={chip} onClick={() => setInputText(chip)} className="px-2 py-1 bg-white border border-zinc-200 rounded-full text-[10px] text-zinc-500 hover:border-zinc-400 transition-colors">
                            {chip}
                          </button>
                        ))}
                      </div>
                    )}
                    
                    <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-zinc-900/5 focus-within:border-zinc-400 transition-all shadow-sm">
                      {/* Context Bar */}
                      <div className="px-3 py-2 bg-zinc-50/50 border-b border-zinc-100 flex items-center gap-3 overflow-x-auto no-scrollbar">
                        <div className="flex items-center gap-2 shrink-0">
                          <AtSign className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-600 cursor-pointer" />
                          <Box className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-600 cursor-pointer" />
                          <Bookmark className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-600 cursor-pointer" />
                          <MousePointer2 className="w-3.5 h-3.5 text-zinc-400 hover:text-zinc-600 cursor-pointer" />
                        </div>
                        <div className="h-3 w-px bg-zinc-200 shrink-0" />
                        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-zinc-100 rounded-md shrink-0 border border-zinc-200">
                          <Folder className="w-3 h-3 text-zinc-500" />
                          <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-tighter">emgram1010</span>
                        </div>
                        {selectedCellContext && (
                          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 rounded-md shrink-0 border border-blue-200">
                            <LayoutGrid className="w-3 h-3 text-blue-600" />
                            <span className="text-[9px] font-bold text-blue-700 uppercase tracking-tighter">{selectedCellContext.reference}</span>
                            {selectedCellContext.shorthand && (
                              <span className="text-[9px] font-semibold text-blue-500">{selectedCellContext.shorthand}</span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="px-3 pt-3 flex items-start gap-2">
                        {isQuestionMode && (
                          <div className="flex items-center gap-1.5 px-2 py-1 bg-blue-600 text-white rounded-md shrink-0 shadow-sm">
                            <MessageSquare className="w-3 h-3" />
                            <span className="text-[10px] font-bold whitespace-nowrap">Ask a Question</span>
                          </div>
                        )}
                        <textarea 
                          value={inputText}
                          onChange={(e) => setInputText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void handleSendMessage();
                            }
                          }}
                          placeholder="Type your message..."
                          rows={2}
                          disabled={isSendingMessage}
                          className="w-full bg-transparent border-none p-0 text-xs focus:ring-0 resize-none min-h-[40px] placeholder:text-zinc-400"
                        />
                      </div>
                      
                      <div className="px-3 py-2 flex items-center justify-between bg-zinc-50/50 border-t border-zinc-100">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => setIsQuestionMode(!isQuestionMode)}
                            className={`p-1.5 rounded-md transition-all ${isQuestionMode ? 'bg-blue-100 text-blue-600' : 'hover:bg-zinc-200 text-zinc-400'}`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        
                        <div className="flex items-center gap-1.5">
                          {isSendingMessage ? (
                            <button
                              onClick={handleStopBuild}
                              title="Stop AI"
                              className="p-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all shadow-sm"
                            >
                              <Square className="w-3.5 h-3.5 fill-white" />
                            </button>
                          ) : (
                            <button
                              onClick={() => void handleSendMessage()}
                              disabled={!inputText.trim()}
                              className="p-1.5 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-30 transition-all shadow-sm"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Floating AI Toggle Button */}
              <AnimatePresence>
                {!isChatOpen && !selectedCellId && (
                  <motion.button 
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    onClick={() => setIsChatOpen(true)}
                    className="absolute bottom-6 right-6 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-all z-50 bg-zinc-900 text-white hover:scale-110"
                  >
                    <MessageSquare className="w-6 h-6" />
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-amber-500 border-2 border-white rounded-full animate-pulse" />
                  </motion.button>
                )}
              </AnimatePresence>

              {/* Detail Panel (Docked) */}
              <AnimatePresence>
                {selectedCell && (
                  <motion.div 
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                    className="absolute right-0 top-0 bottom-0 w-80 bg-white border-l border-zinc-200 shadow-2xl z-30 flex flex-col"
                  >
                <div className="h-12 border-b border-zinc-200 flex items-center justify-between px-4 shrink-0">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Cell Detail</span>
                  <button onClick={handleCloseSelectedCell} disabled={isXanoSyncing} className="p-1 hover:bg-zinc-100 rounded text-zinc-400 disabled:cursor-not-allowed disabled:opacity-40">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-2">Context</label>
                    <div className="text-xs font-semibold text-zinc-900">{selectedCellReference ?? `${selectedStageLabel} • ${selectedLensLabel}`}</div>
                    {selectedCellShorthand && (
                      <div className="mt-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400">{selectedCellShorthand}</div>
                    )}
                  </div>

                  {/* ITEM-1 (US-ITEM-1-04) — the Items cell editor replaces every
                      other panel below for a cell on the Items row. Every other
                      block in this panel already returns null for an empty
                      actorType (the Items row's own), so this is the ONLY branch
                      that needs an explicit items-v1 check. */}
                  {selectedCellLens?.templateKey === 'items-v1' && selectedCell && (
                    <ItemsCellEditor
                      ref={itemsCellEditorRef}
                      scalesWith={(selectedCell.actorFields as {scales_with?: string} | null)?.scales_with ?? 'per_order'}
                      lines={((selectedCell.actorFields as {lines?: unknown[]} | null)?.lines ?? []) as never}
                      chosenItems={itemsChosenSet}
                      activeMethods={catalogMethods.map((m) => ({
                        id: m.id,
                        key: m.key,
                        label: m.label,
                        sub_journey_map_id: m.sub_journey_map_id,
                      }))}
                      disabled={selectedCell.isLocked}
                      onSave={(input) => handleSaveItemsCell(selectedCell.journeyCellId as number, input)}
                    />
                  )}

                  {/* COMM-1 story 02 - the Communication cell editor replaces every generic panel for a
                      cell on the Communication row. Rules are edited as a draft and saved through their
                      own endpoint; the generic cell update refuses them (E-COMM-009). */}
                  {selectedCellLens?.templateKey === 'communication-v1' && selectedCell && (
                    <CommunicationCellEditor
                      ref={communicationCellEditorRef}
                      rules={
                        (((selectedCell.actorFields as {rules?: CommRule[]} | null)?.rules ?? []) as CommRule[])
                      }
                      disabled={selectedCell.isLocked}
                      onSave={(rules) => handleSaveCommunicationRules(selectedCell.journeyCellId as number, rules)}
                    />
                  )}

                  {/* Actor context — shown when the parent lens has an actor type */}
                  {!isSystemRow(selectedCellLens?.templateKey) && (() => {
                    const cellLens = selectedCell ? lenses.find((l) => l.id === selectedCell.lensId) : null;
                    if (!cellLens?.actorType) return null;
                    return (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Actor</label>
                          <button
                            type="button"
                            onClick={() => handleEditActorOpen(cellLens)}
                            className="text-[10px] text-zinc-400 hover:text-zinc-800 font-medium transition-colors"
                          >
                            Edit
                          </button>
                        </div>
                        <div className="p-3 bg-zinc-50 border border-zinc-200 rounded space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-900">{cellLens.label}</span>
                            <span className="text-[9px] font-bold uppercase tracking-wider bg-zinc-200 text-zinc-600 px-1.5 py-0.5 rounded">
                              {cellLens.actorType.replace('_', ' ')}
                            </span>
                          </div>
                          {cellLens.personaDescription && (
                            <p className="text-[11px] text-zinc-500 leading-snug">{cellLens.personaDescription}</p>
                          )}
                          {cellLens.primaryGoal && (
                            <p className="text-[11px] text-zinc-600 leading-snug">
                              <span className="font-medium">Goal:</span> {cellLens.primaryGoal}
                            </p>
                          )}
                          {cellLens.standingConstraints && (
                            <p className="text-[11px] text-zinc-600 leading-snug">
                              <span className="font-medium">Constraints:</span> {cellLens.standingConstraints}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* AUTH-1 (US-AUTH-1-02) — Task + Duration are required for any
                      work-doing row; Done when is recommended, not required.
                      Hidden for customer-type (non-work) rows, which only ever
                      show the freeform fields below. */}
                  {selectedCellLens && doesPlannedWork(selectedCellLens.actorType ?? null, selectedCellLens.plannedWorkOverride ?? null) && (
                    <div className="space-y-3 p-3 bg-indigo-50/40 border border-indigo-100 rounded">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <label className="text-[10px] font-medium text-zinc-600">Task</label>
                          <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Required</span>
                        </div>
                        <input
                          type="text"
                          value={(selectedCell.actorFields as Record<string, string | null> | null | undefined)?.task_objective ?? ''}
                          onChange={(e) => updateCellActorField(selectedCell.id, 'task_objective', e.target.value)}
                          disabled={selectedCell.isLocked}
                          placeholder="What does this row do here?"
                          className="w-full p-2 bg-white border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-300 disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <label className="text-[10px] font-medium text-zinc-600">Duration</label>
                          <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider">Required</span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={selectedCell.timeDurationValue ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const num = raw.trim() === '' ? null : Number(raw);
                              // `|| 'minutes'`, not `??`: a never-touched cell's time_duration_unit
                              // comes back as "" (empty string, not null) from the backend's enum
                              // column default — `??` doesn't fall through on "", so the <select>
                              // below would visually show "minutes" (the browser's fallback for an
                              // unmatched value) while actually saving "" and silently failing
                              // readiness's NO_DURATION check.
                              updateCellTimeDuration(selectedCell.id, num === null || isNaN(num) ? null : num, selectedCell.timeDurationUnit || 'minutes');
                            }}
                            disabled={selectedCell.isLocked}
                            placeholder="e.g. 15"
                            className="w-20 p-2 bg-white border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-300 disabled:opacity-50"
                          />
                          <select
                            value={selectedCell.timeDurationUnit || 'minutes'}
                            onChange={(e) => updateCellTimeDuration(selectedCell.id, selectedCell.timeDurationValue ?? null, e.target.value)}
                            disabled={selectedCell.isLocked}
                            className="flex-1 p-2 bg-white border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-300 disabled:opacity-50"
                          >
                            <option value="minutes">minutes</option>
                            <option value="hours">hours</option>
                            <option value="days">days</option>
                            <option value="weeks">weeks</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <label className="text-[10px] font-medium text-zinc-600">Done when</label>
                          <span className="text-[9px] font-medium text-zinc-400 uppercase tracking-wider">Optional</span>
                        </div>
                        <input
                          type="text"
                          value={(selectedCell.actorFields as Record<string, string | null> | null | undefined)?.success_criteria ?? ''}
                          onChange={(e) => updateCellActorField(selectedCell.id, 'success_criteria', e.target.value)}
                          disabled={selectedCell.isLocked}
                          placeholder="How do you know this is done?"
                          className="w-full p-2 bg-white border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-300 disabled:opacity-50"
                        />
                      </div>
                    </div>
                  )}

                  {/* Metrics cell panel — structured scorecard, replaces generic field list */}
                  {METRICS_ACTOR_ENABLED && selectedCellLens?.actorType === 'metrics' && selectedCell.actorFields && isMetricsActorFields(selectedCell.actorFields) && (() => {
                    const mf = selectedCell.actorFields as MetricsActorFields;
                    const healthColor = metricsStageHealth != null ? getMetricColor('stage_health', metricsStageHealth) : null;
                    const healthDotColors: Record<string, string> = {green: '#22c55e', yellow: '#f59e0b', red: '#ef4444'};
                    const dot = (key: string, val: number | null) => (
                      <span style={{display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: healthDotColors[getMetricColor(key, val)], flexShrink: 0}} />
                    );
                    const numericRows: Array<[keyof MetricsActorFields, string, string, string]> = [
                      ['csat_score',          'CSAT Score',           '1–10',    'healthy ≥ 8.0'],
                      ['completion_rate',     'Completion Rate',      '%',       'healthy ≥ 90%'],
                      ['drop_off_rate',       'Drop-off Rate',        '%',       'healthy ≤ 10%'],
                      ['error_rate',          'Error Rate',           '%',       'healthy ≤ 5%'],
                      ['sla_compliance_rate', 'SLA Compliance',       '%',       'healthy ≥ 90%'],
                      ['avg_time_to_complete','Avg Time (min)',        'min',     ''],
                    ];
                    return (
                      <div className="space-y-3">
                        {/* AI Infer button */}
                        <button
                          type="button"
                          disabled={true}
                          title="Available after Epic C — AI integration"
                          className="w-full flex items-center justify-center gap-2 py-2 rounded border border-dashed border-zinc-300 text-[10px] font-semibold text-zinc-400 cursor-not-allowed"
                        >
                          <Sparkles className="w-3 h-3" /> AI Infer from Actors
                        </button>

                        {/* Stage health headline */}
                        <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-between">
                          <div>
                            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-0.5">Stage Health</div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-2xl font-bold text-zinc-900">{metricsStageHealth != null ? metricsStageHealth.toFixed(1) : '—'}</span>
                              <span className="text-xs text-zinc-400">/10</span>
                              {healthColor && <span style={{display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: healthDotColors[healthColor]}} />}
                            </div>
                            <div className="text-[9px] text-zinc-400 mt-0.5">Auto-calculated · override via Stage Health field</div>
                          </div>
                        </div>

                        {/* Numeric metric rows */}
                        <div className="space-y-2">
                          {numericRows.map(([key, label, unit, benchmark]) => {
                            const val = parseMetricValue(mf[key]);
                            return (
                              <div key={key} className="flex items-center gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="text-[10px] font-medium text-zinc-500">{label}</div>
                                  {benchmark && <div className="text-[9px] text-zinc-300">{benchmark}</div>}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <input
                                    type="number"
                                    value={val ?? ''}
                                    onChange={(e) => updateCellMetricField(selectedCell.id, key, e.target.value)}
                                    disabled={selectedCell.isLocked}
                                    placeholder="—"
                                    className="w-16 text-right p-1 bg-white border border-zinc-200 rounded text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                                  />
                                  <span className="text-[9px] text-zinc-400 w-5">{unit}</span>
                                  {dot(key, val)}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Volume / Frequency (text) */}
                        <div>
                          <label className="text-[10px] font-medium text-zinc-500 block mb-1">Volume / Frequency</label>
                          <input
                            type="text"
                            value={mf.volume_frequency ?? ''}
                            onChange={(e) => updateCellActorField(selectedCell.id, 'volume_frequency', e.target.value)}
                            disabled={selectedCell.isLocked}
                            placeholder="e.g. ~300 interactions/day"
                            className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                          />
                        </div>

                        {/* Explicit stage_health override */}
                        <div>
                          <label className="text-[10px] font-medium text-zinc-500 block mb-1">Stage Health Override</label>
                          <input
                            type="number"
                            value={parseMetricValue(mf.stage_health) ?? ''}
                            onChange={(e) => updateCellMetricField(selectedCell.id, 'stage_health', e.target.value)}
                            disabled={selectedCell.isLocked}
                            placeholder="Leave blank to auto-calculate"
                            className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 disabled:opacity-50"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* Structured actor cell fields — rendered when the parent lens has a defined template (non-metrics) */}
                  {(() => {
                    const cellLensForFields = selectedCellLens;
                    if (cellLensForFields?.actorType === 'metrics') return null;
                    const template = cellLensForFields?.actorType
                      ? ACTOR_TEMPLATES.find((t) => t.actorType === cellLensForFields.actorType)
                      : null;
                    if (!template || template.cellFields.length === 0 || !selectedCell.actorFields) return null;
                    return (
                      <div className="space-y-3">
                        <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                          {template.label} Fields
                        </label>
                        {template.cellFields.map((field) => {
                          const rawVal = (selectedCell.actorFields as Record<string, string | null> | null | undefined)?.[field.key];
                          const fieldValue = rawVal ?? '';
                          return (
                            <div key={field.key}>
                              <label className="text-[10px] font-medium text-zinc-500 block mb-1">{field.label}</label>
                              <div className="relative">
                                <textarea
                                  value={fieldValue}
                                  onChange={(e) => updateCellActorField(selectedCell.id, field.key, e.target.value)}
                                  disabled={selectedCell.isLocked}
                                  placeholder={field.placeholder}
                                  rows={2}
                                  className={`w-full p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 resize-none ${selectedCell.isLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                                />
                                {selectedCell.isLocked && (
                                  <div className="absolute inset-0 bg-zinc-50/20 backdrop-blur-[1px] pointer-events-none" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* ITEM-1 — never shown for an Items cell: content is unused dead
                      data there (everything lives in actor_fields), and typing
                      into it would contradict the epic's own goal statement
                      ("never touches a cell's task text"). */}
                  {!isSystemRow(selectedCellLens?.templateKey) && (
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-2">
                      {(() => {
                        const cellLensForNotes = selectedCell ? lenses.find((l) => l.id === selectedCell.lensId) : null;
                        if (!cellLensForNotes?.actorType) return 'Content';
                        const isWorkRole = doesPlannedWork(cellLensForNotes.actorType ?? null, cellLensForNotes.plannedWorkOverride ?? null);
                        return isWorkRole ? 'Notes (optional)' : 'Notes';
                      })()}
                    </label>
                    <div className="relative">
                      <textarea
                        value={selectedCell.content}
                        onChange={(e) => updateCellContent(selectedCell.id, e.target.value)}
                        disabled={selectedCell.isLocked}
                        placeholder="Enter expert knowledge..."
                        className={`w-full h-32 p-3 bg-zinc-50 border border-zinc-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 resize-none ${selectedCell.isLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                      />
                      {selectedCell.isLocked && (
                        <div className="absolute inset-0 bg-zinc-50/20 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
                          <Lock className="w-6 h-6 text-zinc-300" />
                        </div>
                      )}
                    </div>
                  </div>
                  )}

                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-2">Cell Controls</label>
                    <button 
                      onClick={() => toggleCellLock(selectedCell.id)}
                      disabled={isXanoSyncing}
                      className={`w-full flex items-center justify-between p-3 rounded border transition-all ${selectedCell.isLocked ? 'bg-zinc-900 border-zinc-900 text-white' : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'}`}
                    >
                      <div className="flex items-center gap-3">
                        {selectedCell.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                        <span className="text-xs font-medium">{selectedCell.isLocked ? 'Cell Locked' : 'Cell Unlocked'}</span>
                      </div>
                      <div className={`text-[9px] font-bold uppercase tracking-wider ${selectedCell.isLocked ? 'text-zinc-400' : 'text-zinc-400'}`}>
                        {selectedCell.isLocked ? 'AI Cannot Edit' : 'AI Can Edit'}
                      </div>
                    </button>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-2">Verification Status</label>
                    <div className="space-y-2">
                      {[
                        { id: 'confirmed', label: 'Expert Confirmed', icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                        { id: 'draft', label: 'Draft Inference', icon: CircleDashed, color: 'text-amber-600', bg: 'bg-amber-50' },
                        { id: 'open', label: 'Open Question', icon: HelpCircle, color: 'text-zinc-500', bg: 'bg-zinc-100' },
                      ].map(status => (
                        <button 
                          key={status.id}
                          onClick={() => updateCellStatus(selectedCell.id, status.id as CellStatus)}
                          disabled={isXanoSyncing}
                          className={`
                            w-full flex items-center justify-between p-3 rounded border transition-all
                            ${selectedCell.status === status.id 
                              ? `border-${status.id === 'confirmed' ? 'emerald' : status.id === 'draft' ? 'amber' : 'zinc'}-200 ${status.bg}` 
                              : 'border-transparent hover:bg-zinc-50'}
                          `}
                        >
                          <div className="flex items-center gap-3">
                            <status.icon className={`w-4 h-4 ${status.color}`} />
                            <span className="text-xs font-medium text-zinc-700">{status.label}</span>
                          </div>
                          {selectedCell.status === status.id && <div className="w-1.5 h-1.5 rounded-full bg-zinc-900" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* REQ-1 (US-REQ-1-04) — what this step needs: hard (must) or soft (preferred). A draft edit; frozen at Publish version. */}
                {journeyMapRecord?.id != null && (
                  <StepNeeds
                    mapId={Number(journeyMapRecord.id)}
                    cellXanoId={selectedCell.xanoId}
                    lensXanoId={selectedCell.lensXanoId}
                    plannedWork={doesPlannedWork(selectedCellLens?.actorType ?? null, selectedCellLens?.plannedWorkOverride ?? null)}
                    locked={selectedCell.isLocked === true}
                  />
                )}

                {/* ── Link to Map (only when inside an architecture) ──────── */}
                {architectureId && (
                  <div className="px-4 pb-4 space-y-3">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Link to Map</label>

                    {/* The links this cell already has. The form below only ever
                        creates one, so without this a saved link looked unsaved. */}
                    {/* The links this cell already has. LINK-1 story 05: every link, with its label and the target's
                        state, and rename / retype / remove right here. A link an Items cell owns is read-only. */}
                    {mapLinks && (() => {
                      const rows = selectedCell.xanoId != null ? cellLinksFor(mapLinks, selectedCell.xanoId) : [];
                      if (rows.length === 0) return null;
                      return (
                        <ul className="space-y-1.5" data-testid="cell-existing-links">
                          {rows.map((l) => {
                            const rules = panelLinkRules(l, canEditMapLinks);
                            const badge = toBadge(l);
                            const editing = linkEditId === l.link_id;
                            const targetName = l.target_map_title || `map #${l.target_map_id}`;
                            return (
                              <li key={l.link_id} data-testid="cell-link-row" className="rounded border border-zinc-200 bg-zinc-50">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={!rules.canOpen}
                                    onClick={() => navigate(`/maps/${l.target_map_id}?arch=${architectureId}`)}
                                    title={badge.tooltip}
                                    className={`flex-1 min-w-0 text-left text-xs px-2 py-1.5 truncate ${rules.canOpen ? 'hover:bg-zinc-100 text-zinc-700' : 'text-zinc-400 line-through cursor-default'}`}
                                  >
                                    <span className="font-semibold">{badge.icon} {l.label?.trim() ? l.label.trim() : targetName}</span>
                                    {l.label?.trim() && <span className="text-zinc-500"> → {targetName}</span>}
                                    {badge.state === 'archived' && <span className="ml-1 text-[10px] text-amber-700">(archived)</span>}
                                    {badge.state === 'broken' && <span className="ml-1 text-[10px] text-rose-600">(broken link)</span>}
                                  </button>
                                  {rules.canEdit && !editing && (
                                    <button type="button" data-testid="cell-link-edit" onClick={() => startLinkEdit(l)}
                                      className="shrink-0 px-2 py-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800">Edit</button>
                                  )}
                                  {rules.canRemove && !editing && badge.state === 'broken' && (
                                    <button type="button" data-testid="cell-link-remove-broken" onClick={() => setPendingRemoveLink(l)}
                                      className="shrink-0 px-2 py-1 text-[11px] font-medium text-rose-600 hover:text-rose-800">Remove</button>
                                  )}
                                </div>
                                {rules.readOnlyReason && (
                                  <p className="px-2 pb-1.5 text-[10px] text-zinc-500" data-testid="cell-link-readonly">{rules.readOnlyReason}</p>
                                )}
                                {editing && (
                                  <div className="space-y-1.5 border-t border-zinc-200 px-2 py-2" data-testid="cell-link-editor">
                                    <select
                                      value={linkEditType}
                                      onChange={(e) => setLinkEditType(e.target.value as JourneyLinkType)}
                                      className="w-full px-2 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white"
                                    >
                                      <option value="exception">Exception</option>
                                      <option value="anti_journey">Anti-Journey</option>
                                      <option value="sub_journey">Sub-Journey</option>
                                    </select>
                                    <input
                                      value={linkEditLabel}
                                      onChange={(e) => setLinkEditLabel(e.target.value)}
                                      placeholder="Label (optional)"
                                      maxLength={120}
                                      data-testid="cell-link-label"
                                      className="w-full px-2 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white"
                                    />
                                    {linkEditError && (
                                      <p role="alert" data-testid="cell-link-error" className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded px-2 py-1">{linkEditError}</p>
                                    )}
                                    <div className="flex gap-1.5">
                                      <button type="button" data-testid="cell-link-save" disabled={linkEditBusy} onClick={() => void saveLinkEdit()}
                                        className="flex-1 py-1.5 text-xs bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-60">Save</button>
                                      <button type="button" disabled={linkEditBusy} onClick={() => { setLinkEditId(null); setLinkEditError(null); }}
                                        className="flex-1 py-1.5 text-xs bg-white text-zinc-600 border border-zinc-200 rounded-lg font-medium hover:bg-zinc-50">Cancel</button>
                                      <button type="button" data-testid="cell-link-remove" disabled={linkEditBusy} onClick={() => setPendingRemoveLink(l)}
                                        className="flex-1 py-1.5 text-xs bg-rose-50 text-rose-600 border border-rose-200 rounded-lg font-medium hover:bg-rose-100">Remove</button>
                                    </div>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      );
                    })()}
                    {/* Fallback while the fuller link data has not loaded: the older single-line list. */}
                    {!mapLinks && (() => {
                      const existing = liveCellLinks.filter((l) => selectedCell.xanoId != null && l.sourceCellId === selectedCell.xanoId);
                      if (existing.length === 0) return null;
                      const LABELS: Record<string, string> = {exception: 'Exception', anti_journey: 'Anti-Journey', sub_journey: 'Sub-Journey'};
                      return (
                        <ul className="space-y-1" data-testid="cell-existing-links">
                          {existing.map((l) => {
                            const target = siblingMaps.find((m) => m.id === l.targetMapId);
                            return (
                              <li key={`${l.linkType}-${l.targetMapId}`}>
                                <button
                                  type="button"
                                  onClick={() => navigate(`/maps/${l.targetMapId}?arch=${architectureId}`)}
                                  className="w-full text-left text-xs px-2 py-1.5 rounded border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-700"
                                >
                                  <span className="font-semibold">{LABELS[l.linkType] ?? l.linkType}</span> → {target?.title ?? `map #${l.targetMapId}`}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      );
                    })()}

                    {/* Link type */}
                    <div className="flex rounded-lg border border-zinc-200 overflow-hidden">
                      {(['exception', 'anti_journey', 'sub_journey'] as JourneyLinkType[]).map((t) => {
                        const icons = { exception: '⚠', anti_journey: '↩', sub_journey: '⤵' };
                        const labels = { exception: 'Exception', anti_journey: 'Anti-Journey', sub_journey: 'Sub-Journey' };
                        return (
                          <button key={t} onClick={() => { setCellLinkType(t); setCellLinkSuccess(false); }}
                            className={`flex-1 py-1.5 text-[10px] font-medium transition-colors ${cellLinkType === t ? 'bg-indigo-600 text-white' : 'bg-white text-zinc-500 hover:bg-zinc-50'}`}>
                            {icons[t]} {labels[t]}
                          </button>
                        );
                      })}
                    </div>
                    {/* EXC-1 (US-EXC-1-01) — what this link type means, in one line. */}
                    <p className="text-[11px] leading-snug text-zinc-500" data-testid="link-type-help">{LINK_TYPE_HELP[cellLinkType]}</p>

                    {/* Target map dropdown */}
                    <select
                      value={String(cellLinkTargetId)}
                      onChange={(e) => { setCellLinkTargetId(e.target.value === 'new' ? 'new' : Number(e.target.value)); setCellLinkSuccess(false); }}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-300">
                      <option value="">Select target map…</option>
                      {siblingMaps.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                      <option value="new">+ Create new map…</option>
                    </select>

                    {/* New map title (shown when "Create new map" is selected) */}
                    {cellLinkTargetId === 'new' && (
                      <input
                        value={cellLinkNewTitle}
                        onChange={(e) => setCellLinkNewTitle(e.target.value)}
                        placeholder="e.g. Anti-Journey — Driver Can't Find Address"
                        className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                      />
                    )}

                    {/* Error */}
                    {cellLinkError && (
                      <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">{cellLinkError}</p>
                    )}

                    {/* Submit */}
                    {cellLinkSuccess ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-600 font-medium py-1">
                        <span>✓</span> Link created
                      </div>
                    ) : (
                      <button
                        onClick={() => void handleCreateCellLink()}
                        disabled={!cellLinkTargetId || cellLinkCreating}
                        className="w-full py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2">
                        {cellLinkCreating ? (
                          <><span className="animate-spin">↻</span> Creating…</>
                        ) : (
                          <>→ {cellLinkTargetId === 'new' ? 'Create Map & Link' : 'Add Link'}</>
                        )}
                      </button>
                    )}
                  </div>
                )}

                <div className="p-4 border-t border-zinc-100 bg-zinc-50">
                  <button
                    onClick={handleCloseSelectedCell}
                    disabled={isXanoSyncing}
                    className="w-full py-2 bg-zinc-900 text-white rounded text-xs font-semibold hover:bg-zinc-800 transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Save & Close
                  </button>
                </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </>
        )}
      </main>

      {/* Journey Health Widget (US-MET-12/14/19) — right sidebar, always mounted, slides in/out */}
      {METRICS_ACTOR_ENABLED && journeyMapRecord && (
        <JourneyHealthWidget
          journeyMapId={journeyMapRecord.id}
          scorecard={scorecard}
          baseline={scorecardBaseline}
          isOpen={widgetVisible}
          onClose={() => setWidgetVisible(false)}
          onAiNudge={(prompt) => {
            setIsChatMode(true);
            setIsChatOpen(true);
            setInputText(prompt);
          }}
        />
      )}

      {/* Actor Setup Wizard */}
      <ActorSetupWizard
        isOpen={showActorWizard}
        onClose={() => { pendingLensAnchorRef.current = undefined; setShowActorWizard(false); setActorWizardEditTarget(null); }}
        onConfirm={handleActorWizardConfirm}
        existingLens={actorWizardEditTarget}
      />

      {/* ITEM-1 — "Remove row" confirm, same visual language as
          CatalogPage.tsx's ConfirmDialog (never a native window.confirm). */}
      {pendingRemoveItemsRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-900">Remove the Items row?</h3>
            <p className="mt-2 text-sm text-zinc-600">Its rates are lost. Published versions are unaffected.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRemoveItemsRow(false)}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmRemoveItemsRow()}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700"
              >
                Remove row
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LINK-1 story 05 — remove a link: names both maps and says neither is deleted (in-page, never window.confirm). */}
      {pendingRemoveLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" data-testid="remove-link-confirm">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-xl">
            <h3 className="text-sm font-semibold text-zinc-900">Remove this link?</h3>
            <p className="mt-2 text-sm text-zinc-600">{removeConfirmText(journeyMapRecord?.title ?? `Map ${journeyMapRecord?.id ?? ''}`, pendingRemoveLink.target_map_title || `map #${pendingRemoveLink.target_map_id}`)}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingRemoveLink(null)} className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100">Cancel</button>
              <button type="button" data-testid="remove-link-confirm-yes" disabled={linkEditBusy} onClick={() => void confirmRemoveLink()} className="rounded-md bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60">Remove link</button>
            </div>
          </div>
        </div>
      )}

      {/* ITEM-1 — "Choose items" picker */}
      {showItemsPicker && (
        <ItemsPickerModal
          catalogItems={catalogItemTypes}
          chosenItemTypeIds={itemsChosenSet.map((i) => i.item_type_id)}
          onSave={handleSaveItemsPicker}
          onClose={() => setShowItemsPicker(false)}
        />
      )}

      {/* Stage Edit Panel */}
      {editingStageId && (() => {
        const editingStage = stages.find((s) => s.id === editingStageId);
        return editingStage ? (
          <StageEditPanel
            stage={editingStage}
            lenses={lenses}
            cells={cells}
            onSave={(data) => void handleStageDetailsSave(data)}
            onClose={() => setEditingStageId(null)}
            isSaving={isSavingStage}
          />
        ) : null;
      })()}

        </div>
      </div>
      {/* Footer / Legend */}
      <footer className="h-8 border-t border-zinc-200 bg-white flex items-center justify-between px-6 shrink-0 text-[10px] text-zinc-400 font-medium">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            Confirmed
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-amber-500" />
            AI Draft
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-zinc-200" />
            Pending
          </div>
        </div>
        <div>
          Last updated: Today at 04:24 PM • Version 1.0.4
        </div>
      </footer>
    </div>
  );
}

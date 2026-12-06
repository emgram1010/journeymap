import type {ActorFields, ActorType, CellStatus, Lens, MatrixCell, Message, Stage, ToolTraceEntry} from './types';
import type {SelectedCellContext} from './cellIdentifiers';
import {CORRELATION_HEADER, newCorrelationId} from './ops/correlationId';
import type {MapLinksAnswer} from './links/linkBadges';

export type JourneyMapStatus = 'draft' | 'active' | 'archived';
export type ConversationMode = 'interview' | 'chat';

export interface JourneySettings {
  primary_actor?: string | null;
  journey_scope?: string | null;
  start_point?: string | null;
  end_point?: string | null;
  duration?: string | null;
  success_metrics?: string | null;
  key_stakeholders?: string | null;
  dependencies?: string | null;
  pain_points_summary?: string | null;
  opportunities?: string | null;
  version?: string | null;
  // Intelligence Layer — L3 Atomic measurement fields
  measurement_frequency?: number | null;
  measurement_period_label?: string | null;
  // Revenue at Risk fields (TL-4)
  average_deal_value?: number | null;
  miss_rate?: number | null;
  conversion_rate?: number | null;
  // Map Level Taxonomy (LA-4 / TL-4)
  map_level?: 'architecture' | 'actor-journey' | 'atomic' | null;
}

export type InterviewDepth = 'strategic' | 'discovery' | 'rapid_capture';
export type InsightStandard = 'surface' | 'discovery' | 'deep_dive';
export type LensPriority = 'balanced' | 'customer' | 'operations' | 'engineering';

export interface SmartAiSettings {
  interview_depth?: InterviewDepth | null;
  insight_standard?: InsightStandard | null;
  lens_priority?: LensPriority | null;
  emotional_mapping?: boolean | null;
  business_impact_framing?: boolean | null;
  auto_confirm_writes?: boolean | null;
  show_reasoning?: boolean | null;
}

export const SMART_AI_DEFAULTS: Required<SmartAiSettings> = {
  interview_depth: 'discovery',
  insight_standard: 'discovery',
  lens_priority: 'balanced',
  emotional_mapping: false,
  business_impact_framing: false,
  auto_confirm_writes: false,
  show_reasoning: true,
};

export interface XanoJourneyMap extends JourneySettings {
  id: number;
  created_at: number | string;
  updated_at?: string;
  title: string;
  status: JourneyMapStatus;
  owner_user?: number | null;
  account_id?: number | null;
  last_interaction_at?: string | null;
  settings?: Record<string, unknown> | null;
  smart_ai_settings?: SmartAiSettings | null;
  // Non-null when this map belongs to a Journey Architecture.
  journey_architecture?: number | null;
  // Non-null when this map was cloned from another map.
  cloned_from_map_id?: number | null;
  // Intelligence Layer taxonomy level. Must stay identical to
  // JourneySettings['map_level'] — this interface extends it, and widening
  // the type here to plain `string` made the extends relationship invalid.
  map_level?: 'architecture' | 'actor-journey' | 'atomic' | null;
  intent?: string | null;
  // FK to parent L1/L2 map (TL-3)
  parent_map_id?: number | null;
  /**
   * GAP-FIX W7 — the map's latest published version number, or null if
   * it has never been published. Added to `GET /journey_map` itself so
   * a picker can tell which maps a plan will actually accept, instead
   * of offering all of them and letting the server refuse.
   */
  published_version_no?: number | null;
  last_published_at?: number | string | null;
}

// Lightweight scenario record returned by GET /journey_architecture/{id}/scenarios.
export interface XanoScenario {
  id: number;
  title: string;
  owner_name: string;
  created_at: number | string;
  updated_at: string | null;
  cloned_from_map_id: number | null;
}

export interface XanoJourneyStage {
  id: number;
  journey_map: number;
  key?: string | null;
  label: string;
  display_order?: number | null;
  stage_goal?: string | null;
  primary_actor_lens?: string | null;
  /** STAGE-1 (US-STAGE-1-01/03) — the validated reference; always the CURRENT owner, even on a PATCH that didn't touch it. */
  owner_lens_id?: number | null;
}

export interface XanoJourneyLens {
  id: number;
  journey_map: number;
  key?: string | null;
  label: string;
  display_order?: number | null;
  // Actor identity fields
  actor_type?: string | null;
  template_key?: string | null;
  role_prompt?: string | null;
  persona_description?: string | null;
  primary_goal?: string | null;
  standing_constraints?: string | null;
  // Intelligence Layer — Ring 2 cost rate fields (LA-2)
  cost_rate_value?: number | null;
  cost_rate_unit?: string | null;
}

export interface XanoJourneyCell {
  id: number;
  created_at?: number | string | null;
  updated_at?: string | null;
  journey_map: number;
  stage: number;
  lens: number;
  content?: string | null;
  status?: CellStatus | null;
  is_locked?: boolean | null;
  change_source?: string | null;
  last_updated_at?: string | null;
  journey_map_updated_at?: string | null;
  actor_fields?: Record<string, unknown> | null;
  // Ring 2 time duration
  time_duration_value?: number | null;
  time_duration_unit?: string | null;
  // Plan vs Actual (TL-6)
  planned_duration?: number | null;
  actual_duration?: number | null;
}

export interface XanoAgentConversation {
  id: number;
  journey_map?: number | null;
  title?: string | null;
  mode?: ConversationMode | null;
  last_message_at?: string | null;
}

export interface XanoAgentMessage {
  id: number;
  conversation: number;
  role?: 'system' | 'user' | 'assistant' | 'tool' | null;
  mode?: ConversationMode | null;
  content?: unknown;
  created_at?: number | string | null;
}

export interface PersistedJourneyCellUpdate {
  journeyCellId: number;
  journeyMapId?: number | null;
  stageId?: number | null;
  stageKey?: string | null;
  stageLabel?: string | null;
  lensId?: number | null;
  lensKey?: string | null;
  lensLabel?: string | null;
  content: string;
  status: CellStatus;
  changeSource?: string | null;
  isLocked: boolean;
  updatedAt?: string | null;
  lastUpdatedAt?: string | null;
  skipped: boolean;
  skipReason?: string | null;
}

export interface HydratedJourneyMapBundle {
  journeyMap: XanoJourneyMap;
  stages: Stage[];
  lenses: Lens[];
  cells: MatrixCell[];
  conversation: XanoAgentConversation | null;
  messages: Message[];
  source: 'business' | 'crud';
  hasHydratedMatrix: boolean;
}

export interface PersistedConversationThread {
  conversation: XanoAgentConversation | null;
  messages: Message[];
  proposedUpdates: PersistedJourneyCellUpdate[];
  appliedUpdates: PersistedJourneyCellUpdate[];
  skippedUpdates: PersistedJourneyCellUpdate[];
  journeyMapUpdatedAt?: string | null;
}

type CreateDraftJourneyMapInput = {
  title?: string;
  status?: JourneyMapStatus;
  settings?: Record<string, unknown>;
  // owner_user is derived from the auth token on the backend — not sent from the client
  account_id?: number;
  // When provided the map is grouped under this architecture and inherits its ownership
  journey_architecture_id?: number;
  map_level?: string;
  intent?: string;
};

type SendJourneyMapMessageInput = {
  journeyMapId: number;
  conversationId?: number | null;
  content: string;
  mode: ConversationMode;
  assistantReply?: string;
  selectedCell?: SelectedCellContext | null;
};

type RenameJourneyStageInput = {
  journeyStageId: number;
  label: string;
};

type RenameJourneyLensInput = {
  journeyLensId: number;
  label: string;
};

type AddJourneyStageInput = {
  journeyMapId: number;
  label?: string;
  /** ORD-1 — insert after this stage id; 0 = insert first; omit = append. */
  afterStageId?: number;
};

type RemoveJourneyStageInput = {
  journeyStageId: number;
};

type AddJourneyLensInput = {
  journeyMapId: number;
  label?: string;
  actorType?: ActorType;
  templateKey?: string;
  rolePrompt?: string;
  personaDescription?: string;
  primaryGoal?: string;
  standingConstraints?: string;
  /** ORD-1 — insert after this lens id; 0 = insert first; omit = append. */
  afterLensId?: number;
};

type UpdateLensActorFieldsInput = {
  journeyLensId: number;
  label?: string;
  actorType?: ActorType;
  templateKey?: string;
  rolePrompt?: string;
  personaDescription?: string;
  primaryGoal?: string;
  standingConstraints?: string;
  costRateValue?: number | null;
  costRateUnit?: string | null;
};

type RemoveJourneyLensInput = {
  journeyLensId: number;
};

type UpdateJourneyCellInput = {
  journeyCellId: number;
  content?: string;
  status?: CellStatus;
  isLocked?: boolean;
  /** Structured actor-specific fields — only sent when explicitly changed. */
  actorFields?: ActorFields | null;
  timeDurationValue?: number | null;
  timeDurationUnit?: string | null;
  plannedDuration?: number | null;
  actualDuration?: number | null;
};

type BusinessBundleResponse = {
  journey_map?: XanoJourneyMap;
  journeyMap?: XanoJourneyMap;
  map?: XanoJourneyMap;
  stages?: XanoJourneyStage[];
  lenses?: XanoJourneyLens[];
  cells?: XanoJourneyCell[];
  conversation?: XanoAgentConversation | null;
  messages?: XanoAgentMessage[];
  conversation_messages?: XanoAgentMessage[];
};

type ConversationThreadResponse = {
  conversation?: XanoAgentConversation | null;
  messages?: XanoAgentMessage[];
  proposed_updates?: unknown[];
  applied_updates?: unknown[];
  skipped_updates?: unknown[];
  journey_map_updated_at?: string | null;
};

export interface AiCellUpdate {
  cell_id: number;
  stage_id: number;
  lens_id: number;
  content?: string | null;
  actor_fields?: Record<string, string | null> | null;
  status?: string | null;
  change_source?: string | null;
  is_locked?: boolean | null;
}

export interface AiToolTraceEntry {
  tool_name: string;
  tool_category: 'read' | 'write' | 'status' | 'structure';
  input_summary: string;
  output_summary: string;
  execution_order: number;
}

export interface AiStructuralChanges {
  stages_changed: boolean;
  lenses_changed: boolean;
  current_stages?: XanoJourneyStage[];
  current_lenses?: XanoJourneyLens[];
}

export interface AiSkippedUpdate {
  tool_name: string;
  target: string;
  skip_reason: string;
}

export interface AiMessageResponse {
  reply: string;
  cell_updates: AiCellUpdate[];
  skipped_updates?: AiSkippedUpdate[];
  suggested_prompts?: string[];
  structural_changes: AiStructuralChanges;
  progress: {
    total_cells: number;
    filled_cells: number;
    percentage: number;
  };
  conversation: XanoAgentConversation | null;
  messages: XanoAgentMessage[];
  tool_trace?: AiToolTraceEntry[];
  thinking?: string | null;
  turn_log?: {
    turn_id?: string | null;
    tool_count?: number | null;
    status?: string | null;
    error_message?: string | null;
  } | null;
}

export interface ToolLogEntry {
  id: number;
  tool_name: string;
  tool_category: 'read' | 'write' | 'status' | 'structure';
  input_summary: string;
  output_summary: string;
  execution_order: number;
  created_at?: string | null;
}

export interface ToolLogsResponse {
  journey_map_id: number;
  turn_id: string;
  count: number;
  tool_calls: ToolLogEntry[];
}

export interface ConversationListItem {
  id: number;
  journey_map: number;
  title: string | null;
  mode: ConversationMode | null;
  last_message_at: string | null;
  created_at: number | string | null;
  message_count: number;
}

export interface ConversationWithMessages {
  conversation: XanoAgentConversation;
  messages: Message[];
}

export interface PersistedAiConversationThread {
  reply: string;
  cellUpdates: AiCellUpdate[];
  skippedUpdates: AiSkippedUpdate[];
  suggestedPrompts: string[];
  structuralChanges: AiStructuralChanges;
  progress: {
    totalCells: number;
    filledCells: number;
    percentage: number;
  };
  conversation: XanoAgentConversation | null;
  messages: Message[];
  toolTrace: ToolTraceEntry[];
  thinking: string | null;
  /** Debug: turn_id for fetching per-tool logs via /tool-logs endpoint */
  turnId: string | null;
  /** Debug: true when tool_count >= 18 (step limit warning) */
  stepLimitWarning: boolean;
}

export type SelectedCellPayload = {
  journey_map_id?: number;
  stage_id?: number;
  stage_key: string;
  stage_label: string;
  lens_id?: number;
  lens_key: string;
  lens_label: string;
  reference: string;
  shorthand?: string;
  journey_cell_id?: number;
};

export const buildSelectedCellPayload = (selectedCell?: SelectedCellContext | null): SelectedCellPayload | null => {
  if (!selectedCell) {
    return null;
  }

  const payload: SelectedCellPayload = {
    stage_key: selectedCell.stageKey,
    stage_label: selectedCell.stageLabel,
    lens_key: selectedCell.lensKey,
    lens_label: selectedCell.lensLabel,
    reference: selectedCell.reference,
  };

  if (typeof selectedCell.journeyMapId === 'number' && Number.isFinite(selectedCell.journeyMapId)) {
    payload.journey_map_id = selectedCell.journeyMapId;
  }

  if (typeof selectedCell.journeyCellId === 'number' && Number.isFinite(selectedCell.journeyCellId)) {
    payload.journey_cell_id = selectedCell.journeyCellId;
  }

  if (typeof selectedCell.stageId === 'number' && Number.isFinite(selectedCell.stageId)) {
    payload.stage_id = selectedCell.stageId;
  }

  if (typeof selectedCell.lensId === 'number' && Number.isFinite(selectedCell.lensId)) {
    payload.lens_id = selectedCell.lensId;
  }

  if (selectedCell.shorthand) {
    payload.shorthand = selectedCell.shorthand;
  }

  return payload;
};

export interface ParentJourneyContext {
  link_type: JourneyLinkType;
  parent_map_id: number;
  parent_map_title: string;
  source_cell_id: number;
  source_stage_label: string;
  source_lens_label: string;
  trigger_content: string | null;
}

type SendAiMessageInput = {
  journeyMapId: number;
  conversationId?: number | null;
  content: string;
  mode: ConversationMode;
  selectedCell?: SelectedCellPayload | null;
  journeySettings?: JourneySettings | null;
  parentContext?: ParentJourneyContext | null;
  signal?: AbortSignal;
  builderMode?: boolean;
  specialistActorKey?: string | null;
  consortiumActorKeys?: string[] | null;
};

const DEFAULT_XANO_BASE_URL = 'https://xdjc-i7zz-jhm2.n7e.xano.io/api:ER4MRRWZ';
const DEFAULT_XANO_CREATE_DRAFT_PATH = '/journey_map/create_draft';
const DEFAULT_XANO_LOAD_MAP_PATH = '/journey_map/load_bundle/:journeyMapId';
const DEFAULT_XANO_MESSAGE_PATH = '/journey_map/:journeyMapId/message';
const DEFAULT_XANO_UPDATE_CELL_PATH = '/journey_cell/update/:journeyCellId';
const DEFAULT_XANO_RENAME_STAGE_PATH = '/journey_stage/rename/:journeyStageId';
const DEFAULT_XANO_RENAME_LENS_PATH = '/journey_lens/rename/:journeyLensId';
const DEFAULT_XANO_ADD_STAGE_PATH = '/journey_stage/add/:journeyMapId';
const DEFAULT_XANO_REMOVE_STAGE_PATH = '/journey_stage/remove/:journeyStageId';
const DEFAULT_XANO_ADD_LENS_PATH = '/journey_lens/add/:journeyMapId';
const DEFAULT_XANO_REMOVE_LENS_PATH = '/journey_lens/remove/:journeyLensId';
const DEFAULT_XANO_AI_MESSAGE_PATH = '/journey_map/:journeyMapId/ai_message';
const DEFAULT_XANO_JOURNEY_SETTINGS_PATH = '/journey_map/settings/:journeyMapId';
const DEFAULT_XANO_SMART_AI_SETTINGS_PATH = '/journey_map/smart_ai_settings/:journeyMapId';
const DEFAULT_XANO_LENS_ACTOR_FIELDS_PATH = '/journey_lens/actor_fields/:journeyLensId';
const DEFAULT_XANO_UPDATE_STAGE_PATH = '/journey_stage/update/:journeyStageId';
const DEFAULT_XANO_LENS_PLANNED_WORK_PATH = '/journey_lens/planned_work/:journeyLensId';

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

const normalizeOptionalPath = (value?: string | null) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

const normalizeCellStatus = (value?: string | null): CellStatus => {
  if (value === 'confirmed' || value === 'draft' || value === 'open') {
    return value;
  }
  return 'open';
};

const normalizeConversationMode = (value?: string | null): ConversationMode => (value === 'chat' ? 'chat' : 'interview');

const toEpoch = (value?: number | string | null) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const numericValue = Number(value);
    if (Number.isFinite(numericValue) && value.trim() !== '') {
      return numericValue;
    }

    const parsedDate = Date.parse(value);
    if (!Number.isNaN(parsedDate)) {
      return parsedDate;
    }
  }

  return 0;
};

const extractTextFromMessageContent = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => extractTextFromMessageContent(entry))
      .filter((entry) => entry.length > 0)
      .join('\n')
      .trim();
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const directText = typeof record.text === 'string' ? record.text : '';
    const nestedText = extractTextFromMessageContent(record.content);
    return [directText, nestedText].filter((entry) => entry.length > 0).join('\n').trim();
  }

  return '';
};

const normalizeMessageRole = (value?: string | null): Message['role'] => (value === 'user' ? 'expert' : 'ai');

const normalizeRecordKey = (value: string | null | undefined, fallbackId: number, prefix: 'stage' | 'lens') => {
  const trimmed = value?.trim();
  return trimmed || `${prefix}-${fallbackId}`;
};

const sortByDisplayOrder = <T extends {display_order?: number | null; id: number}>(records: T[]) =>
  [...records].sort((left, right) => (left.display_order ?? 0) - (right.display_order ?? 0) || left.id - right.id);

export const getXanoBaseUrl = () => {
  const configuredBaseUrl = import.meta.env.VITE_XANO_BASE_URL?.trim();
  return trimTrailingSlash(configuredBaseUrl || DEFAULT_XANO_BASE_URL);
};

export const getXanoCreateDraftPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_CREATE_DRAFT_PATH) ?? DEFAULT_XANO_CREATE_DRAFT_PATH;

export const getXanoLoadMapPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_LOAD_MAP_PATH) ?? DEFAULT_XANO_LOAD_MAP_PATH;

export const getXanoMessagePath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_MESSAGE_PATH) ?? DEFAULT_XANO_MESSAGE_PATH;

export const getXanoUpdateCellPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_UPDATE_CELL_PATH) ?? DEFAULT_XANO_UPDATE_CELL_PATH;

export const getXanoRenameStagePath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_RENAME_STAGE_PATH) ?? DEFAULT_XANO_RENAME_STAGE_PATH;

export const getXanoRenameLensPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_RENAME_LENS_PATH) ?? DEFAULT_XANO_RENAME_LENS_PATH;

export const getXanoAddStagePath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_ADD_STAGE_PATH) ?? DEFAULT_XANO_ADD_STAGE_PATH;

export const getXanoRemoveStagePath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_REMOVE_STAGE_PATH) ?? DEFAULT_XANO_REMOVE_STAGE_PATH;

export const getXanoAddLensPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_ADD_LENS_PATH) ?? DEFAULT_XANO_ADD_LENS_PATH;

export const getXanoRemoveLensPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_REMOVE_LENS_PATH) ?? DEFAULT_XANO_REMOVE_LENS_PATH;

export const getXanoAiMessagePath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_AI_MESSAGE_PATH) ?? DEFAULT_XANO_AI_MESSAGE_PATH;

export const getXanoJourneySettingsPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_JOURNEY_SETTINGS_PATH) ?? DEFAULT_XANO_JOURNEY_SETTINGS_PATH;

export const getXanoSmartAiSettingsPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_SMART_AI_SETTINGS_PATH) ?? DEFAULT_XANO_SMART_AI_SETTINGS_PATH;

export const getXanoLensActorFieldsPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_LENS_ACTOR_FIELDS_PATH) ?? DEFAULT_XANO_LENS_ACTOR_FIELDS_PATH;

export const getXanoLensPlannedWorkPath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_LENS_PLANNED_WORK_PATH) ?? DEFAULT_XANO_LENS_PLANNED_WORK_PATH;
export const getXanoUpdateStagePath = () => normalizeOptionalPath(import.meta.env.VITE_XANO_UPDATE_STAGE_PATH) ?? DEFAULT_XANO_UPDATE_STAGE_PATH;

// ── Auth API group ──────────────────────────────────────────────────────────
const DEFAULT_XANO_AUTH_BASE_URL = 'https://xdjc-i7zz-jhm2.n7e.xano.io/api:RPonubWS';
export const getXanoAuthBaseUrl = () => trimTrailingSlash(import.meta.env.VITE_XANO_AUTH_BASE_URL?.trim() || DEFAULT_XANO_AUTH_BASE_URL);
export const getAuthToken = () => (typeof localStorage !== 'undefined' ? localStorage.getItem('authToken') : null);

// ── Ops API group ────────────────────────────────────────────────────────────
// FOUND 2026-10-15, while verifying APP-1 over a real browser: every `/ops/*`
// call in this file (getOpsHealth, getOpsIssues, getOpsBundle) AND
// `ops/logEvent.ts`'s `defaultSend` were calling the plain `xanoRequest`,
// which targets `getXanoBaseUrl()` — the JOURNEY-MAP group. The ops/*
// endpoints were pushed to their OWN group ("Ops", canonical `-2MhtESP`,
// requiring the `:v1` suffix — confirmed from that group's own OpenAPI
// spec). Every one of these calls has therefore been hitting a 404 in a
// real browser since OBS-1 was built: the Health page has never loaded
// real data, and no client-side event has ever reached `event_log`,
// independent of (and in addition to) the already-documented `xanoRequest`
// export bug. See learning-fixes.md for the full write-up, including a
// SECOND, separate defect this did not mask: `apis/ops/1_ops_event_POST.xs`
// itself 403s with "Not supported. Please upgrade your Xano instance." —
// this Xano plan does not support the `redis.*` filters that endpoint's
// rate limit and de-dup are built on. Fixing THIS base-URL mismatch alone
// is not enough to make events land; that second issue is a platform
// capability question, left for the founder, not fixed here.
const DEFAULT_XANO_OPS_BASE_URL = 'https://xdjc-i7zz-jhm2.n7e.xano.io/api:-2MhtESP:v1';
export const getXanoOpsBaseUrl = () => trimTrailingSlash(import.meta.env.VITE_XANO_OPS_BASE_URL?.trim() || DEFAULT_XANO_OPS_BASE_URL);

// CAT-1 (phase-6) — the catalog group (item-type/method) lives in its OWN
// API group, same reason Ops needed its own base URL: a single app-wide
// base URL would silently 404 every call (CLAUDE.md, APP-1's learning).
// Canonical confirmed live via getApiGroupSwagger after the CAT-1 push
// (2026-10-24): Xano assigns its own canonical regardless of what the
// createApiGroup call requests, so this is NOT "catalog" as named locally.
const DEFAULT_XANO_CATALOG_BASE_URL = 'https://xdjc-i7zz-jhm2.n7e.xano.io/api:FB308vAe';
export const getXanoCatalogBaseUrl = () => trimTrailingSlash(import.meta.env.VITE_XANO_CATALOG_BASE_URL?.trim() || DEFAULT_XANO_CATALOG_BASE_URL);

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Record<string, unknown>;
  signal?: AbortSignal;
  /** Overrides which API group's base URL this call targets. Defaults to the journey-map group. */
  baseUrl?: string;
};

/**
 * The clean sentence out of a Xano error body, if there is one.
 * Mirrors `performApi.ts`'s own extractor — the planner client has
 * done this since APP-1; this is the journey-map side catching up.
 */
function extractServerMessage(responseText: string): string | null {
  if (!responseText) return null;
  try {
    const parsed = JSON.parse(responseText) as {message?: unknown};
    return typeof parsed.message === 'string' && parsed.message.trim() !== '' ? parsed.message : null;
  } catch {
    return null;
  }
}

/**
 * What to show a person when a request fails: the server's own words
 * if it gave any, otherwise the caller's fallback. Never the raw
 * technical string.
 */
export function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof XanoHttpError && error.serverMessage) return error.serverMessage;
  return fallback;
}

export class XanoHttpError extends Error {
  status: number;
  /**
   * OBS-1 (US-OBS-1-12): the correlation id generated for this request.
   * Shown to the user as "Reference" so they can quote it. Until VAL-1's
   * standard error envelope exists, this is the id WE sent, not one the
   * server echoed back — still useful for finding the request on the
   * Health page's timeline by its own generated id.
   */
  reference: string;

  /**
   * The server's OWN sentence, pulled out of the JSON body.
   *
   * `message` stays the full technical string (`Xano DELETE /x failed
   * (400): {...}`) because existing callers log it and a diagnostic
   * needs the method, path and status. But that string is useless to
   * a person, and the endpoints in this project already write a
   * friendly, actionable sentence into the body — "The plan 'Test QA'
   * uses this map. Remove it there first. (E-DEL-001)". Until now the
   * journey-map client threw that away, so every caller either showed
   * the blob or replaced it with a vague fallback of its own.
   *
   * Null when the body is not JSON or carries no `message`.
   */
  serverMessage: string | null;

  constructor(status: number, message: string, reference: string, serverMessage: string | null = null) {
    super(message);
    this.serverMessage = serverMessage;
    this.status = status;
    this.reference = reference;
    this.name = 'XanoHttpError';
  }
}

// Exported for ops/logEvent.ts, which lazily imports it to avoid a circular
// dependency. It was NOT exported before, so that import resolved to
// undefined and every client-side event send threw — OBS-1's browser event
// pipeline had never delivered anything, and `failure` events were piling up
// in the localStorage offline buffer with no way to drain. Invisible until
// the truncated e2e spec stopped blocking the type-check.
export async function xanoRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {method = 'GET', body, signal, baseUrl} = options;
  const token = getAuthToken();
  const correlationId = newCorrelationId();
  const headers: Record<string, string> = {Accept: 'application/json', [CORRELATION_HEADER]: correlationId};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl ?? getXanoBaseUrl()}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new XanoHttpError(
      response.status,
      `Xano ${method} ${path} failed (${response.status}): ${responseText || response.statusText}`,
      correlationId,
      extractServerMessage(responseText),
    );
  }

  return responseText ? (JSON.parse(responseText) as T) : (undefined as T);
}

async function authXanoRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {method = 'GET', body} = options;
  const token = getAuthToken();
  // Auth failures are exactly what a user reports ("I can't sign in"), so they
  // carry a correlation id like every other request. This was previously
  // omitted, which also made the throw below a type error — invisible until
  // the truncated e2e spec stopped blocking the type-check.
  const correlationId = newCorrelationId();
  const headers: Record<string, string> = {Accept: 'application/json', [CORRELATION_HEADER]: correlationId};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${getXanoAuthBaseUrl()}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new XanoHttpError(
      response.status,
      `Auth ${method} ${path} failed (${response.status}): ${responseText || response.statusText}`,
      correlationId,
      extractServerMessage(responseText),
    );
  }

  return responseText ? (JSON.parse(responseText) as T) : (undefined as T);
}

const listJourneyStages = () => xanoRequest<XanoJourneyStage[]>('/journey_stage');

const listJourneyLenses = () => xanoRequest<XanoJourneyLens[]>('/journey_lens');

const listJourneyCells = () => xanoRequest<XanoJourneyCell[]>('/journey_cell');

const createJourneyMap = (input: CreateDraftJourneyMapInput) =>
  xanoRequest<XanoJourneyMap>('/journey_map', {method: 'POST', body: input});

const buildHydratedConversationMessages = (messageRecords: XanoAgentMessage[]): Message[] =>
  [...messageRecords]
    .sort((left, right) => toEpoch(left.created_at) - toEpoch(right.created_at) || left.id - right.id)
    .map((message) => ({
      id: String(message.id),
      role: normalizeMessageRole(message.role),
      content: extractTextFromMessageContent(message.content),
      timestamp: new Date(toEpoch(message.created_at) || Date.now()),
    }));

const buildHydratedJourneyMapBundle = (
  journeyMap: XanoJourneyMap,
  stageRecords: XanoJourneyStage[],
  lensRecords: XanoJourneyLens[],
  cellRecords: XanoJourneyCell[],
  source: 'business' | 'crud',
  conversation: XanoAgentConversation | null = null,
  messageRecords: XanoAgentMessage[] = [],
): HydratedJourneyMapBundle => {
  const sortedStages = sortByDisplayOrder(stageRecords);
  const sortedLenses = sortByDisplayOrder(lensRecords);

  const stageKeyById = new Map(sortedStages.map((stage) => [stage.id, normalizeRecordKey(stage.key, stage.id, 'stage')]));
  const lensKeyById = new Map(sortedLenses.map((lens) => [lens.id, normalizeRecordKey(lens.key, lens.id, 'lens')]));

  return {
    journeyMap,
    conversation,
    messages: buildHydratedConversationMessages(messageRecords),
    source,
    hasHydratedMatrix: sortedStages.length > 0 && sortedLenses.length > 0,
    stages: sortedStages.map((stage) => ({
      id: stageKeyById.get(stage.id)!,
      key: stageKeyById.get(stage.id)!,
      xanoId: stage.id,
      displayOrder: stage.display_order ?? undefined,
      label: stage.label,
      stageGoal: stage.stage_goal ?? undefined,
      primaryActorLens: stage.primary_actor_lens ?? undefined,
      // Defensive passthrough only — the plain stage list/bundle endpoints
      // don't actually join journey_stage_owner, so this is always null from
      // here today. The real source is the dedicated journey_stage_owner
      // fetch in App.tsx (listJourneyStageOwners), which overwrites this.
      ownerLensId: stage.owner_lens_id ?? null,
    })),
    lenses: sortedLenses.map((lens) => ({
      id: lensKeyById.get(lens.id)!,
      key: lensKeyById.get(lens.id)!,
      xanoId: lens.id,
      displayOrder: lens.display_order ?? undefined,
      label: lens.label,
      actorType: (lens.actor_type ?? undefined) as ActorType | undefined,
      templateKey: lens.template_key ?? undefined,
      rolePrompt: lens.role_prompt ?? undefined,
      personaDescription: lens.persona_description ?? undefined,
      primaryGoal: lens.primary_goal ?? undefined,
      standingConstraints: lens.standing_constraints ?? undefined,
      costRateValue: lens.cost_rate_value ?? null,
      costRateUnit: lens.cost_rate_unit ?? null,
    })),
    cells: cellRecords
      .filter((cell) => stageKeyById.has(cell.stage) && lensKeyById.has(cell.lens))
      .map((cell) => ({
        id: String(cell.id),
        xanoId: cell.id,
        journeyCellId: cell.id,
        journeyMapId: cell.journey_map,
        stageId: stageKeyById.get(cell.stage)!,
        stageKey: stageKeyById.get(cell.stage)!,
        stageXanoId: cell.stage,
        lensId: lensKeyById.get(cell.lens)!,
        lensKey: lensKeyById.get(cell.lens)!,
        lensXanoId: cell.lens,
        content: cell.content ?? '',
        status: normalizeCellStatus(cell.status),
        isLocked: Boolean(cell.is_locked),
        lastUpdated: cell.last_updated_at ? new Date(cell.last_updated_at) : undefined,
        actorFields: (cell.actor_fields ?? null) as ActorFields | null,
        timeDurationValue: cell.time_duration_value ?? null,
        timeDurationUnit: cell.time_duration_unit ?? null,
        plannedDuration: cell.planned_duration ?? null,
        actualDuration: cell.actual_duration ?? null,
      })),
  };
};

const buildParameterizedPath = (templatePath: string, replacements: Record<string, number>) => {
  let resolvedPath = templatePath;
  let hasReplacement = false;

  Object.entries(replacements).forEach(([key, value]) => {
    const colonToken = `:${key}`;
    const braceToken = `{${key}}`;

    if (resolvedPath.includes(colonToken)) {
      resolvedPath = resolvedPath.replace(colonToken, String(value));
      hasReplacement = true;
    }

    if (resolvedPath.includes(braceToken)) {
      resolvedPath = resolvedPath.replace(braceToken, String(value));
      hasReplacement = true;
    }
  });

  if (hasReplacement) {
    return resolvedPath;
  }

  const fallbackValue = Object.values(replacements)[0];
  return `${templatePath}/${fallbackValue}`;
};

const buildJourneyMapPath = (templatePath: string, journeyMapId: number) => buildParameterizedPath(templatePath, {journeyMapId});

const coerceJourneyMap = (value: unknown): XanoJourneyMap | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<XanoJourneyMap>;
  if (typeof candidate.id !== 'number' || typeof candidate.title !== 'string') {
    return null;
  }

  return candidate as XanoJourneyMap;
};

const coerceConversation = (value: unknown): XanoAgentConversation | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<XanoAgentConversation>;
  if (typeof candidate.id !== 'number') {
    return null;
  }

  return {
    ...candidate,
    mode: normalizeConversationMode(candidate.mode),
  } as XanoAgentConversation;
};

const coercePersistedJourneyCellUpdate = (value: unknown): PersistedJourneyCellUpdate | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const journeyCellId =
    typeof candidate.journey_cell_id === 'number'
      ? candidate.journey_cell_id
      : typeof candidate.id === 'number'
        ? candidate.id
        : null;

  if (journeyCellId === null) {
    return null;
  }

  return {
    journeyCellId,
    journeyMapId: typeof candidate.journey_map_id === 'number' ? candidate.journey_map_id : null,
    stageId: typeof candidate.stage_id === 'number' ? candidate.stage_id : null,
    stageKey: typeof candidate.stage_key === 'string' ? candidate.stage_key : null,
    stageLabel: typeof candidate.stage_label === 'string' ? candidate.stage_label : null,
    lensId: typeof candidate.lens_id === 'number' ? candidate.lens_id : null,
    lensKey: typeof candidate.lens_key === 'string' ? candidate.lens_key : null,
    lensLabel: typeof candidate.lens_label === 'string' ? candidate.lens_label : null,
    content: typeof candidate.content === 'string' ? candidate.content : '',
    status: normalizeCellStatus(typeof candidate.status === 'string' ? candidate.status : null),
    changeSource: typeof candidate.change_source === 'string' ? candidate.change_source : null,
    isLocked: Boolean(candidate.is_locked),
    updatedAt: typeof candidate.updated_at === 'string' ? candidate.updated_at : null,
    lastUpdatedAt: typeof candidate.last_updated_at === 'string' ? candidate.last_updated_at : null,
    skipped: Boolean(candidate.skipped),
    skipReason: typeof candidate.skip_reason === 'string' ? candidate.skip_reason : null,
  };
};

const buildPersistedJourneyCellUpdates = (value: unknown): PersistedJourneyCellUpdate[] =>
  Array.isArray(value)
    ? value
        .map((entry) => coercePersistedJourneyCellUpdate(entry))
        .filter((entry): entry is PersistedJourneyCellUpdate => entry !== null)
    : [];

const coerceBusinessBundle = (response: BusinessBundleResponse): HydratedJourneyMapBundle | null => {
  const journeyMap = coerceJourneyMap(response.journey_map ?? response.journeyMap ?? response.map ?? response);
  if (!journeyMap) {
    return null;
  }

  return buildHydratedJourneyMapBundle(
    journeyMap,
    Array.isArray(response.stages) ? response.stages : [],
    Array.isArray(response.lenses) ? response.lenses : [],
    Array.isArray(response.cells) ? response.cells : [],
    'business',
    coerceConversation(response.conversation),
    Array.isArray(response.messages)
      ? response.messages
      : Array.isArray(response.conversation_messages)
        ? response.conversation_messages
        : [],
  );
};

const buildPersistedConversationThread = (response: ConversationThreadResponse): PersistedConversationThread => ({
  conversation: coerceConversation(response.conversation),
  messages: buildHydratedConversationMessages(Array.isArray(response.messages) ? response.messages : []),
  proposedUpdates: buildPersistedJourneyCellUpdates(response.proposed_updates),
  appliedUpdates: buildPersistedJourneyCellUpdates(response.applied_updates),
  skippedUpdates: buildPersistedJourneyCellUpdates(response.skipped_updates),
  journeyMapUpdatedAt: response.journey_map_updated_at ?? null,
});

export const listJourneyMaps = () => xanoRequest<XanoJourneyMap[]>('/journey_map');

export async function createDraftJourneyMap(input: CreateDraftJourneyMapInput): Promise<HydratedJourneyMapBundle> {
  const createDraftPath = getXanoCreateDraftPath();

  if (createDraftPath) {
    try {
      const businessResponse = await xanoRequest<BusinessBundleResponse>(createDraftPath, {method: 'POST', body: input});
      const businessBundle = coerceBusinessBundle(businessResponse);
      if (businessBundle) {
        return businessBundle;
      }
    } catch {
      // Fall back to raw CRUD when the business endpoint is not configured or not ready yet.
    }
  }

  const journeyMap = await createJourneyMap(input);
  return buildHydratedJourneyMapBundle(journeyMap, [], [], [], 'crud');
}

export async function loadJourneyMapBundle(
  journeyMapId: number,
  existingJourneyMap?: XanoJourneyMap,
): Promise<HydratedJourneyMapBundle> {
  const loadMapPath = getXanoLoadMapPath();

  try {
    const businessResponse = await xanoRequest<BusinessBundleResponse>(buildJourneyMapPath(loadMapPath, journeyMapId));
    const businessBundle = coerceBusinessBundle(businessResponse);
    if (businessBundle) {
      return businessBundle;
    }
  } catch {
    // Fall back to raw CRUD when the business endpoint is not configured or not ready yet.
  }

  const journeyMap = existingJourneyMap ?? (await xanoRequest<XanoJourneyMap>(`/journey_map/${journeyMapId}`));
  const [stageRecords, lensRecords, cellRecords] = await Promise.all([
    listJourneyStages(),
    listJourneyLenses(),
    listJourneyCells(),
  ]);

  return buildHydratedJourneyMapBundle(
    journeyMap,
    stageRecords.filter((stage) => stage.journey_map === journeyMapId),
    lensRecords.filter((lens) => lens.journey_map === journeyMapId),
    cellRecords.filter((cell) => cell.journey_map === journeyMapId),
    'crud',
  );
}

export async function sendJourneyMapMessage(input: SendJourneyMapMessageInput): Promise<PersistedConversationThread> {
  const body: Record<string, unknown> = {
    content: input.content,
    assistant_reply: input.assistantReply,
    mode: input.mode,
  };

  if (typeof input.conversationId === 'number') {
    body.conversation_id = input.conversationId;
  }

  const selectedCellPayload = buildSelectedCellPayload(input.selectedCell);

  if (selectedCellPayload) {
    body.selected_cell_json = JSON.stringify(selectedCellPayload);
  }

  const response = await xanoRequest<ConversationThreadResponse>(buildJourneyMapPath(getXanoMessagePath(), input.journeyMapId), {
    method: 'POST',
    body,
  });

  return buildPersistedConversationThread(response);
}

export async function renameJourneyStage(input: RenameJourneyStageInput): Promise<void> {
  await xanoRequest<unknown>(buildParameterizedPath(getXanoRenameStagePath(), {journeyStageId: input.journeyStageId}), {
    method: 'PATCH',
    body: {label: input.label},
  });
}

export async function updateStageDetails(
  stageId: number,
  data: {label: string; stageGoal?: string | null; primaryActorLens?: string | null; ownerLensId?: number | null},
): Promise<XanoJourneyStage> {
  const body: Record<string, unknown> = {
    label: data.label,
    stage_goal: data.stageGoal ?? null,
    primary_actor_lens: data.primaryActorLens ?? null,
  };
  // STAGE-1 (US-STAGE-1-03): owner_lens_id is only sent when the caller
  // actually means to touch ownership — the backend reads this via
  // $raw_input, so omitting the key here leaves an existing owner alone,
  // while `null` or a number here sets/clears it.
  if (data.ownerLensId !== undefined) {
    body.owner_lens_id = data.ownerLensId;
  }
  return xanoRequest<XanoJourneyStage>(
    buildParameterizedPath(getXanoUpdateStagePath(), {journeyStageId: stageId}),
    {
      method: 'PATCH',
      body,
    },
  );
}

export async function renameJourneyLens(input: RenameJourneyLensInput): Promise<void> {
  await xanoRequest<unknown>(buildParameterizedPath(getXanoRenameLensPath(), {journeyLensId: input.journeyLensId}), {
    method: 'PATCH',
    body: {label: input.label},
  });
}

export async function addJourneyStage(input: AddJourneyStageInput): Promise<void> {
  const body: Record<string, unknown> = {};
  if (input.label) body.label = input.label;
  // `0` is meaningful (insert first), so test for undefined, not truthiness.
  if (input.afterStageId !== undefined) body.after_stage_id = input.afterStageId;
  await xanoRequest<unknown>(buildParameterizedPath(getXanoAddStagePath(), {journeyMapId: input.journeyMapId}), {
    method: 'POST',
    body: Object.keys(body).length > 0 ? body : undefined,
  });
}

// ORD-1 (US-ORD-1-03) — send every id in the new order. The server refuses
// anything that is not an exact permutation (E-ORD-001) and writes nothing.
const XANO_REORDER_STAGES_PATH = '/journey_stage/reorder/:journeyMapId';
const XANO_REORDER_LENSES_PATH = '/journey_lens/reorder/:journeyMapId';

export async function reorderJourneyStages(input: {journeyMapId: number; stageIds: number[]}): Promise<void> {
  await xanoRequest<unknown>(buildParameterizedPath(XANO_REORDER_STAGES_PATH, {journeyMapId: input.journeyMapId}), {
    method: 'POST',
    body: {stage_ids: input.stageIds},
  });
}

export async function reorderJourneyLenses(input: {journeyMapId: number; lensIds: number[]}): Promise<void> {
  await xanoRequest<unknown>(buildParameterizedPath(XANO_REORDER_LENSES_PATH, {journeyMapId: input.journeyMapId}), {
    method: 'POST',
    body: {lens_ids: input.lensIds},
  });
}

export async function removeJourneyStage(input: RemoveJourneyStageInput): Promise<void> {
  await xanoRequest<unknown>(buildParameterizedPath(getXanoRemoveStagePath(), {journeyStageId: input.journeyStageId}), {
    method: 'DELETE',
  });
}

export async function addJourneyLens(input: AddJourneyLensInput): Promise<void> {
  const body: Record<string, unknown> = {};
  if (input.label) body.label = input.label;
  if (input.actorType) body.actor_type = input.actorType;
  if (input.templateKey) body.template_key = input.templateKey;
  if (input.rolePrompt) body.role_prompt = input.rolePrompt;
  if (input.personaDescription) body.persona_description = input.personaDescription;
  if (input.primaryGoal) body.primary_goal = input.primaryGoal;
  if (input.standingConstraints) body.standing_constraints = input.standingConstraints;
  if (input.afterLensId !== undefined) body.after_lens_id = input.afterLensId;
  await xanoRequest<unknown>(buildParameterizedPath(getXanoAddLensPath(), {journeyMapId: input.journeyMapId}), {
    method: 'POST',
    body: Object.keys(body).length > 0 ? body : undefined,
  });
}

export async function updateLensActorFields(input: UpdateLensActorFieldsInput): Promise<XanoJourneyLens> {
  const body: Record<string, unknown> = {};
  if (input.label !== undefined) body.label = input.label;
  if (input.actorType !== undefined) body.actor_type = input.actorType;
  if (input.templateKey !== undefined) body.template_key = input.templateKey;
  if (input.rolePrompt !== undefined) body.role_prompt = input.rolePrompt;
  if (input.personaDescription !== undefined) body.persona_description = input.personaDescription;
  if (input.primaryGoal !== undefined) body.primary_goal = input.primaryGoal;
  if (input.standingConstraints !== undefined) body.standing_constraints = input.standingConstraints;

  // Cost rate goes via raw PATCH — actor_fields endpoint has an allowlist that excludes it
  const hasCostRate = input.costRateValue !== undefined || input.costRateUnit !== undefined;
  if (hasCostRate) {
    const costBody: Record<string, unknown> = {};
    if (input.costRateValue !== undefined) costBody.cost_rate_value = input.costRateValue;
    if (input.costRateUnit !== undefined) costBody.cost_rate_unit = input.costRateUnit;
    await xanoRequest<XanoJourneyLens>(`/journey_lens/${input.journeyLensId}`, {method: 'PATCH', body: costBody});
  }

  return xanoRequest<XanoJourneyLens>(
    buildParameterizedPath(getXanoLensActorFieldsPath(), {journeyLensId: input.journeyLensId}),
    {method: 'PATCH', body},
  );
}

// ── PUB-1: publish gate and immutable versions ──────────────────────────

/** One blocker from the publish gate (or the readiness check behind it). */
export interface GateFailure {
  code: string;
  stage_key: string | null;
  lens_key: string | null;
  message: string;
}

export interface MapReadinessResponse {
  ready: boolean;
  blockers: GateFailure[];
  warnings: GateFailure[];
  ready_count: number;
  total: number;
  gate_failures: GateFailure[];
}

export interface PublishedVersion {
  id: number;
  version_no: number;
  content_hash: string;
  published_at: number | string | null;
  published_by: number | null;
  automation_snapshot_id: number | null;
  stage_count?: number;
}

export interface PublishResult {
  journey_map?: XanoJourneyMap;
  version?: number;
  /** Null when the publish_gate flag is off — then this endpoint behaves exactly as it did before PUB-1. */
  map_version?: PublishedVersion | null;
  gate?: {ready: boolean; gate_failures: GateFailure[]; warnings: GateFailure[]} | null;
}

/** The server's own readiness check. Mirrors readiness.ts, plus the publish-only "real title" rule. */
export const getMapReadiness = (journeyMapId: number) =>
  xanoRequest<MapReadinessResponse>(`/journey_map/${journeyMapId}/readiness`);

/**
 * MAPKIND-1 (US-MAPKIND-1-05) — what kind a map is ("action" or "knowledge") and whether that is now
 * fixed (the map has a published version). No kind recorded means action.
 */
export interface MapKindResponse {
  journey_map_id: number;
  kind: 'action' | 'knowledge';
  locked: boolean;
}

export const getMapKind = (journeyMapId: number) =>
  xanoRequest<MapKindResponse>(`/journey_map/${journeyMapId}/kind`);

/** Sets the kind of a map that has never been published. A published map is refused (E-MAPKIND-001). */
export const setMapKind = (journeyMapId: number, kind: 'action' | 'knowledge') =>
  xanoRequest<{journey_map_id: number; kind: 'action' | 'knowledge'; previous_kind: string; changed: boolean}>(
    `/journey_map/${journeyMapId}/kind`,
    {method: 'PATCH', body: {kind}},
  );

/**
 * Frozen version history for a map, newest first — plus, since GAP-FIX
 * W6, what is LIVE and whether the map has been edited since.
 *
 * `has_unpublished_changes` is the server's own comparison: it rebuilds
 * the live definition through the same two functions the publish
 * endpoint uses and compares the hashes. False for a map that has never
 * been published (nothing to have drifted from).
 */
export interface MapVersionsResponse {
  journey_map_id: number;
  count: number;
  latest_hash: string | null;
  latest_version_no: number | null;
  latest_published_at: number | string | null;
  live_hash: string | null;
  has_unpublished_changes: boolean;
  versions: PublishedVersion[];
}

export const listMapVersions = (journeyMapId: number) =>
  xanoRequest<MapVersionsResponse>(`/journey_map/${journeyMapId}/versions`);

/**
 * Publish version. Rejects with a 400 carrying E-PUB-001 when the gate is on
 * and the map isn't ready — the thrown XanoHttpError's message holds the
 * friendly text, and the caller should re-read readiness to list the reasons.
 */
export const publishMapVersion = (journeyMapId: number) =>
  xanoRequest<PublishResult>(`/journey_map/${journeyMapId}/publish`, {method: 'POST', body: {}});

/** AUTH-1 — a single stage-ownership row. journey_stage itself has no owner_lens_id column (STAGE-1's side-table workaround), so the plain stage list/bundle endpoints never return it — this is the only source. */
export interface XanoJourneyStageOwner {
  id: number;
  journey_stage: number;
  owner_lens_id: number;
}

/** Every stage's ownership row, across all maps — matched back to the caller's own stages by journey_stage id. */
export const listJourneyStageOwners = () => xanoRequest<XanoJourneyStageOwner[]>('/journey_stage_owner');

/** STAGE-1/AUTH-1 — a single explicit does_planned_work override row. */
export interface XanoJourneyLensPlannedWork {
  id: number;
  journey_lens: number;
  does_planned_work: boolean;
}

/** Every explicit override, across all maps — the small table has no map filter, so the caller matches rows to its own lenses by id. */
export const listJourneyLensPlannedWork = () =>
  xanoRequest<XanoJourneyLensPlannedWork[]>('/journey_lens_planned_work');

/** Sets (or clears, with doesPlannedWork=null) the explicit override for one lens. */
export async function setLensPlannedWork(
  journeyLensId: number,
  doesPlannedWork: boolean | null,
): Promise<{journey_lens_id: number; does_planned_work: boolean}> {
  return xanoRequest<{journey_lens_id: number; does_planned_work: boolean}>(
    buildParameterizedPath(getXanoLensPlannedWorkPath(), {journeyLensId}),
    {method: 'PATCH', body: doesPlannedWork === null ? {clear: true} : {does_planned_work: doesPlannedWork}},
  );
}

export async function removeJourneyLens(input: RemoveJourneyLensInput): Promise<void> {
  await xanoRequest<unknown>(buildParameterizedPath(getXanoRemoveLensPath(), {journeyLensId: input.journeyLensId}), {
    method: 'DELETE',
  });
}

export async function updateJourneyCell(input: UpdateJourneyCellInput): Promise<XanoJourneyCell> {
  const body: Record<string, unknown> = {
    content: input.content,
    status: input.status,
    is_locked: input.isLocked,
  };
  // Only include actor_fields when explicitly provided — avoids null-write on unrelated saves.
  if (input.actorFields !== undefined) {
    body.actor_fields = input.actorFields;
  }
  if (input.timeDurationValue !== undefined) {
    body.time_duration_value = input.timeDurationValue;
  }
  if (input.timeDurationUnit !== undefined) {
    body.time_duration_unit = input.timeDurationUnit;
  }
  if (input.plannedDuration !== undefined) {
    body.planned_duration = input.plannedDuration;
  }
  if (input.actualDuration !== undefined) {
    body.actual_duration = input.actualDuration;
  }
  return xanoRequest<XanoJourneyCell>(buildParameterizedPath(getXanoUpdateCellPath(), {journeyCellId: input.journeyCellId}), {
    method: 'PATCH',
    body,
  });
}

export async function saveJourneySettings(journeyMapId: number, settings: JourneySettings): Promise<XanoJourneyMap> {
  return xanoRequest<XanoJourneyMap>(
    buildParameterizedPath(getXanoJourneySettingsPath(), {journeyMapId}),
    {method: 'PATCH', body: settings as Record<string, unknown>},
  );
}

export async function saveSmartAiSettings(journeyMapId: number, settings: Partial<SmartAiSettings>): Promise<XanoJourneyMap> {
  return xanoRequest<XanoJourneyMap>(
    buildParameterizedPath(getXanoSmartAiSettingsPath(), {journeyMapId}),
    {method: 'PATCH', body: settings as Record<string, unknown>},
  );
}

export async function sendAiMessage(input: SendAiMessageInput): Promise<PersistedAiConversationThread> {
  const body: Record<string, unknown> = {
    journey_map_id: input.journeyMapId,
    content: input.content,
    mode: input.mode,
  };

  if (typeof input.conversationId === 'number') {
    body.conversation_id = input.conversationId;
  }

  if (input.selectedCell) {
    body.selected_cell = input.selectedCell;
  }

  if (input.journeySettings) {
    // Only include non-null settings fields to keep the payload lean
    const settingsPayload: Record<string, string> = {};
    for (const [key, value] of Object.entries(input.journeySettings)) {
      if (typeof value === 'string' && value.trim().length > 0) {
        settingsPayload[key] = value;
      }
    }
    if (Object.keys(settingsPayload).length > 0) {
      body.journey_settings = settingsPayload;
    }
  }

  if (input.parentContext) {
    body.parent_context = input.parentContext;
  }

  if (input.builderMode) {
    body.builder_mode = true;
  }

  if (input.specialistActorKey) {
    body.specialist_actor_key = input.specialistActorKey;
  }

  if (input.consortiumActorKeys && input.consortiumActorKeys.length > 0) {
    body.consortium_actor_keys = input.consortiumActorKeys;
  }

  const response = await xanoRequest<AiMessageResponse>(
    buildJourneyMapPath(getXanoAiMessagePath(), input.journeyMapId),
    {method: 'POST', body, signal: input.signal},
  );

  const rawTrace = Array.isArray(response.tool_trace) ? response.tool_trace : [];

  return {
    reply: response.reply ?? '',
    cellUpdates: Array.isArray(response.cell_updates) ? response.cell_updates : [],
    skippedUpdates: Array.isArray(response.skipped_updates) ? response.skipped_updates : [],
    suggestedPrompts: Array.isArray(response.suggested_prompts) ? response.suggested_prompts : [],
    structuralChanges: response.structural_changes ?? {stages_changed: false, lenses_changed: false},
    progress: {
      totalCells: response.progress?.total_cells ?? 0,
      filledCells: response.progress?.filled_cells ?? 0,
      percentage: response.progress?.percentage ?? 0,
    },
    conversation: coerceConversation(response.conversation),
    messages: buildHydratedConversationMessages(Array.isArray(response.messages) ? response.messages : []),
    toolTrace: rawTrace.map((entry, idx) => ({
      toolName: entry.tool_name ?? '',
      toolCategory: entry.tool_category ?? 'read',
      inputSummary: entry.input_summary ?? '',
      outputSummary: entry.output_summary ?? '',
      executionOrder: entry.execution_order ?? idx + 1,
    })),
    thinking: typeof response.thinking === 'string' && response.thinking.trim().length > 0
      ? response.thinking
      : null,
    turnId: response.turn_log?.turn_id ?? null,
    stepLimitWarning: (response.turn_log?.tool_count ?? 0) >= 18,
  };
}

export async function fetchToolLogs(journeyMapId: number, turnId: string): Promise<ToolLogsResponse> {
  const path = `/journey_map/${journeyMapId}/tool-logs?turn_id=${encodeURIComponent(turnId)}`;
  return xanoRequest<ToolLogsResponse>(path);
}

// ── Conversation CRUD ──

export async function listConversations(journeyMapId: number): Promise<ConversationListItem[]> {
  const items = await xanoRequest<ConversationListItem[]>(`/journey_map/${journeyMapId}/conversations`);
  return Array.isArray(items) ? items : [];
}

export async function getConversation(journeyMapId: number, conversationId: number): Promise<ConversationWithMessages> {
  type RawResponse = {conversation: XanoAgentConversation; messages: XanoAgentMessage[]};
  const response = await xanoRequest<RawResponse>(`/journey_map/${journeyMapId}/conversation/${conversationId}`);
  return {
    conversation: coerceConversation(response.conversation) ?? response.conversation,
    messages: buildHydratedConversationMessages(Array.isArray(response.messages) ? response.messages : []),
  };
}

type CreateConversationInput = {
  journeyMapId: number;
  title?: string;
  mode: ConversationMode;
};

export async function createConversation(input: CreateConversationInput): Promise<XanoAgentConversation> {
  const body: Record<string, unknown> = {mode: input.mode};
  if (input.title) {
    body.title = input.title;
  }
  const response = await xanoRequest<XanoAgentConversation>(`/journey_map/${input.journeyMapId}/conversation`, {
    method: 'POST',
    body,
  });
  return coerceConversation(response) ?? response;
}

type UpdateConversationInput = {
  journeyMapId: number;
  conversationId: number;
  title?: string;
  mode?: ConversationMode;
};

export async function updateConversation(input: UpdateConversationInput): Promise<XanoAgentConversation> {
  const body: Record<string, unknown> = {};
  if (input.title !== undefined) {
    body.title = input.title;
  }
  if (input.mode !== undefined) {
    body.mode = input.mode;
  }
  const response = await xanoRequest<XanoAgentConversation>(
    `/journey_map/${input.journeyMapId}/conversation/${input.conversationId}`,
    {method: 'PATCH', body},
  );
  return coerceConversation(response) ?? response;
}

export async function deleteConversation(journeyMapId: number, conversationId: number): Promise<void> {
  await xanoRequest<unknown>(`/journey_map/${journeyMapId}/conversation/${conversationId}`, {method: 'DELETE'});
}

export async function deleteMessage(journeyMapId: number, conversationId: number, messageId: number): Promise<void> {
  await xanoRequest<unknown>(
    `/journey_map/${journeyMapId}/conversation/${conversationId}/message/${messageId}`,
    {method: 'DELETE'},
  );
}

// ── Auth types ───────────────────────────────────────────────────────────────

export interface XanoUser {
  id: number;
  created_at?: number | string | null;
  name: string;
  email: string;
  account_id?: number | null;
  role?: string | null;
  /** OBS-1: platform-wide admin flag (separate from the per-account `role`). Gates the Health page. */
  is_platform_admin?: boolean | null;
}

interface AuthApiResponse {
  authToken: string;
  user_id: number;
}

// ── Auth API functions ───────────────────────────────────────────────────────

export async function loginUser(email: string, password: string): Promise<{authToken: string; userId: number}> {
  const res = await authXanoRequest<AuthApiResponse>('/auth/login', {method: 'POST', body: {email, password}});
  return {authToken: res.authToken, userId: res.user_id};
}

export async function signupUser(name: string, email: string, password: string): Promise<{authToken: string; userId: number}> {
  const res = await authXanoRequest<AuthApiResponse>('/auth/signup', {method: 'POST', body: {name, email, password}});
  return {authToken: res.authToken, userId: res.user_id};
}

export async function getAuthMe(): Promise<XanoUser> {
  return authXanoRequest<XanoUser>('/auth/me');
}

// ── USR-1: Members & Accounts API group ─────────────────────────────────────
//
// Its OWN group, with its own base URL. Not an optimisation — APP-1 lost
// weeks to exactly this: every `/ops/*` call in this file targeted the
// journey-map group and 404'd silently, because one base URL was assumed to
// cover everything. Confirmed over real HTTP on 2026-10-22 that this group
// answers at `api:Fcgmwc6Y` with NO `:v1` suffix (unlike Ops, which needs
// one). Verify the group before wiring any newly-pushed endpoint.
const DEFAULT_XANO_MEMBERS_BASE_URL = 'https://xdjc-i7zz-jhm2.n7e.xano.io/api:Fcgmwc6Y';
export const getXanoMembersBaseUrl = () =>
  trimTrailingSlash(import.meta.env.VITE_XANO_MEMBERS_BASE_URL?.trim() || DEFAULT_XANO_MEMBERS_BASE_URL);

/** A user as `GET account/my_team_members` returns them. `role` was added in USR-1. */
export interface XanoTeamMember {
  id: number;
  created_at?: number | string | null;
  name: string;
  email: string;
  account_id?: number | null;
  role?: string | null;
}

/**
 * A row of the `user_status` side table.
 *
 * Rows exist only for users whose status has been touched. Absence means
 * active — see `team/teamModel.ts`, which does the merge.
 */
export interface XanoUserStatus {
  id: number;
  user_id: number;
  account_id?: number | null;
  is_active: boolean;
  deactivated_at?: number | string | null;
  deactivated_by_user_id?: number | null;
}

export async function listTeamMembers(): Promise<XanoTeamMember[]> {
  return xanoRequest<XanoTeamMember[]>('/account/my_team_members', {baseUrl: getXanoMembersBaseUrl()});
}

/** COP-1-01 — the signed-in person's account copilot. `has_copilot: false` when there is none. */
export interface XanoCopilot {
  has_copilot: boolean;
  user_id: number;
  name: string;
  daily_cap: number;
  is_active: boolean;
}

export async function getAccountCopilot(): Promise<XanoCopilot> {
  return xanoRequest<XanoCopilot>('/account/copilot', {baseUrl: getXanoMembersBaseUrl()});
}

export async function createCopilot(
  name: string,
): Promise<{user_id: number; name: string; account_id: number; daily_cap: number; modules: string[]}> {
  return xanoRequest('/admin/copilot_create', {
    method: 'POST',
    body: {name},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

export async function setCopilotCap(dailyCap: number): Promise<{user_id: number; daily_cap: number}> {
  return xanoRequest('/admin/copilot_cap', {
    method: 'POST',
    body: {daily_cap: dailyCap},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/** TAG-1 — the account's tags (with how many visible maps carry each) and the map-tag links. */
export async function getMapTags(): Promise<{
  tags: {map_tag_id: number; name: string; map_count: number}[];
  links: {journey_map_id: number; map_tag_id: number}[];
}> {
  return xanoRequest('/map_tags');
}

/** TAG-1 — add, remove, rename or delete a tag. Rename and delete may answer "…_needed" first. */
export async function changeMapTag(body: {
  action: 'add' | 'remove' | 'rename' | 'delete';
  journey_map_id?: number;
  map_tag_id?: number;
  name?: string;
  merge?: boolean;
  confirm?: boolean;
}): Promise<{status?: string; name?: string; other_name?: string; map_count?: number; removed?: boolean}> {
  return xanoRequest('/map_tag_change', {method: 'POST', body});
}

/** SAFE-1 / D-10 — who owns the signed-in person's account. owner_user_id 0 = no owner. */
export async function getAccountOwner(): Promise<{account_id: number; owner_user_id: number}> {
  return xanoRequest('/account/owner', {baseUrl: getXanoMembersBaseUrl()});
}

/**
 * SAFE-1 story 03 — an admin makes a one-time "set a new password" link for a person.
 * The token comes back ONCE; the caller shows the link and never stores it.
 */
export async function createResetLink(
  userId: number,
): Promise<{user_id: number; email: string; cancelled: boolean; token: string; expires_in_minutes: number}> {
  return xanoRequest('/admin/user_reset_link', {
    method: 'POST',
    body: {user_id: userId},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/** SAFE-1 story 03 — retire a person's current reset link without making a new one. */
export async function cancelResetLink(userId: number): Promise<{user_id: number; cancelled: boolean}> {
  return xanoRequest('/admin/user_reset_link', {
    method: 'POST',
    body: {user_id: userId, cancel: true},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/**
 * SAFE-1 story 03 — the person's side of the reset link, in one step: trade the one-time token
 * for a short session, set the new password with it, and keep NOTHING. The session token is
 * never stored, so the only thing the link can be used for here is setting a password; the
 * person then signs in normally.
 */
export async function setPasswordWithResetLink(token: string, email: string, password: string): Promise<void> {
  const post = async (path: string, body: unknown, bearer?: string) => {
    const headers: Record<string, string> = {Accept: 'application/json', 'Content-Type': 'application/json'};
    if (bearer) headers['Authorization'] = `Bearer ${bearer}`;
    const response = await fetch(`${getXanoAuthBaseUrl()}${path}`, {method: 'POST', headers, body: JSON.stringify(body)});
    const text = await response.text();
    if (!response.ok) {
      throw new XanoHttpError(response.status, `Auth POST ${path} failed (${response.status})`, '', extractServerMessage(text));
    }
    return text ? JSON.parse(text) : undefined;
  };
  const session = (await post('/reset/magic-link-login', {magic_token: token, email})) as {authToken: string};
  await post('/reset/update_password', {password, confirm_password: password}, session.authToken);
}

export async function listUserStatuses(): Promise<XanoUserStatus[]> {
  return xanoRequest<XanoUserStatus[]>('/user_status', {baseUrl: getXanoMembersBaseUrl()});
}

export async function setUserRole(userId: number, newRole: 'admin' | 'member'): Promise<XanoTeamMember> {
  return xanoRequest<XanoTeamMember>('/admin/user_role', {
    method: 'POST',
    body: {user_id: userId, new_role: newRole},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

export async function setUserActive(userId: number, isActive: boolean): Promise<{user_id: number; is_active: boolean}> {
  return xanoRequest<{user_id: number; is_active: boolean}>('/admin/user_status', {
    method: 'POST',
    body: {user_id: userId, is_active: isActive},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/**
 * USR-1 (US-USR-1-02) — add a person to the caller's own account.
 *
 * There is no `account_id` in this body and there never may be: the server
 * reads it from the acting admin's own record. An account id in a request
 * body is a cross-tenant write waiting to happen.
 *
 * `password` is the initial one the admin chooses, per the founder's decision
 * of 2026-10-22. It is hashed by the `password`-typed column on write, it is
 * never logged, and the response is shaped so nothing sensitive comes back.
 * It is also NOT kept in this module — the caller holds it only as long as the
 * form is open.
 */
export async function createUser(draft: {
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'member';
}): Promise<XanoTeamMember> {
  return xanoRequest<XanoTeamMember>('/admin/user_create', {
    method: 'POST',
    body: {name: draft.name, email: draft.email, password: draft.password, new_role: draft.role},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/**
 * USR-1 (US-USR-1-07) — correct somebody's name or email.
 *
 * An empty string means "leave this one alone", which is what the server
 * reads too: an omitted optional text input arrives as `""` and never as
 * null, so `""` is the only available signal for "not supplied".
 *
 * Not to be confused with `PATCH user/edit_profile`, which edits the CALLER'S
 * own record, takes no user id, and is untouched by USR-1.
 */
export async function updateUserInfo(
  userId: number,
  fields: {name?: string; email?: string},
): Promise<XanoTeamMember> {
  return xanoRequest<XanoTeamMember>('/admin/user_update', {
    method: 'POST',
    body: {user_id: userId, name: fields.name ?? '', email: fields.email ?? ''},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/**
 * USR-1 (US-USR-1-08) — remove a person outright.
 *
 * POST, not DELETE, and a static path: `admin/user/{user_id}` would be
 * shadowed by any earlier dynamic sibling in the same group and verb, the
 * trap that left endpoint 210 dead from the day it was created (PLN-9).
 *
 * The server refuses with `E-USR-013` if the person has work in the system,
 * and that refusal cannot be predicted here — the client cannot see the
 * architectures, planner agents, agent profiles and performed steps it
 * depends on.
 */
export async function deleteUser(userId: number): Promise<{deleted_user_id: number; deleted: boolean}> {
  return xanoRequest<{deleted_user_id: number; deleted: boolean}>('/admin/user_delete', {
    method: 'POST',
    body: {user_id: userId},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

/**
 * A row of the `user_module_access` side table (USR-2).
 *
 * Rows exist only where access has been decided, and ABSENCE MEANS NOT
 * GRANTED — the opposite default to `user_status`, where absence means active.
 * The merge is in `team/teamModel.ts`; nothing here infers anything.
 */
export interface XanoUserModuleAccess {
  id: number;
  user_id: number;
  account_id?: number | null;
  module: string;
  granted: boolean;
  granted_at?: number | string | null;
  granted_by_user_id?: number | null;
}

/**
 * USR-2 — every grant in the caller's own account.
 *
 * Account-scoped by the server from the caller's own record; there is no
 * parameter, so nothing the client sends can widen what comes back.
 *
 * This is deliberately the source for the SIGNED-IN USER'S own grants too,
 * rather than adding them to `auth/me`. `auth/me` is the highest-volume
 * response in the app and has already been fixed once for carrying more than
 * it needed; one more fetch on the pages that gate themselves is the cheaper
 * mistake. The caller picks their own row out of the account's rows.
 */
export async function listUserModuleAccess(): Promise<XanoUserModuleAccess[]> {
  return xanoRequest<XanoUserModuleAccess[]>('/user_module_access', {baseUrl: getXanoMembersBaseUrl()});
}

/**
 * USR-2 (US-USR-2-02) — grant or revoke ONE module for one person.
 *
 * One module per call, matching the endpoint: the Team page sends one request
 * per checkbox, so a batch body would never have arrived with more than one
 * item in it, and supporting one would have meant a `foreach` inside a
 * `db.transaction` — a construct not proven in this workspace — to solve a
 * problem the UI cannot produce.
 *
 * No `account_id` in the body, ever. The server reads it from the acting
 * admin's own record.
 */
export async function setUserModuleAccess(
  userId: number,
  module: string,
  granted: boolean,
): Promise<{user_id: number; module: string; granted: boolean}> {
  return xanoRequest<{user_id: number; module: string; granted: boolean}>('/admin/user_module_access', {
    method: 'POST',
    body: {user_id: userId, module, granted},
    baseUrl: getXanoMembersBaseUrl(),
  });
}

// ── OBS-1: Health page (admin-only) ─────────────────────────────────────────

export interface OpsHealthResponse {
  last_heartbeat_at: string | null;
  failures_24h: number;
  open_issues_count: number;
  checked_at: string;
}

export interface OpsIssue {
  fingerprint: string;
  feature: string | null;
  step: string | null;
  error_code: string | null;
  severity: string;
  count: number;
  first_seen: string;
  last_seen: string;
  latest_message: string | null;
  sample_correlation_id: string | null;
  owner: 'user' | 'product_manager' | 'engineer';
  user_message: string | null;
  fix_hint: string | null;
}

export interface OpsIssuesResponse {
  issues: OpsIssue[];
  since: string;
}

export interface OpsBundleEvent {
  created_at: string;
  feature: string | null;
  step: string | null;
  outcome: string;
  severity: string | null;
  error_code: string | null;
  message: string | null;
  entity_type: string | null;
  entity_id: number | null;
  duration_ms: number | null;
  metadata: unknown;
}

export interface OpsBundleResponse {
  correlation_id: string | null;
  entity_type: string | null;
  entity_id: number | null;
  event_count: number;
  events: OpsBundleEvent[];
  catalog_entry: Record<string, unknown> | null;
  owner: 'user' | 'product_manager' | 'engineer';
}

export const getOpsHealth = () => xanoRequest<OpsHealthResponse>('/ops/health', {baseUrl: getXanoOpsBaseUrl()});

export const getOpsIssues = (params: {accountId?: number; since?: string} = {}) => {
  const query = new URLSearchParams();
  if (params.accountId !== undefined) query.set('account_id', String(params.accountId));
  if (params.since) query.set('since', params.since);
  const qs = query.toString();
  return xanoRequest<OpsIssuesResponse>(`/ops/issues${qs ? `?${qs}` : ''}`, {baseUrl: getXanoOpsBaseUrl()});
};

// EST-1 (US-EST-1-07) — the Health page's Estimates panel: open jobs
// whose latest estimate is incomplete (a stage missing a rate, or no
// lines at all). See functions/ops/estimates_panel.xs.
export interface OpsEstimateJobRow {
  work_item_id: number;
  job_title: string | null;
  job_status: string;
  map_title: string;
  version_no: number | null;
  missing: {stage_key: string; quantity_key: string}[];
  reasons: string[];
  found_at: string;
}

export interface OpsEstimatesResponse {
  since: string;
  count: number;
  jobs: OpsEstimateJobRow[];
}

export const getOpsEstimates = (params: {since?: string} = {}) => {
  const query = new URLSearchParams();
  if (params.since) query.set('since', params.since);
  const qs = query.toString();
  return xanoRequest<OpsEstimatesResponse>(`/ops/estimates${qs ? `?${qs}` : ''}`, {baseUrl: getXanoOpsBaseUrl()});
};

// EXC-1 (US-EXC-1-07) — Health page Exceptions panel (`ops/exceptions`, Ops group).
export interface OpsExceptionRow {
  exception_id: number;
  account_id: number;
  created_at: number;
  age_days: number;
  child_work_item_id: number;
  child_title: string;
  child_status: string;
  parent_work_item_id: number;
  parent_title: string;
  parent_status: string;
  stage_key: string;
  stage_label: string;
  reason_code: string;
  note: string;
  target_map_id: number;
  target_map_title: string;
  moved_count: number;
  depth: number;
  source: string;
}

export interface OpsExceptionsResponse {
  open_children: OpsExceptionRow[];
  by_stage: {stage_label: string; count: number}[];
  by_reason: {reason_code: string; count: number}[];
  needs_attention: {
    parent_cancelled: OpsExceptionRow[];
    unpublished_targets: {source_map_id: number; source_map_title: string; target_map_id: number; target_map_title: string}[];
    recent_rejections: {error_code: string; count: number}[];
  };
}

export const getOpsExceptions = () => xanoRequest<OpsExceptionsResponse>('/ops/exceptions', {baseUrl: getXanoOpsBaseUrl()});

/** COP-1 story 04 - Health page "AI tool calls" panel (last 24 hours, platform-wide). */
export interface OpsToolCallRefusal {
  id: number;
  at: number;
  tool: string;
  code: string;
  context: 'outside' | 'inapp' | '';
  account_id: number;
  user_id: number;
}

export interface OpsToolCallsResponse {
  since_hours: number;
  total: number;
  allowed: number;
  refused: number;
  outside: number;
  writes: number;
  recent_refusals: OpsToolCallRefusal[];
}

export const getOpsToolCalls = () => xanoRequest<OpsToolCallsResponse>('/ops/tool_calls', {baseUrl: getXanoOpsBaseUrl()});

/** TOOLMAP-1 story 02 - Health page "Tool maps" panel: approved how-to-use maps per AI write tool. */
export const getOpsToolMaps = () => xanoRequest<import('./health/toolMapsModel').ToolMapsPanelData>('/ops/tool_maps', {baseUrl: getXanoOpsBaseUrl()});

/** COP-13 story 05 - Health page "Stronger model" panel (last 7 days, per UTC day and business). */
export interface OpsStepUpRow {
  day: number;
  journey_architecture_id: number;
  business: string;
  requested: number;
  capped: number;
  granted: number;
  ran: number;
  approved: number;
  declined: number;
  expired: number;
  waiting: number;
}

export interface OpsStepUpsResponse {
  days: number;
  rows: OpsStepUpRow[];
}

export const getOpsStepUps = () => xanoRequest<OpsStepUpsResponse>('/ops/step_ups', {baseUrl: getXanoOpsBaseUrl()});

export const getOpsBundle = (params: {correlationId?: string; entityType?: string; entityId?: number; accountId?: number}) => {
  const query = new URLSearchParams();
  if (params.correlationId) query.set('correlation_id', params.correlationId);
  if (params.entityType) query.set('entity_type', params.entityType);
  if (params.entityId !== undefined) query.set('entity_id', String(params.entityId));
  if (params.accountId !== undefined) query.set('account_id', String(params.accountId));
  const qs = query.toString();
  return xanoRequest<OpsBundleResponse>(`/ops/bundle${qs ? `?${qs}` : ''}`, {baseUrl: getXanoOpsBaseUrl()});
};

// ── Dashboard journey map management ────────────────────────────────────────

export async function deleteJourneyMap(journeyMapId: number): Promise<void> {
  await xanoRequest<unknown>(`/journey_map/${journeyMapId}`, {method: 'DELETE'});
}

export async function updateJourneyMapMeta(
  journeyMapId: number,
  data: {title?: string; status?: JourneyMapStatus; map_level?: string},
): Promise<XanoJourneyMap> {
  return xanoRequest<XanoJourneyMap>(`/journey_map/${journeyMapId}`, {method: 'PATCH', body: data});
}

// ── Journey Architecture ─────────────────────────────────────────────────────

export type JourneyArchitectureStatus = 'draft' | 'active' | 'archived';

export interface XanoJourneyArchitecture {
  id: number;
  created_at: number | string | null;
  updated_at: string | null;
  title: string | null;
  description: string | null;
  status: JourneyArchitectureStatus;
  owner_user: number | null;
  account_id: number | null;
}

// ── Journey Link ─────────────────────────────────────────────────────────────

export type JourneyLinkType = 'exception' | 'anti_journey' | 'sub_journey';

export interface XanoJourneyLink {
  id: number;
  created_at: number | string | null;
  updated_at: string | null;
  journey_architecture: number;
  source_map: number;
  source_cell: number;
  target_map: number;
  link_type: JourneyLinkType;
  label: string | null;
  owner_user: number | null;
}

export interface JourneyArchitectureBundle {
  journey_architecture: XanoJourneyArchitecture;
  journey_maps: XanoJourneyMap[];
  journey_links: XanoJourneyLink[];
}

export const listJourneyArchitectures = (): Promise<XanoJourneyArchitecture[]> =>
  xanoRequest<XanoJourneyArchitecture[]>('/journey_architecture');

export const createJourneyArchitecture = (data?: {
  title?: string;
  description?: string;
  status?: JourneyArchitectureStatus;
  account_id?: number | null;
}): Promise<XanoJourneyArchitecture> =>
  xanoRequest<XanoJourneyArchitecture>('/journey_architecture', {method: 'POST', body: data ?? {}});

export const updateJourneyArchitecture = (
  id: number,
  data: {title?: string; description?: string; status?: JourneyArchitectureStatus},
): Promise<XanoJourneyArchitecture> =>
  xanoRequest<XanoJourneyArchitecture>(`/journey_architecture/${id}`, {method: 'PATCH', body: data});

export const deleteJourneyArchitecture = (id: number): Promise<void> =>
  xanoRequest<void>(`/journey_architecture/${id}`, {method: 'DELETE'});

export const loadJourneyArchitectureBundle = (id: number): Promise<JourneyArchitectureBundle> =>
  xanoRequest<JourneyArchitectureBundle>(`/journey_architecture/bundle/${id}`);

export const listScenarios = (archId: number): Promise<XanoScenario[]> =>
  xanoRequest<XanoScenario[]>(`/journey_architecture/${archId}/scenarios`);

export const cloneScenario = (
  archId: number,
  sourceMapId: number,
  title?: string,
): Promise<XanoScenario> =>
  xanoRequest<XanoScenario>(`/journey_architecture/${archId}/scenarios/clone`, {
    method: 'POST',
    body: {source_map_id: sourceMapId, ...(title ? {title} : {})},
  });

export const createJourneyLink = (
  architectureId: number,
  data: {
    source_map_id: number;
    source_cell_id: number;
    target_map_id: number;
    link_type: JourneyLinkType;
    label?: string;
  },
): Promise<XanoJourneyLink> =>
  xanoRequest<XanoJourneyLink>(`/journey_architecture/${architectureId}/link`, {method: 'POST', body: data});

export const updateJourneyLink = (
  id: number,
  data: {link_type?: JourneyLinkType; label?: string},
): Promise<XanoJourneyLink> =>
  xanoRequest<XanoJourneyLink>(`/journey_link/${id}`, {method: 'PATCH', body: data});

export const deleteJourneyLink = (id: number): Promise<{deleted: boolean; id: number}> =>
  xanoRequest<{deleted: boolean; id: number}>(`/journey_link/${id}`, {method: 'DELETE'});

export const listJourneyLinksForMap = (mapId: number): Promise<XanoJourneyLink[]> =>
  xanoRequest<XanoJourneyLink[]>(`/journey_link?source_map=${mapId}`);

/**
 * LINK-1 story 05 — every cell link of a map (with the target map's title and status, and whether an Items cell owns it)
 * plus every map that links TO it. One call over journey/map_links, the same reader the AI's get_map uses.
 */
export const getMapLinks = (mapId: number): Promise<MapLinksAnswer> =>
  xanoRequest<MapLinksAnswer>(`/journey_map/${mapId}/links`);

export const listJourneyStagesForMap = async (mapId: number): Promise<XanoJourneyStage[]> => {
  const all = await xanoRequest<XanoJourneyStage[]>('/journey_stage');
  return all.filter((s) => s.journey_map === mapId).sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
};

export const listJourneyCellsForMap = async (mapId: number): Promise<XanoJourneyCell[]> => {
  const all = await xanoRequest<XanoJourneyCell[]>('/journey_cell');
  return all.filter((c) => c.journey_map === mapId);
};

export const getJourneyCell = (journeyCellId: number): Promise<XanoJourneyCell> =>
  xanoRequest<XanoJourneyCell>(`/journey_cell/${journeyCellId}`);

export const listInboundLinksForMap = (targetMapId: number): Promise<XanoJourneyLink[]> =>
  xanoRequest<XanoJourneyLink[]>(`/journey_link?target_map=${targetMapId}`);

// ── Scorecard ────────────────────────────────────────────────────────────────

export type HealthLabel = 'healthy' | 'at_risk' | 'critical';

export interface ScorecardStage {
  stage_id: number;
  stage_key: string;
  stage_label: string;
  health: number | null;
  health_label: HealthLabel | null;
  cell_populated: boolean;
}

export interface ScorecardResult {
  metrics_rollup: {
    map_health: number | null;
    map_hl: HealthLabel | null;
    stages: ScorecardStage[];
    populated_count: number;
    total_count: number;
  };
  financial_rollup: {
    total_cost_to_serve: number;
    total_revenue_at_risk: number;
    total_automation_savings: number;
    total_upsell_opportunity: number;
  };
}

export const fetchScorecard = (journeyMapId: number): Promise<ScorecardResult> =>
  xanoRequest<ScorecardResult>(`/journey_map/${journeyMapId}/scorecard`);

// ── Compare ───────────────────────────────────────────────────────────────────

export interface CompareMapMeta {
  id: number;
  title: string;
  updated_at: string | null;
}

export interface CompareMetaResult {
  map_a: CompareMapMeta;
  map_b: CompareMapMeta;
}

export const fetchCompareMeta = (
  archId: number,
  mapA: number,
  mapB: number,
): Promise<CompareMetaResult> =>
  xanoRequest<CompareMetaResult>(
    `/journey_architecture/${archId}/compare?map_a=${mapA}&map_b=${mapB}`,
  );

// ── Compare Analyst Chat ───────────────────────────────────────────────────────

export interface CompareMessage {
  id: number;
  role: 'user' | 'assistant';
  content: { type: string; text: string }[];
  thinking?: string | null;
  created_at: number | string;
}

export interface CompareMessageResponse {
  reply: string;
  conversation_id: number;
  messages: CompareMessage[];
  thinking?: string | null;
}

export const sendCompareMessage = (
  archId: number,
  mapAId: number,
  mapBId: number,
  content: string,
  conversationId?: number | null,
): Promise<CompareMessageResponse> =>
  xanoRequest<CompareMessageResponse>(
    `/journey_architecture/${archId}/compare/message`,
    {
      method: 'POST',
      body: {
        journey_architecture_id: archId,
        map_a_id: mapAId,
        map_b_id: mapBId,
        content,
        conversation_id: conversationId ?? null,
      } as Record<string, unknown>,
    },
  );

// ── Account Settings ─────────────────────────────────────────────────────────

export interface XanoAccount {
  id: number;
  name: string | null;
  description: string | null;
  location: string | null;
  ai_context: string | null;
  role: string | null;
}

export const getAccountMe = (): Promise<XanoAccount> =>
  xanoRequest<XanoAccount>('/account/me');

export const updateAccountMe = (data: Partial<Pick<XanoAccount, 'name' | 'description' | 'location' | 'ai_context'>>): Promise<XanoAccount> =>
  xanoRequest<XanoAccount>('/account/me', {method: 'PATCH', body: data as Record<string, unknown>});

// -- COP-2: copilot approvals (Members & Accounts group) ---------------------

export interface XanoCopilotAction {
  id: number;
  created_at?: number | string | null;
  updated_at?: number | string | null;
  journey_architecture_id?: number | null;
  journey_map_id?: number | null;
  action_type?: string | null;
  tool?: string | null;
  payload?: unknown;
  approved_payload?: unknown;
  summary?: string | null;
  status: string;
  reason?: string | null;
}

export interface XanoCopilotActions {
  waiting: XanoCopilotAction[];
  done: XanoCopilotAction[];
  waiting_count: number;
  unseen_count: number;
}

export interface XanoCopilotLevelRow {
  key: string;
  name: string;
  touches: string;
  reversible: boolean;
  level: 'own' | 'tell' | 'wait';
  locked: boolean;
  person_only: boolean;
  has_limit: boolean;
  limit_amount: number;
  wired: boolean;
  decided: number;
  edited: number;
  suggest_down: boolean;
}

export const listCopilotActions = (): Promise<XanoCopilotActions> =>
  xanoRequest<XanoCopilotActions>('/copilot/actions', {baseUrl: getXanoMembersBaseUrl()});

export const getCopilotActionsCount = (): Promise<{waiting: number; unseen: number}> =>
  xanoRequest('/copilot/actions_count', {baseUrl: getXanoMembersBaseUrl()});

export const decideCopilotAction = (
  actionId: number,
  decision: 'approve' | 'edit' | 'reject',
  editedPayload?: unknown,
): Promise<{action_id: number; status: string; note: string}> =>
  xanoRequest('/copilot/action_decide', {
    method: 'POST',
    body:
      decision === 'edit'
        ? {action_id: actionId, decision, edited_payload: editedPayload}
        : {action_id: actionId, decision},
    baseUrl: getXanoMembersBaseUrl(),
  });

/** COP-2 story 04 - undo a done copilot action (today: a saved note). */
export const undoCopilotAction = (actionId: number): Promise<{action_id: number; undone: boolean}> =>
  xanoRequest('/copilot/action_undo', {method: 'POST', body: {action_id: actionId}, baseUrl: getXanoMembersBaseUrl()});

export const markCopilotActionSeen = (actionId: number): Promise<{action_id: number; status: string}> =>
  xanoRequest('/copilot/action_seen', {
    method: 'POST',
    body: {action_id: actionId},
    baseUrl: getXanoMembersBaseUrl(),
  });

export const listCopilotLevels = (
  journeyArchitectureId: number,
): Promise<{journey_architecture_id: number; types: XanoCopilotLevelRow[]}> =>
  xanoRequest(`/copilot/levels?journey_architecture_id=${journeyArchitectureId}`, {baseUrl: getXanoMembersBaseUrl()});

export const setCopilotLevel = (body: {
  journey_architecture_id: number;
  action_type: string;
  level: string;
  limit_amount: number;
  confirm_irreversible?: boolean;
}): Promise<{level: string; limit_amount: number}> =>
  xanoRequest('/copilot/level_set', {method: 'POST', body, baseUrl: getXanoMembersBaseUrl()});

// ── COP-6: connections library (Members & Accounts group). A login is never returned. ──
export const listCopilotConnections = (
  journeyArchitectureId: number,
): Promise<{journey_architecture_id: number; connections: import('./copilot/connectionsModel').ConnectionRow[]}> =>
  xanoRequest(`/copilot/connections?journey_architecture_id=${journeyArchitectureId}`, {baseUrl: getXanoMembersBaseUrl()});

export const addCopilotConnection = (body: {key: string; name: string; description: string}): Promise<{id: number}> =>
  xanoRequest('/copilot/connection', {method: 'POST', body, baseUrl: getXanoMembersBaseUrl()});

export const switchCopilotConnection = (body: {journey_architecture_id: number; connection_id: number; is_on: boolean}): Promise<{is_on: boolean}> =>
  xanoRequest('/copilot/connection_switch', {method: 'POST', body, baseUrl: getXanoMembersBaseUrl()});

/**
 * COP-6 story 02 - set, replace or remove a connection's login for one business. WRITE-ONLY: the
 * server answers only whether a login is stored, never the login. Never log `login` anywhere.
 */
export const setCopilotConnectionLogin = (
  body: {journey_architecture_id: number; connection_id: number; login?: string; remove?: boolean},
): Promise<{has_login: boolean}> =>
  xanoRequest('/copilot/connection_login', {method: 'POST', body, baseUrl: getXanoMembersBaseUrl()});

// ── COP-3: copilot chat (journey-map group, the default base URL) ────────────

export interface XanoCopilotChatResult {
  conversation_id: number;
  reply: string;
  waiting_count: number;
}

export interface XanoCopilotConversation {
  id: number;
  title: string | null;
  created_at: number | string | null;
  last_message_at: number | string | null;
}

export interface XanoCopilotMessage {
  id: number;
  created_at: number | string | null;
  role: string;
  content: unknown;
}

export interface XanoCopilotHome {
  has_copilot: boolean;
  copilot_name: string;
  has_home: boolean;
  journey_architecture_id: number;
  maps: {id: number; title: string | null; status: string}[];
}

/** The copilot can take 20 to 60 seconds to answer; allow it. */
export const sendCopilotChat = (body: {
  journey_architecture_id: number;
  conversation_id: number;
  content: string;
  screen_context: string;
}): Promise<XanoCopilotChatResult> =>
  xanoRequest<XanoCopilotChatResult>('/copilot/chat', {method: 'POST', body, signal: AbortSignal.timeout(180_000)});

export const listCopilotConversations = (
  journeyArchitectureId: number,
): Promise<{journey_architecture_id: number; conversations: XanoCopilotConversation[]}> =>
  xanoRequest(`/copilot/conversations?journey_architecture_id=${journeyArchitectureId}`);

export const getCopilotConversationMessages = (
  conversationId: number,
): Promise<{conversation_id: number; journey_architecture_id: number; messages: XanoCopilotMessage[]}> =>
  xanoRequest(`/copilot/conversation_messages?conversation_id=${conversationId}`);

export const getCopilotHome = (): Promise<XanoCopilotHome> => xanoRequest<XanoCopilotHome>('/copilot/home');

export const createCopilotHome = (): Promise<{journey_architecture_id: number}> =>
  xanoRequest('/copilot/home_create', {method: 'POST', body: {}});

/* ── COP-4: what the copilot knows, and map labels ── */
export interface XanoCopilotMemory {
  journey_architecture_id: number;
  goals: {id: number; goal_text?: string; target?: string; target_date?: string; status: string}[];
  notes: {id: number; note: string}[];
  map_profiles: {
    journey_map_id: number;
    kind: string;
    made_by: string;
    sources?: {title: string; url: string}[] | null;
    research_note?: string | null;
    tested_since: number;
  }[];
}

/** COP-9 — one item in the copilot's skill library (the Playbook). */
export interface XanoCopilotSkill {
  id: number;
  updated_at: number;
  journey_map_id: number;
  kind: 'skill' | 'exception' | 'lesson' | 'link';
  status: 'trial' | 'trusted' | 'retired';
  title: string;
  body: string;
  condition_text: string;
  parent_skill_id: number;
  link_to_skill_id: number;
  scope_type: 'all' | 'business' | 'map' | 'work_kind' | '';
  scope_ref_id: number;
  scope_text: string;
  version_no: number;
}

export interface XanoCopilotSkills {
  home_architecture_id: number;
  items: XanoCopilotSkill[];
  off: {skill_id: number; journey_architecture_id: number}[];
}

export interface XanoCopilotSkillVersion {
  id: number;
  created_at: number;
  version_no: number;
  change: 'create' | 'edit' | 'retire' | 'undo';
  changed_by: 'copilot' | 'owner';
  changed_by_user_id: number;
  reason: string;
  content: Partial<XanoCopilotSkill> | null;
  copilot_run_id: number;
  conversation_id: number;
  undo_of_version_no: number;
}

export const getCopilotSkills = (): Promise<XanoCopilotSkills> => xanoRequest('/copilot/skills');

export const getCopilotSkillVersions = (
  skillId: number,
): Promise<{skill_id: number; current_version_no: number; versions: XanoCopilotSkillVersion[]}> =>
  xanoRequest(`/copilot/skill_versions?skill_id=${skillId}`);

export const undoCopilotSkill = (body: {skill_id: number; restore_version_no: number; reason?: string}) =>
  xanoRequest<{skill_id: number; version_no: number; restored_version_no: number; status: string}>('/copilot/skill_undo', {
    method: 'POST',
    body,
  });

export const switchCopilotSkill = (body: {skill_id: number; journey_architecture_id: number; is_off: boolean}) =>
  xanoRequest<{skill_id: number; journey_architecture_id: number; is_off: boolean}>('/copilot/skill_switch', {
    method: 'POST',
    body,
  });

export const getCopilotMemory = (journeyArchitectureId: number): Promise<XanoCopilotMemory> =>
  xanoRequest(`/copilot/business_memory?journey_architecture_id=${journeyArchitectureId}`);

export const saveCopilotNote = (body: {journey_architecture_id: number; note_id: number; note: string}) =>
  xanoRequest<{note_id: number; note: string}>('/copilot/note_save', {method: 'POST', body});

export const removeCopilotNote = (noteId: number) =>
  xanoRequest<{note_id: number; removed: boolean}>('/copilot/note_remove', {method: 'POST', body: {note_id: noteId}});

export const setCopilotGoalStatus = (goalId: number, status: 'confirmed' | 'done' | 'dropped') =>
  xanoRequest<{goal_id: number; status: string}>('/copilot/goal_status', {method: 'POST', body: {goal_id: goalId, status}});

/* ── COP-5 story 05: the copilot's scheduled runs for one business ── */
export interface XanoCopilotRuns {
  journey_architecture_id: number;
  scheduled_work_on: boolean;
  runs: {
    id: number;
    journey_architecture_id?: number;
    trigger?: string;
    status: string;
    started_at?: number | null;
    finished_at?: number | null;
    work_date?: string;
    open_task_count?: number;
    held_count?: number;
    told_count?: number;
    refused_count?: number;
    report?: string;
    reason?: string;
  }[];
}

export const getCopilotRuns = (journeyArchitectureId: number): Promise<XanoCopilotRuns> =>
  xanoRequest(`/copilot/runs?journey_architecture_id=${journeyArchitectureId}`);

export const setCopilotMapLabel = (body: {journey_map_id: number; kind: string; tested: boolean}) =>
  xanoRequest<{journey_map_id: number; kind: string; tested: boolean}>('/copilot/map_label_set', {method: 'POST', body});

// ── COP-11: lock, kind of work, last used, size limit ──
export interface XanoCopilotSkillMeta {
  items: {skill_id: number; last_used_at: number; not_used_in_days: boolean; use_count?: number}[];
  metas: {skill_id: number; is_locked: boolean; locked_by_user_id: number; locked_at: number; work_kind: string}[];
  active_count: number;
  max_active_items: number;
  max_load_words: number;
  stale_after_days: number;
  trial_min_uses?: number;
  trial_max_overrides?: number;
  step_up_daily_cap?: number;
}

export const getCopilotSkillMeta = (): Promise<XanoCopilotSkillMeta> => xanoRequest('/copilot/skill_meta');

export const setCopilotSkillLock = (skillId: number, locked: boolean): Promise<{skill_id: number; locked: boolean; version_no: number}> =>
  xanoRequest('/copilot/skill_lock', {method: 'POST', body: {skill_id: skillId, locked}});

export const saveCopilotLibrarySettings = (s: {max_active_items: number; max_load_words: number; stale_after_days: number; trial_min_uses?: number; trial_max_overrides?: number; step_up_daily_cap?: number}): Promise<typeof s> =>
  xanoRequest('/copilot/library_settings', {method: 'POST', body: s});

// ── COP-9 story 07: the weekly "what I learned" digest ──
export interface XanoCopilotSkillDigest {
  days: number;
  versions: {id: number; created_at: number; skill_id: number; version_no: number; change: string; changed_by: string; reason: string; undo_of_version_no: number}[];
  skills: {id: number; title: string; kind: string; version_no: number; status: string}[];
  refusals: {created_at: number; error_code: string; message: string; step: string}[];
}

export const getCopilotSkillDigest = (days = 7): Promise<XanoCopilotSkillDigest> => xanoRequest(`/copilot/skill_digest?days=${days}`);

/** COMM-1 story 09 - Health page: Communication panel, "Why not?", a notification's life, Try again, the bundle. */
export interface OpsCommPipe {
  kind: string;
  label: string;
  always_on: boolean;
  accounts_on: number;
  failed_24h: number;
}
export interface OpsCommFailedSend {
  notification_id: number;
  account_id: number;
  channel_kind: string;
  attempt: number;
  at: number;
  reason: string;
}
export interface OpsCommLateNotice {
  notification_id: number;
  account_id: number;
  work_item_id: number;
  recipient_user_id: number;
  state?: string;
  urgency: string;
  deadline_at: number;
}
export interface OpsCommResponse {
  now_at: number;
  last_run_at: number;
  last_outcome: string;
  accounts_on: number;
  pipes: OpsCommPipe[];
  counts_24h: {opened: number; acted: number; acknowledged: number; escalated: number; failed_sends: number};
  failed_list: OpsCommFailedSend[];
  past_deadline: OpsCommLateNotice[];
  nobody_acted: OpsCommLateNotice[];
}
export interface OpsCommLine {
  id: number;
  at: number;
  reason: string;
  plain: string;
  who: string;
  fix: string;
  notification_id: number;
  work_item_id: number;
  work_task_id: number;
  stage_key: string;
  rule_key: string;
  trigger: string;
  recipient_user_id: number;
}
export interface OpsCommExplainResponse {
  count: number;
  total: number;
  truncated: boolean;
  empty: boolean;
  empty_text: string;
  lines: OpsCommLine[];
  /** TEAM-1 story 04: set when a person was given - the active teams they are in now. */
  has_person?: boolean;
  person_teams?: string[];
}
export interface OpsCommNotificationResponse {
  notice: Record<string, unknown> & {id: number; state: string};
  states: Array<{id: number; at: number; reason: string; plain: string; who: string; fix: string}>;
  attempts: Array<{id: number; at: number; channel_kind: string; attempt: number; result: string; reason: string}>;
}
export const getOpsComm = () => xanoRequest<OpsCommResponse>('/ops/comm', {baseUrl: getXanoOpsBaseUrl()});
export const getOpsCommExplain = (q: {account_id: number; user_id?: number; work_item_id?: number; work_task_id?: number; stage_key?: string; from_ms?: number; to_ms?: number}) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '' && v !== 0) params.set(k, String(v));
  return xanoRequest<OpsCommExplainResponse>(`/ops/comm/explain?${params.toString()}`, {baseUrl: getXanoOpsBaseUrl()});
};
export const getOpsCommNotification = (accountId: number, notificationId: number) =>
  xanoRequest<OpsCommNotificationResponse>(`/ops/comm/notification?account_id=${accountId}&notification_id=${notificationId}`, {baseUrl: getXanoOpsBaseUrl()});
export const postOpsCommRetry = (accountId: number, notificationId: number, channelKind: string) =>
  xanoRequest<{attempt: number; result: string}>('/ops/comm/retry', {
    method: 'POST',
    body: {account_id: accountId, notification_id: notificationId, channel_kind: channelKind},
    baseUrl: getXanoOpsBaseUrl(),
  });
export const getOpsCommBundle = (accountId: number, notificationId: number) =>
  xanoRequest<Record<string, unknown>>(`/ops/comm/bundle?account_id=${accountId}&notification_id=${notificationId}`, {baseUrl: getXanoOpsBaseUrl()});

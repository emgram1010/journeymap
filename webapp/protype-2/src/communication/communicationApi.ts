// COMM-1 story 01 (US-COMM-1-01) — thin client for the Communication row.
// Same API group as every other map-editor call (xano.ts's default base address), so no baseUrl override.
//
// Adding: POST journey_map/{id}/communication-row (one per map; a second is refused, E-COMM-008).
// Removing: the existing generic row delete (journey_lens/remove). The row has no side tables, so that
// path leaves nothing behind, and the server logs comm.row.removed.
import {xanoRequest} from '../xano';
import type {Policy, PolicyPatch} from './policyRules';

function newCorrelationId(): string {
  return `comm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface CommunicationRowLens {
  id: number;
  journey_map: number;
  key: string;
  label: string;
  actor_type: string;
  template_key: string;
  display_order: number;
}

export interface CommunicationRowCell {
  id: number;
  journey_map: number;
  stage: number;
  lens: number;
  actor_fields: {rules: unknown[]};
}

export interface CreateCommunicationRowResult {
  lens: CommunicationRowLens;
  cells: CommunicationRowCell[];
  journey_map_updated_at: string;
}

export const createCommunicationRow = (journeyMapId: number) =>
  xanoRequest<CreateCommunicationRowResult>(`/journey_map/${journeyMapId}/communication-row`, {
    method: 'POST',
    body: {correlation_id: newCorrelationId()},
  });

export interface SaveCommunicationRulesResult {
  cell: CommunicationRowCell;
  new_count: number;
  removed_count: number;
  journey_map_updated_at: string;
}

/**
 * Story 02 - replace the FULL list of rules of one Communication cell. The server checks everything again
 * and makes the key of every new rule; an old rule's key is sent back so it keeps its identity.
 */
export const saveCommunicationRules = (
  journeyMapId: number,
  journeyCellId: number,
  rules: Array<Record<string, string>>,
) =>
  xanoRequest<SaveCommunicationRulesResult>(
    `/journey_map/${journeyMapId}/communication-cell/${journeyCellId}/rules`,
    {
      method: 'PUT',
      body: {rules, correlation_id: newCorrelationId()},
    },
  );

// ── Story 04 - settings and topics (admin only; topics are readable by any member) ───────────────

export interface CommTopic {
  id: number;
  key: string;
  label: string;
  archived: boolean;
}

export const getCommSettings = () => xanoRequest<{policy: Policy}>('/communication/settings');

/** Only the fields that changed. A field left out keeps its stored value (the server reads the raw body). */
export const saveCommSettings = (patch: PolicyPatch) =>
  xanoRequest<{policy: Policy; changes: Array<{field: string; before: unknown; after: unknown}>}>('/communication/settings', {
    method: 'PUT',
    body: {...patch, correlation_id: newCorrelationId()},
  });

export const getCommTopics = (includeArchived = false) =>
  xanoRequest<{topics: CommTopic[]}>(`/communication/topics${includeArchived ? '?include_archived=true' : ''}`);

export const addCommTopic = (key: string, label: string) =>
  xanoRequest<{topic: CommTopic}>('/communication/topics', {method: 'POST', body: {key, label, correlation_id: newCorrelationId()}});

export const archiveCommTopic = (topicId: number) =>
  xanoRequest<{topic_id: number}>(`/communication/topics/${topicId}/archive`, {method: 'POST', body: {correlation_id: newCorrelationId()}});

export const deleteCommTopic = (topicId: number) =>
  xanoRequest<{topic_id: number}>(`/communication/topics/${topicId}`, {method: 'DELETE', body: {correlation_id: newCorrelationId()}});

// ── Story 06 - notices, pipes, people, routes ─────────────────────────────────────────────────────
export interface CommNotice {
  id: number;
  state: string;
  message: string;
  job_id: number;
  job_title: string;
  work_task_id: number;
  stage_key: string;
  stage_label: string;
  expected_action: string;
  urgency: string;
  topic: string;
  deadline_at: number;
  opened_at: number;
  no_owner: boolean;
  link: string;
  reason_code: string;
  /** Story 08 */
  acknowledged_at?: number;
  deadline_extended?: boolean;
  escalation_level?: number;
  escalated_to_name?: string;
  closed_by_name?: string;
  nobody_acted?: boolean;
}

/** Story 08 - "Got it" on one of my own notices. */
export const acknowledgeNotice = (notificationId: number) =>
  xanoRequest<{outcome: 'acknowledged' | 'extended' | 'no_change'; state: string; deadline_at: number}>('/communication/notices/acknowledge', {
    method: 'POST',
    body: {notification_id: notificationId, correlation_id: newCorrelationId()},
  });

/** My own notices. The server takes the person from the login: there is no user id to send. */
export const getMyNotices = (includeClosed = false, countOnly = false) => {
  const query = [includeClosed ? 'include_closed=true' : '', countOnly ? 'count_only=true' : ''].filter(Boolean).join('&');
  return xanoRequest<{count: number; items: CommNotice[]}>(`/communication/notices${query ? `?${query}` : ''}`);
};

export interface CommChannel {
  kind: string;
  label: string;
  always_on: boolean;
  outside: boolean;
  connected: boolean;
  has_history: boolean;
  deliveries: number;
  needs_reconnect?: boolean;
  workspace?: string;
}

export const getCommChannels = () => xanoRequest<{channels: CommChannel[]}>('/communication/channels');

export interface CommPerson {
  user_id: number;
  name: string;
  email: string;
  role: string;
  addresses: Record<string, string>;
  flagged: boolean;
}

export const getCommPeople = () =>
  xanoRequest<{connected_outside_kinds: string[]; people: CommPerson[]}>('/communication/people');

export const setCommAddress = (userId: number, channelKind: string, address: string) =>
  xanoRequest<{replaced: boolean}>('/communication/address', {
    method: 'PUT',
    body: {user_id: userId, channel_kind: channelKind, address, correlation_id: newCorrelationId()},
  });

export const removeCommAddress = (userId: number, channelKind: string) =>
  xanoRequest<{removed: boolean}>('/communication/address/remove', {
    method: 'POST',
    body: {user_id: userId, channel_kind: channelKind, correlation_id: newCorrelationId()},
  });

export interface CommRoute {
  channel_kind: string;
  topic: string;
  destination: string;
}

export const getCommRoutes = () => xanoRequest<{routes: CommRoute[]}>('/communication/topic-routes');

export const setCommRoute = (channelKind: string, topic: string, destination: string) =>
  xanoRequest<CommRoute>('/communication/topic-routes', {
    method: 'PUT',
    body: {channel_kind: channelKind, topic, destination, correlation_id: newCorrelationId()},
  });

export const removeCommRoute = (channelKind: string, topic: string) =>
  xanoRequest<{removed: boolean}>('/communication/topic-routes/remove', {
    method: 'POST',
    body: {channel_kind: channelKind, topic, correlation_id: newCorrelationId()},
  });

/** Story 07 - the Slack pipe. The key is sent once (or the server's saved key is used) and is never read back. */
export interface SlackDirectory {
  ok: boolean;
  error: string;
  people: Array<{id: string; name: string; handle: string}>;
  channels: Array<{id: string; name: string; is_private: boolean; is_member: boolean}>;
}
export const connectSlack = (opts: {key?: string; useServerKey?: boolean}) =>
  xanoRequest<{connected: boolean; workspace: string; replaced: boolean; workspace_changed?: boolean}>('/communication/slack/connect', {
    method: 'POST',
    body: {key: opts.key ?? '', use_server_key: opts.useServerKey === true},
  });
export const disconnectSlack = () =>
  xanoRequest<{disconnected: boolean; key_destroyed: boolean}>('/communication/slack/disconnect', {method: 'POST', body: {}});
export const sendSlackTest = () => xanoRequest<{ok: boolean; message: string}>('/communication/slack/test', {method: 'POST', body: {}});
export const getSlackDirectory = () => xanoRequest<SlackDirectory>('/communication/slack/directory');

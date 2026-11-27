// DASH-1 — the one read behind the Dashboard page: GET dashboard/summary
// (endpoint 710, planner group). Read-only.
import {performRequest} from '../perform/performApi';
import type {DashboardSummary} from './dashboardView';

export interface DashboardQuery {
  date_from: string;
  date_to: string;
  /** 0 = every plan. */
  workspace_id: number;
  /** 0 = every work type. */
  journey_map_id: number;
  correlation_id?: string;
}

export function getDashboardSummary(query: DashboardQuery): Promise<DashboardSummary> {
  const params = new URLSearchParams({date_from: query.date_from, date_to: query.date_to});
  if (query.workspace_id) params.set('workspace_id', String(query.workspace_id));
  if (query.journey_map_id) params.set('journey_map_id', String(query.journey_map_id));
  if (query.correlation_id) params.set('correlation_id', query.correlation_id);
  return performRequest<DashboardSummary>(`/dashboard/summary?${params.toString()}`);
}

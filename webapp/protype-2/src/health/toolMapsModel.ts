// TOOLMAP-1 story 02 — the Health "Tool maps" panel's model. The server sends the bound tools (with
// the one rule's answer for each) and the last 7 days of TOOLMAP-1 events; this merges them into one
// row per tool, so a tool that was never bound still shows up through its would-refuse events.

export type ToolMapReason = 'ok' | 'no_map' | 'deleted' | 'archived' | 'not_published' | 'check_failed' | string;

export interface ToolMapBound {
  tool: string;
  journey_map_id: number;
  ok: boolean;
  reason: ToolMapReason;
  version_id: number;
}

export interface ToolMapEvent {
  step: string;
  tool: string;
  reason: string;
  at: number;
}

export interface ToolMapsPanelData {
  modes: {outside: string; inapp: string};
  bound: ToolMapBound[];
  events: ToolMapEvent[];
  since_days: number;
}

export interface ToolMapRow {
  tool: string;
  approved: boolean;
  reason: ToolMapReason;
  journeyMapId: number;
  wouldRefuse: number;
  refused: number;
  checkFailed: number;
}

const REASON_TEXT: Record<string, string> = {
  ok: 'approved',
  exempt: 'needs no map',
  no_map: 'no map',
  not_published: 'map not published',
  archived: 'map archived',
  deleted: 'map deleted',
  check_failed: 'check failed',
};

export function reasonText(reason: string): string {
  return REASON_TEXT[reason] ?? reason;
}

export function toolMapRows(data: ToolMapsPanelData): ToolMapRow[] {
  const rows = new Map<string, ToolMapRow>();
  for (const b of data.bound) {
    rows.set(b.tool, {tool: b.tool, approved: b.ok === true, reason: b.reason, journeyMapId: b.journey_map_id, wouldRefuse: 0, refused: 0, checkFailed: 0});
  }
  for (const e of data.events) {
    if (!e.tool) continue;
    const row = rows.get(e.tool) ?? {tool: e.tool, approved: false, reason: e.reason || 'no_map', journeyMapId: 0, wouldRefuse: 0, refused: 0, checkFailed: 0};
    if (e.step === 'toolmap.would_refuse') row.wouldRefuse += 1;
    else if (e.step === 'toolmap.refused') row.refused += 1;
    else if (e.step === 'toolmap.check_failed') row.checkFailed += 1;
    rows.set(e.tool, row);
  }
  // Problems first (most refusals, then not approved), then by name.
  return [...rows.values()].sort(
    (a, b) =>
      b.refused + b.wouldRefuse + b.checkFailed - (a.refused + a.wouldRefuse + a.checkFailed) ||
      Number(a.approved) - Number(b.approved) ||
      a.tool.localeCompare(b.tool),
  );
}

export function toolMapsSummary(data: ToolMapsPanelData): string {
  const rows = toolMapRows(data);
  const approved = rows.filter((r) => r.approved).length;
  const would = rows.reduce((n, r) => n + r.wouldRefuse, 0);
  const refused = rows.reduce((n, r) => n + r.refused, 0);
  const modes = `in-app: ${data.modes.inapp}, outside: ${data.modes.outside}`;
  if (rows.length === 0) return `No tool is bound to a map yet, and no AI write was checked in the last ${data.since_days} days (${modes}).`;
  return `${approved} of ${rows.length} tools have an approved map. Last ${data.since_days} days: ${would} would have been refused, ${refused} refused (${modes}).`;
}

export function toolMapRowText(r: ToolMapRow): string {
  const counts = [r.wouldRefuse ? `${r.wouldRefuse} would refuse` : '', r.refused ? `${r.refused} refused` : '', r.checkFailed ? `${r.checkFailed} check failed` : '']
    .filter(Boolean)
    .join(', ');
  return `${r.tool}: ${reasonText(r.reason)}${r.journeyMapId ? ` (map ${r.journeyMapId})` : ''}${counts ? ` · ${counts}` : ''}`;
}

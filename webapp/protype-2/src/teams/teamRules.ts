/**
 * TEAM-1 story 01 - the plain rules for teams, twin of functions/team/*.xs. A team is a named group of people and
 * AI members in one account. Nothing here names a pipe: who belongs where is separate from how anyone is reached.
 */
export interface TeamMember {
  user_id: number;
  name: string;
  role: string;
  is_ai: boolean;
}

export interface Team {
  id: number;
  key: string;
  label: string;
  archived: boolean;
  members: TeamMember[];
}

export const KEY_MAX = 30;
export const LABEL_MAX = 40;

export type Checked = {ok: true; key: string; label: string} | {ok: false; code: 'E-TEAM-001'; message: string};

/** "Inventory" becomes "inventory"; spaces become hyphens. Used to suggest an id while the admin types the name. */
export function suggestKey(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, KEY_MAX);
}

export function validateKey(key: string): string | null {
  const k = key.trim();
  if (k.length < 1 || k.length > KEY_MAX || !/^[a-z0-9][a-z0-9-]*$/.test(k)) {
    return `A team id uses lowercase letters, numbers and hyphens, up to ${KEY_MAX} characters.`;
  }
  return null;
}

export function validateLabel(label: string): string | null {
  const l = label.trim();
  if (l.length < 1 || l.length > LABEL_MAX) return `Give the team a name of up to ${LABEL_MAX} characters.`;
  return null;
}

export function checkNewTeam(key: string, label: string): Checked {
  const bad = validateKey(key) ?? validateLabel(label);
  if (bad) return {ok: false, code: 'E-TEAM-001', message: `${bad} (E-TEAM-001)`};
  return {ok: true, key: key.trim().toLowerCase(), label: label.trim()};
}

/** People not yet in the team, for the "add a member" list: AI members are marked so nobody mistakes them for a person. */
export function addableMembers(team: Team, everyone: TeamMember[]): TeamMember[] {
  const inTeam = new Set(team.members.map((m) => m.user_id));
  return everyone.filter((p) => !inTeam.has(p.user_id));
}

export function teamsOf(userId: number, teams: Team[]): string[] {
  return teams.filter((t) => !t.archived && t.members.some((m) => m.user_id === userId)).map((t) => t.label);
}

export function memberLabel(m: TeamMember): string {
  return m.is_ai ? `${m.name} (AI member)` : m.name;
}

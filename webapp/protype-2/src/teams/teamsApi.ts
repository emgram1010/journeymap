// TEAM-1 story 01 - calls for the Teams page. All admin only on the server; the account comes from the login.
import {xanoRequest} from '../xano';
import type {Team, TeamMember} from './teamRules';

export interface TeamsState {
  teams: Team[];
  people: TeamMember[];
}

export const getTeams = () => xanoRequest<TeamsState>('/team');
export const createTeam = (key: string, label: string) =>
  xanoRequest<{team: Team}>('/team', {method: 'POST', body: {key, label}});
export const renameTeam = (teamId: number, label: string) =>
  xanoRequest<{team_id: number; label: string}>('/team/rename', {method: 'POST', body: {team_id: teamId, label}});
export const archiveTeam = (teamId: number, archived: boolean) =>
  xanoRequest<{team_id: number; archived: boolean}>('/team/archive', {method: 'POST', body: {team_id: teamId, archived}});
export const addTeamMember = (teamId: number, userId: number) =>
  xanoRequest<{already_member: boolean}>('/team/member', {method: 'POST', body: {team_id: teamId, user_id: userId}});
export const removeTeamMember = (teamId: number, userId: number) =>
  xanoRequest<{removed: boolean}>('/team/member/remove', {method: 'POST', body: {team_id: teamId, user_id: userId}});
export const setTeamDestination = (teamId: number, channelKind: string, destination: string) =>
  xanoRequest<{team_id: number; channel_kind: string; destination: string; replaced: boolean}>('/team/destination', {
    method: 'POST',
    body: {team_id: teamId, channel_kind: channelKind, destination},
  });
export const removeTeamDestination = (teamId: number, channelKind: string) =>
  xanoRequest<{removed: boolean}>('/team/destination/remove', {method: 'POST', body: {team_id: teamId, channel_kind: channelKind}});

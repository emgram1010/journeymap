import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {addableMembers, checkNewTeam, memberLabel, suggestKey, teamsOf, validateKey, validateLabel, type Team} from './teamRules';

// TEAM-1 story 01 - the teams list: create, rename, archive, add and remove members.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const code = (s: string) => s.replace(/\/\/.*$/gm, '');
const FN = 'functions/team/';

test('UT-TEAM-01-01: team id and name rules (T-TEAM-01-1)', () => {
  assert.equal(suggestKey('Customer Service'), 'customer-service');
  assert.equal(suggestKey('  Inventory!  '), 'inventory');
  assert.equal(validateKey('inventory'), null);
  assert.equal(validateKey('Inventory'), 'A team id uses lowercase letters, numbers and hyphens, up to 30 characters.');
  assert.ok(validateKey('-x'));
  assert.ok(validateKey('a'.repeat(31)));
  assert.equal(validateLabel('Inventory'), null);
  assert.ok(validateLabel('   '));
  assert.ok(validateLabel('x'.repeat(41)));
  const bad = checkNewTeam('Bad Id', 'Inventory');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /E-TEAM-001/);
  assert.deepEqual(checkNewTeam(' inventory ', ' Inventory '), {ok: true, key: 'inventory', label: 'Inventory'});
  // the server holds the same rule
  const create = code(read(`${FN}create.xs`));
  assert.match(create, /regex_matches/);
  assert.match(create, /<= 30/);
  assert.match(create, /<= 40/);
});

test('UT-TEAM-01-02: create, rename (key fixed), archive and restore (T-TEAM-01-2)', () => {
  const create = code(read(`${FN}create.xs`));
  assert.match(create, /db\.add team \{/);
  assert.match(create, /E-TEAM-002/, 'a taken id is refused');
  assert.match(create, /team\.created/);
  const rename = code(read(`${FN}rename.xs`));
  assert.match(rename, /data = \{label: /, 'rename writes the label only');
  assert.ok(!/key\s*:/.test(rename.split('db.patch')[1] ?? ''), 'rename never writes the key');
  assert.match(rename, /team\.renamed/);
  const archive = code(read(`${FN}archive.xs`));
  assert.match(archive, /archived: /);
  assert.ok(!/db\.del\s+team\b/.test(archive), 'a team is archived, never deleted');
  assert.match(archive, /team\.archived/);
  assert.match(archive, /team\.restored/);
});

test('UT-TEAM-01-03: add and remove members; a double add is a no-op; one person in two teams (T-TEAM-01-3)', () => {
  const add = code(read(`${FN}add_member.xs`));
  assert.match(add, /db\.add team_member/);
  assert.match(add, /already_member|already/i, 'a second add changes nothing');
  assert.match(add, /team\.member_added/);
  const remove = code(read(`${FN}remove_member.xs`));
  assert.match(remove, /db\.del team_member/);
  assert.match(remove, /team\.member_removed/);
  const table = read('static/tables/team_member.xs');
  assert.match(table, /btree\|unique[^\n]*team_id[^\n]*user_id/, 'unique per (team, user)');
  const teams: Team[] = [
    {id: 1, key: 'inventory', label: 'Inventory', archived: false, members: [{user_id: 2, name: 'Jav', role: 'admin', is_ai: false}]},
    {id: 2, key: 'customer-service', label: 'Customer service', archived: false, members: [{user_id: 2, name: 'Jav', role: 'admin', is_ai: false}]},
  ];
  assert.deepEqual(teamsOf(2, teams), ['Inventory', 'Customer service']);
  const everyone = [
    {user_id: 2, name: 'Jav', role: 'admin', is_ai: false},
    {user_id: 3, name: 'Nick', role: 'admin', is_ai: false},
  ];
  assert.deepEqual(addableMembers(teams[0], everyone).map((m) => m.user_id), [3]);
});

test('UT-TEAM-01-04: only people of this account (T-TEAM-01-4)', () => {
  const add = code(read(`${FN}add_member.xs`));
  assert.match(add, /\$db\.user\.account_id == \$input\.account_id/, 'the person is looked up in THIS account');
  assert.match(add, /E-TEAM-" ~ "004/);
  assert.match(code(read(`${FN}state.xs`)), /\$db\.team\.account_id == \$input\.account_id/);
  for (const f of ['rename', 'archive', 'add_member', 'remove_member']) {
    assert.match(code(read(`${FN}${f}.xs`)), /\$db\.team\.account_id == \$input\.account_id/, `${f} finds the team inside the account`);
  }
});

test('UT-TEAM-01-05: an AI member can be added and is marked; its job description is never touched (T-TEAM-01-5)', () => {
  assert.equal(memberLabel({user_id: 9, name: 'Eli', role: 'member', is_ai: true}), 'Eli (AI member)');
  assert.equal(memberLabel({user_id: 3, name: 'Nick', role: 'admin', is_ai: false}), 'Nick');
  const state = code(read(`${FN}state.xs`));
  assert.match(state, /ai_member_profile|ai_identity/, 'AI members are marked from AIM-1 records');
  for (const f of readdirSync(repo(FN))) {
    const src = code(read(`${FN}${f}`));
    assert.ok(!/db\.(add|patch|del|edit)\s+(ai_member_profile|ai_identity)/.test(src), `${f} never writes an AI profile`);
  }
});

test('UT-TEAM-01-06: the endpoints are admin only and take the account from the login (T-TEAM-01-6)', () => {
  const eps = [
    ['apis/team/739_team_GET.xs', 'team', 'GET', 'team/state'],
    ['apis/team/740_team_POST.xs', 'team', 'POST', 'team/create'],
    ['apis/team/741_team_rename_POST.xs', 'team/rename', 'POST', 'team/rename'],
    ['apis/team/742_team_archive_POST.xs', 'team/archive', 'POST', 'team/archive'],
    ['apis/team/743_team_member_POST.xs', 'team/member', 'POST', 'team/add_member'],
    ['apis/team/744_team_member_remove_POST.xs', 'team/member/remove', 'POST', 'team/remove_member'],
  ];
  for (const [file, path, verb, fn] of eps) {
    const ep = read(file);
    assert.match(ep, new RegExp(`query "${path}" verb=${verb}`), file);
    assert.match(ep, /api_group = "journey-map"/);
    const admin = ep.indexOf('communication/assert_admin');
    const call = ep.indexOf(`function.run "${fn}"`);
    assert.ok(admin > 0 && call > admin, `${file}: the admin check comes first`);
    assert.match(ep, /account_id: \$who\.account_id/, 'the account is the admin\'s own');
    assert.ok(!/int account_id/.test(ep), 'no account input');
  }
});

test('UT-TEAM-01-07: no pipe is named anywhere in team code (T-TEAM-01-7)', () => {
  const files = [...readdirSync(repo(FN)).map((f) => `${FN}${f}`), ...readdirSync(repo('apis/team')).map((f) => `apis/team/${f}`), 'static/tables/team.xs', 'static/tables/team_member.xs', 'webapp/protype-2/src/teams/teamRules.ts'];
  for (const f of files) {
    assert.ok(!/\b(slack|teams_pipe|whatsapp|telegram|sms|email)\b/i.test(code(read(f))), `${f} names a pipe`);
  }
});

test('UT-TEAM-01-08: the Teams screen loads from the server and shows members and AI marks (T-TEAM-01-8)', () => {
  const ui = read('webapp/protype-2/src/teams/TeamsPage.tsx');
  assert.match(ui, /data-testid="teams-page"/);
  assert.match(ui, /testId="team-create"/);
  assert.match(ui, /memberLabel/);
  assert.match(ui, /getTeams/);
  const api = read('webapp/protype-2/src/teams/teamsApi.ts');
  for (const p of ['/team', '/team/rename', '/team/archive', '/team/member', '/team/member/remove']) assert.ok(api.includes(`'${p}'`), p);
  const main = read('webapp/protype-2/src/main.tsx');
  assert.match(main, /\/settings\/teams/);
  assert.match(main, /AccountAdminRoute><AppLayout><TeamsPage/);
  assert.match(read('webapp/protype-2/src/AppLayout.tsx'), /nav-teams/);
});

test('UT-TEAM-01-09: the error codes are catalogued', () => {
  const catalog = JSON.parse(read('webapp/protype-2/src/ops/errorCatalog.json'));
  for (const c of ['E-TEAM-001', 'E-TEAM-002', 'E-TEAM-003', 'E-TEAM-004']) assert.ok(c in catalog, c);
});

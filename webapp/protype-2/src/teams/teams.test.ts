import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {addableMembers, checkNewTeam, destinationOn, memberLabel, membersWithoutAddress, suggestKey, teamsOf, validateKey, validateLabel, type Team} from './teamRules';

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

// TEAM-1 story 02 - a team's destination on each pipe.

test('UT-TEAM-02-01: set a destination - pipe connected, usable id, one per (team, pipe) (T-TEAM-02-1)', () => {
  const set = code(read(`${FN}set_destination.xs`));
  assert.match(set, /\$db\.team\.account_id == \$input\.account_id/, 'the team is found inside the account');
  assert.match(set, /\$db\.comm_channel\.enabled == true/, 'the pipe must be connected');
  assert.match(set, /E-COMM-020/);
  assert.match(set, /communication\/validate_address/, 'the same usable-id rule as addresses and routes');
  assert.match(set, /E-COMM-022/);
  assert.match(set, /db\.patch team_destination/, 'a second save replaces the first');
  assert.match(set, /db\.add team_destination/);
  assert.match(set, /team\.destination_set/);
  assert.match(set, /team\.destination_rejected/);
});

test('UT-TEAM-02-02: remove is safe to repeat and logs only a real removal (T-TEAM-02-2)', () => {
  const rm = code(read(`${FN}remove_destination.xs`));
  assert.match(rm, /db\.del team_destination/);
  assert.match(rm, /removed: \$removed/, 'answers whether anything was removed');
  assert.ok(rm.indexOf('team.destination_removed') > rm.indexOf('if ($removed)'), 'logged only inside the removed branch');
  assert.match(rm, /\$db\.team\.account_id == \$input\.account_id/);
});

test('UT-TEAM-02-03: one row per (team, pipe kind) and the team state carries destinations (T-TEAM-02-3)', () => {
  const table = read('static/tables/team_destination.xs');
  assert.match(table, /btree\|unique[^\n]*team_id[^\n]*channel_kind/);
  assert.ok(!/slack|whatsapp|telegram/i.test(code(table)), 'no pipe has its own column');
  const state = code(read(`${FN}state.xs`));
  assert.match(state, /db\.query team_destination/);
  assert.match(state, /"destinations"/);
  assert.match(state, /\$db\.team_destination\.account_id == \$input\.account_id/);
});

test('UT-TEAM-02-04: the destination endpoints are admin only and take the account from the login (T-TEAM-02-4)', () => {
  const eps = [
    ['apis/team/745_team_destination_POST.xs', 'team/destination', 'team/set_destination'],
    ['apis/team/746_team_destination_remove_POST.xs', 'team/destination/remove', 'team/remove_destination'],
  ];
  for (const [file, path, fn] of eps) {
    const ep = read(file);
    assert.match(ep, new RegExp(`query "${path}" verb=POST`), file);
    assert.match(ep, /api_group = "journey-map"/);
    const admin = ep.indexOf('communication/assert_admin');
    const call = ep.indexOf(`function.run "${fn}"`);
    assert.ok(admin > 0 && call > admin, `${file}: the admin check comes first`);
    assert.match(ep, /account_id: \$who\.account_id/);
    assert.ok(!/int account_id/.test(ep), 'no account input');
  }
});

test('UT-TEAM-02-05: no pipe is named in the new team code (T-TEAM-02-5)', () => {
  const files = ['functions/team/set_destination.xs', 'functions/team/remove_destination.xs', 'apis/team/745_team_destination_POST.xs', 'apis/team/746_team_destination_remove_POST.xs', 'static/tables/team_destination.xs', 'webapp/protype-2/src/teams/TeamsPage.tsx'];
  for (const f of files) {
    assert.ok(!/\b(slack|teams_pipe|whatsapp|telegram|sms|email)\b/i.test(code(read(f))), `${f} names a pipe`);
  }
});

test('UT-TEAM-02-06: who has no address on a pipe (T-TEAM-02-6)', () => {
  const team: Team = {
    id: 1,
    key: 'inventory',
    label: 'Inventory',
    archived: false,
    members: [
      {user_id: 2, name: 'Jav', role: 'admin', is_ai: false},
      {user_id: 3, name: 'Nick', role: 'admin', is_ai: false},
      {user_id: 9, name: 'Eli', role: 'member', is_ai: true},
    ],
    destinations: [{channel_kind: 'pipe_a', destination: 'C1'}],
  };
  const people = [
    {user_id: 2, addresses: {pipe_a: 'U2'}},
    {user_id: 3, addresses: {pipe_b: 'X'}},
  ];
  assert.equal(destinationOn(team, 'pipe_a'), 'C1');
  assert.equal(destinationOn(team, 'pipe_b'), '');
  assert.deepEqual(membersWithoutAddress(team, 'pipe_a', people).map((m) => m.user_id), [3], 'AI members are not listed');
  assert.deepEqual(membersWithoutAddress(team, 'pipe_b', people).map((m) => m.user_id), [2]);
});

test('UT-TEAM-02-07: the Teams screen shows destinations and missing addresses (T-TEAM-02-7)', () => {
  const ui = read('webapp/protype-2/src/teams/TeamsPage.tsx');
  assert.match(ui, /data-testid="team-destinations"/);
  assert.match(ui, /setTeamDestination/);
  assert.match(ui, /removeTeamDestination/);
  assert.match(ui, /membersWithoutAddress/);
  assert.match(ui, /loadDestinationChoices/);
  const api = read('webapp/protype-2/src/teams/teamsApi.ts');
  for (const p of ['/team/destination', '/team/destination/remove']) assert.ok(api.includes(`'${p}'`), p);
});

// TEAM-1 story 03 - rules can name a team.

test('UT-TEAM-03-01: a rule may name a team by its fixed id; the shape is the same in both twins (T-TEAM-03-1)', async () => {
  const {validateRule} = await import('../communication/ruleValidation');
  const {isTeamAudience, teamKeyOf, audienceLabel, AUDIENCES} = await import('../communication/ruleCatalog');
  const base = {kind: 'push', trigger: 'step.blocked', audience: 'team:inventory', expected_action: 'resolve_block', urgency: 'now', message: '{step} is blocked'};
  assert.equal(validateRule(base).ok, true);
  assert.equal(validateRule({...base, audience: 'team:Inventory'}).code, 'E-COMM-003');
  assert.equal(validateRule({...base, audience: 'team:'}).code, 'E-COMM-003');
  assert.equal(isTeamAudience('team:customer-service'), true);
  assert.equal(teamKeyOf('team:inventory'), 'inventory');
  assert.equal(audienceLabel('team:inventory', {inventory: 'Inventory'}), 'the Inventory team');
  assert.ok(!(AUDIENCES as readonly string[]).some((a) => a.startsWith('team')), 'the fixed list stays the fixed list');
  const server = code(read('functions/communication/validate_rule.xs'));
  assert.ok(server.includes('"/^team:[a-z0-9][a-z0-9-]{0,29}$/"'), 'the server checks the same shape');
});

test('UT-TEAM-03-02: the matcher turns a team into its members at that moment, in the job account (T-TEAM-03-2)', () => {
  const src = code(read('functions/communication/resolve_audience.xs'));
  assert.match(src, /\$db\.team\.account_id == \$job\.account_id && \$db\.team\.key == \$team_key/, 'the team is found in the job account by its key');
  assert.match(src, /\$found_archived != true/, 'an archived team tells nobody');
  assert.match(src, /\$db\.team_member\.account_id == \$job\.account_id/);
  const members = src.indexOf('db.query team_member');
  const tenancy = src.indexOf('where = $db.user.id in $candidate_ids');
  assert.ok(members > 0 && tenancy > members, 'members pass through the same tenancy filter');
  assert.match(src, /team_usable: \$team_usable/);
});

test('UT-TEAM-03-03: nobody in the team falls back like any empty audience (T-TEAM-03-3)', () => {
  const src = code(read('functions/communication/match_event.xs'));
  const resolve = src.indexOf('communication/resolve_audience');
  const pick = src.indexOf('communication/pick_recipients', resolve);
  assert.ok(resolve > 0 && pick > resolve, 'a team goes through the same pick (actor dropped, fallback R-05)');
  assert.match(src, /people: \$aud\.people, actor_user_id: \$actor_id, fallback_user_id: \$policy\.fallback_user_id/);
});

test('UT-TEAM-03-04: publish refuses a rule naming an unknown or archived team (T-TEAM-03-4)', async () => {
  const {communicationFindings} = await import('../communication/gateFindings');
  const rule = {rule_key: 'r1', stage_key: 's1', kind: 'push', trigger: 'step.blocked', reason_code: '', audience: 'team:inventory', expected_action: 'resolve_block', urgency: 'now', topic: '', message: '{step} blocked'};
  const stages = [{key: 's1'}];
  const ok = communicationFindings({stages, rules: [rule], communicationRowCount: 1, kind: 'action', teamKeys: ['inventory']});
  assert.equal(ok.blockers.length, 0);
  const bad = communicationFindings({stages, rules: [rule], communicationRowCount: 1, kind: 'action', teamKeys: ['customer-service']});
  assert.equal(bad.blockers[0].error_code, 'E-TEAM-005');
  const unchecked = communicationFindings({stages, rules: [rule], communicationRowCount: 1, kind: 'action'});
  assert.equal(unchecked.blockers.length, 0, 'older callers without the team list are unchanged');
  const server = code(read('functions/communication/gate_findings.xs'));
  assert.match(server, /COMM_TEAM_UNKNOWN/);
  assert.match(server, /\$input\.check_teams/);
  const gate = code(read('functions/pub/evaluate_gate.xs'));
  assert.match(gate, /team_keys\s*: \$comm_team_keys/);
  assert.match(gate, /\$ct\.archived != true/, 'only active teams count');
  const catalog = JSON.parse(read('webapp/protype-2/src/ops/errorCatalog.json'));
  assert.ok('E-TEAM-005' in catalog);
});

test('UT-TEAM-03-05: a team rule is sent to the team place on a pipe first (T-TEAM-03-5)', () => {
  const deliver = code(read('functions/communication/deliver.xs'));
  assert.match(deliver, /function\.run "team\/place_for_notification"/);
  assert.match(deliver, /\(\$team_destination != ""\) \? \$team_destination : \$route_destination/, 'team place, then topic route');
  const place = code(read('functions/team/place_for_notification.xs'));
  assert.match(place, /journey_map_version/, 'the rule is read from the pinned version, never the draft');
  assert.ok(!/journey_cell/.test(place));
  assert.match(place, /escalated_from/, 'an escalation never goes to the team place');
  assert.match(place, /\$db\.team\.account_id == \$account_id/);
  // A held or failed send tried again goes to the same place as the first send (the two files stay in step).
  const retry = code(read('functions/communication/retry_delivery.xs'));
  assert.match(retry, /function\.run "team\/place_for_notification"/);
  assert.match(retry, /\(\$team_destination != ""\) \? \$team_destination : \$route_destination/);
});

test('UT-TEAM-03-06: still no pipe name in the communication core or the team code (T-TEAM-03-6)', () => {
  for (const f of ['functions/communication/resolve_audience.xs', 'functions/communication/gate_findings.xs', 'functions/communication/deliver.xs', 'functions/communication/validate_rule.xs', 'functions/team/place_for_notification.xs']) {
    assert.ok(!/\b(slack|teams|whatsapp|telegram|sms|email)\b/i.test(code(read(f))), `${f} names a pipe`);
  }
});

test('UT-TEAM-03-07: the rule editor offers the account active teams (T-TEAM-03-7)', () => {
  const ui = read('webapp/protype-2/src/communication/CommunicationCellEditor.tsx');
  assert.match(ui, /getTeams/);
  assert.match(ui, /!t\.archived/);
  assert.match(ui, /teamAudience\(t\.key\)/);
  assert.match(ui, /\(not found\)/, 'a rule naming a missing team still shows it');
});

// TEAM-1 story 04 - support and maps know about teams.

test('UT-TEAM-04-01: R-05 says a team can be the reason, the same in all three places (T-TEAM-04-1)', async () => {
  const {reasonFor} = await import('../communication/supportRules');
  const r = reasonFor('R-05');
  assert.match(r.plain, /team it names is empty or archived/);
  assert.match(r.fix, /Settings > Teams/);
  assert.ok(read('functions/communication/reason_catalog.xs').includes(r.plain), 'the server says the same words');
  assert.match(read('product/stories/Epic-34/COMM-1-communication/SUPPORT.md'), /team it names is empty or archived/);
});

test('UT-TEAM-04-02: Why not? shows the person\'s teams, read on the server inside the account (T-TEAM-04-2)', async () => {
  const {personTeamsText} = await import('../communication/supportRules');
  assert.match(personTeamsText([]), /Not in any team/);
  assert.match(personTeamsText(['Inventory', 'Customer service']), /In teams now: Inventory, Customer service/);
  const fn = code(read('functions/communication/explain.xs'));
  assert.match(fn, /\$db\.team_member\.account_id == \$input\.account_id && \$db\.team_member\.user_id == \$input\.user_id/);
  assert.match(fn, /\$pt\.archived != true/, 'only active teams');
  assert.match(fn, /person_teams: \$person_teams/);
  assert.ok(!/db\.(add|patch|del)\s+team/.test(fn), 'read-only');
  const ui = read('webapp/protype-2/src/health/CommunicationPanel.tsx');
  assert.match(ui, /data-testid="comm-explain-teams"/);
  assert.match(ui, /personTeamsText/);
});

test('UT-TEAM-04-03: the playbook and the maps doc explain teams (T-TEAM-04-3)', () => {
  const support = read('product/stories/Epic-34/COMM-1-communication/SUPPORT.md');
  assert.match(support, /### Teams \(TEAM-1\)/);
  assert.match(support, /\| 6b \| If the rule names a team/);
  assert.match(support, /E-TEAM-005/);
  const maps = read('product/stories/Epic-34/COMM-1-communication/MAPS.md');
  assert.match(maps, /TEAM-1 \(2026-11-30\): teams in these maps/);
});

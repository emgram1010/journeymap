// COMM-1 story 06 - the in-app notice list, people's addresses, the pipe plug-in rule.
// Written before the code (CLAUDE.md build protocol). noticeFixtures.json holds the golden cases both twins
// run: this file (app) and communication/render_message (backend, through runWorkspaceFunction).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import fixtures from './noticeFixtures.json' with {type: 'json'};
import {badgeLabel, deadlineLabel, flaggedNoOutsideAddress, renderMessage, sortNotices, validateAddress} from './noticesModel';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

for (const c of fixtures.render_cases) {
  test(`UT-COMM-06 render: ${c.name}`, () => {
    assert.equal(renderMessage(c.template, c.values), c.expect);
  });
}

for (const c of fixtures.deadline_cases) {
  test(`UT-COMM-06 deadline: ${c.expect || '(none)'}`, () => {
    assert.equal(deadlineLabel(c.deadline, c.now), c.expect);
  });
}

for (const c of fixtures.badge_cases) {
  test(`UT-COMM-06 badge: ${c.count}`, () => {
    assert.equal(badgeLabel(c.count), c.expect);
  });
}

test('UT-COMM-06-A: the list is sorted by deadline, no deadline last, ties by who opened first', () => {
  const sorted = sortNotices(fixtures.sort_cases.items);
  assert.deepEqual(sorted.map((n) => n.id), fixtures.sort_cases.expect_ids);
});

test('UT-COMM-06-A2: sorting does not change the list it was given', () => {
  const before = fixtures.sort_cases.items.map((n) => n.id);
  sortNotices(fixtures.sort_cases.items);
  assert.deepEqual(fixtures.sort_cases.items.map((n) => n.id), before);
});

for (const c of fixtures.address_cases) {
  test(`UT-COMM-06 address: ${c.name}`, () => {
    const r = validateAddress(c.address);
    assert.equal(r.ok, c.ok);
    if (c.ok && 'trimmed' in c) assert.equal(r.address, c.trimmed);
    if (!c.ok) assert.ok(r.message.includes('(E-COMM-022)'), 'a refused address carries its code');
  });
}

for (const c of fixtures.people_cases) {
  test(`UT-COMM-06 people: ${c.name}`, () => {
    assert.equal(flaggedNoOutsideAddress(c.person, c.connected), c.flagged);
  });
}

// ── backend shape ────────────────────────────────────────────────────────────────────────────

test('UT-COMM-06-B: T-COMM-GATE-1 - no pipe name appears in the core', () => {
  // A pipe's kind (slack and any later one) is named only in communication/pipe/*, its own screen and its tests.
  // in_app is the one kind the core knows (it is the base every other pipe falls back to).
  // Story 07 refines the rule exactly as the plug-in rule says: a pipe is named in its own folder, in the ONE registry
  // (pipe_kinds.xs, one entry per pipe) and in its own settings doors (apis/communication/<n>_communication_<pipe>_*.xs).
  const own = (f: string) => {
    const n = f.replace(/\\/g, '/');
    return n.includes('/communication/pipe/') || n.endsWith('/functions/communication/pipe_kinds.xs') || /\/apis\/communication\/\d+_communication_slack_/.test(n);
  };
  const core = walk(path.join(ROOT, 'functions/communication'))
    .concat(walk(path.join(ROOT, 'apis/communication')))
    .filter((f) => !own(f));
  for (const f of core) {
    // "Settings > Teams" is the name of a page (TEAM-1), not the Teams pipe, so it is taken out first.
    const src = fs.readFileSync(f, 'utf8').replace(/\/\/[^\n]*/g, '').replace(/Settings > Teams/g, '');
    assert.ok(!/\b(slack|teams|whatsapp|sms|email_pipe)\b/i.test(src), `${path.basename(f)} names an outside pipe`);
  }
});

test('UT-COMM-06-C: a pipe is a plug-in - the adapter contract is four functions in one folder', () => {
  const dir = path.join(ROOT, 'functions/communication/pipe');
  assert.ok(fs.existsSync(path.join(dir, 'dispatch.xs')), 'the one place kinds are mapped to adapters');
  assert.ok(fs.existsSync(path.join(dir, 'in_app/send.xs')), 'the in-app adapter');
  const adapter = fs.readFileSync(path.join(dir, 'in_app/send.xs'), 'utf8');
  for (const key of ['ok', 'message_id', 'reason']) assert.ok(adapter.includes(key), `the adapter answers ${key}`);
});

test('UT-COMM-06-D: every delivery attempt writes a row; in-app is always delivered first', () => {
  const src = read('functions/communication/deliver.xs').replace(/\/\/[^\n]*/g, '');
  assert.ok(src.includes('db.add notification_delivery'), 'a row per attempt');
  const inApp = src.indexOf('"in_app"');
  const outside = src.indexOf('communication/pipe/dispatch');
  assert.ok(inApp > 0 && outside > inApp, 'in-app is delivered before any outside pipe is tried');
  assert.ok(src.includes('"R-06"') && src.includes('"R-09"'), 'a missing address (R-06) and a failed pipe (R-09) are traced');
});

test('UT-COMM-06-E: delivery never breaks the matcher', () => {
  const src = read('functions/communication/open_notification.xs');
  const call = src.indexOf('communication/deliver');
  assert.ok(call > 0, 'open_notification hands each new notification to deliver');
  assert.ok(src.lastIndexOf('try_catch', call) > 0, 'inside try_catch');
});

test('UT-COMM-06-F: the notice list is filtered by the caller on the server, from the login', () => {
  const src = read('apis/communication/721_communication_notices_GET.xs');
  assert.ok(src.includes('$auth.id'), 'the recipient is the caller');
  assert.ok(!/recipient_user_id\s*\?/.test(src) && !src.includes('user_id?'), 'no user id can be sent in');
});

test('UT-COMM-06-G: the notice list has no dynamic route beside it', () => {
  const files = fs.readdirSync(path.join(ROOT, 'apis/communication')).filter((f) => /_notices/.test(f));
  for (const f of files) {
    const q = fs.readFileSync(path.join(ROOT, 'apis/communication', f), 'utf8').match(/^query "([^"]+)"/m)?.[1] ?? '';
    assert.ok(!q.includes('{'), `${f} (${q}) must not be a dynamic route next to the list`);
  }
});

test('UT-COMM-06-H: every channel, address and route endpoint is admin-only', () => {
  for (const f of fs.readdirSync(path.join(ROOT, 'apis/communication'))) {
    if (!/_(channels|people|address|topic-routes)/.test(f)) continue;
    assert.ok(read(`apis/communication/${f}`).includes('communication/assert_admin'), `${f} calls the admin guard`);
  }
});

test('UT-COMM-06-I: an address is stored against the lasting login, one row per (account, person, pipe)', () => {
  const t = read('static/tables/comm_address.xs');
  assert.ok(/btree\|unique[^\n]*account_id[^\n]*user_id[^\n]*channel_kind/.test(t), 'unique on account + user + pipe');
});

test('UT-COMM-06-J: a pipe with any delivery is switched off, never deleted', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'apis/communication/__delete_channel')), 'no delete route for a pipe');
  const files = fs.readdirSync(path.join(ROOT, 'apis/communication')).filter((f) => /_channels/.test(f));
  for (const f of files) assert.ok(!/verb=DELETE/.test(read(`apis/communication/${f}`)), `${f} must not delete a pipe`);
});

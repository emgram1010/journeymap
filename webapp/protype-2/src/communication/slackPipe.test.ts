import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {
  buildSlackText,
  gaveUp,
  looksLikeBotToken,
  needsReconnect,
  plainSlackError,
  retryAfterMinutes,
  retryDue,
  slackMessageId,
  threadRootFrom,
} from './slackRules';

// COMM-1 story 07 - the Slack pipe: connect, test, send (thread, route, mention), retries, key safety (S-1).

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const code = (s: string) => s.replace(/\/\/.*$/gm, '');
const SLACK = 'functions/communication/pipe/slack/';

test('UT-COMM-07-01: retries come after 1, 5 and 15 minutes, then it gives up (T-COMM-07-6)', () => {
  assert.equal(retryAfterMinutes(1), 1);
  assert.equal(retryAfterMinutes(2), 5);
  assert.equal(retryAfterMinutes(3), 15);
  assert.equal(retryAfterMinutes(4), null);
  assert.equal(retryDue(1, 0.5), false);
  assert.equal(retryDue(1, 1), true);
  assert.equal(retryDue(2, 4), false);
  assert.equal(retryDue(3, 15), true);
  assert.equal(retryDue(4, 999), false);
  assert.equal(gaveUp(4), true);
  assert.equal(gaveUp(3), false);
  const worker = code(read('functions/communication/worker_retry_sends.xs'));
  for (const ms of ['60000', '300000', '900000']) assert.ok(worker.includes(ms), `worker waits ${ms} ms`);
  assert.match(worker, /communication\/retry_delivery/, 'a retry is the same single attempt as Try again');
  assert.match(worker, /delivery\.gave_up/);
  assert.match(worker, /auto_retry/, 'only pipes that say auto_retry in the registry are retried');
  assert.ok(!/slack/i.test(worker), 'the worker names no pipe');
  assert.match(code(read('functions/communication/pipe_kinds.xs')), /kind: "slack"[^}]*auto_retry: true/);
  assert.match(worker, /auto_retry/, 'only pipes that say auto_retry in the registry are retried');
  assert.ok(!/slack/i.test(worker), 'the worker names no pipe');
  assert.match(code(read('functions/communication/pipe_kinds.xs')), /kind: "slack"[^}]*auto_retry: true/);
  assert.match(code(read('functions/communication/worker_run.xs')), /communication\/worker_retry_sends/, 'the worker runs the retry part');
});

test('UT-COMM-07-02: Slack error codes become plain words; a refused key means reconnect (T-COMM-07-7)', () => {
  assert.equal(needsReconnect('token_revoked'), true);
  assert.equal(needsReconnect('invalid_auth'), true);
  assert.equal(needsReconnect('not_in_channel'), false);
  assert.match(plainSlackError('not_in_channel'), /\/invite @Emgram/);
  assert.match(plainSlackError('token_revoked'), /reconnect/i);
  assert.match(plainSlackError('ratelimited'), /slow down/i);
  assert.match(plainSlackError('something_odd'), /^Slack said: something_odd$/);
  assert.equal(plainSlackError(''), '');
  const send = read(`${SLACK}send.xs`);
  for (const w of ['The Emgram app is not in that channel', 'Slack asked us to slow down', 'Slack refused the saved key']) {
    assert.ok(send.includes(w), `send.xs says: ${w}`);
  }
});

test('UT-COMM-07-03: the message is built from the envelope only, mentions in a channel, not in a DM (T-COMM-07-4, -9)', () => {
  const env = {title: 'Needs you: Order 7', body: 'Step blocked: https://app/x', expected_action: 'resolve_block', deadline_at: Date.UTC(2026, 11, 1, 15, 30)};
  const channel = buildSlackText(env, {destination: 'C1', personId: 'U9'});
  assert.ok(channel.startsWith('<@U9> *Needs you: Order 7*\n'));
  assert.match(channel, /To do: resolve block/);
  assert.match(channel, /By: 2026-12-01 15:30 UTC/);
  const dm = buildSlackText(env, {destination: '', personId: 'U9'});
  assert.ok(dm.startsWith('*Needs you: Order 7*\n'), 'no mention in a direct message');
  const send = code(read(`${SLACK}send.xs`));
  for (const f of ['title', 'body', 'link', 'expected_action', 'deadline_at']) assert.ok(send.includes(`"${f}"`), `reads envelope.${f}`);
  assert.ok(!/customer|phone|email|address_line/i.test(send), 'nothing customer-like is read');
  assert.match(send, /unfurl_links/, 'link previews are off');
});

test('UT-COMM-07-04: one thread per job per destination; the message id carries what replies need (T-COMM-07-5)', () => {
  assert.equal(slackMessageId('C1', '100.1', ''), 'slack:C1:100.1:100.1');
  assert.equal(slackMessageId('C1', '200.2', '100.1'), 'slack:C1:200.2:100.1');
  assert.equal(threadRootFrom('slack:C1:200.2:100.1', 'C1'), '100.1');
  assert.equal(threadRootFrom('slack:C2:200.2:100.1', 'C1'), '', 'another channel is not the thread');
  const send = code(read(`${SLACK}send.xs`));
  assert.match(send, /thread_ts/);
  assert.match(send, /notification_delivery/, 'the thread is found from earlier deliveries');
  assert.match(send, /work_item_id/, 'the same JOB');
  assert.match(send, /"slack:" ~ \$channel ~ ":"/);
});

test('UT-COMM-07-05: the key is sealed, never returned, never logged, never in an event (T-COMM-07-1, -8, S-1)', () => {
  const connect = read(`${SLACK}connect.xs`);
  const connectCode = code(connect);
  assert.match(connectCode, /copilot\/login_seal/, 'sealed with the existing pattern');
  assert.match(connectCode, /sealed_key: \$sealed\.sealed/);
  const response = connectCode.slice(connectCode.lastIndexOf('response ='));
  assert.deepEqual(response.match(/key|token|sealed|candidate/gi), null, 'connect answers with no key');
  for (const f of [`${SLACK}connect.xs`, `${SLACK}disconnect.xs`, `${SLACK}test.xs`, `${SLACK}call.xs`, `${SLACK}send.xs`, `${SLACK}directory.xs`]) {
    const src = code(read(f));
    for (const m of src.matchAll(/metadata\s*:\s*\{([^}]*)\}/g)) {
      assert.ok(!/\$(token|sealed|candidate|auth_header|headers|input\.key|seal_key)/.test(m[1]), `${f}: an event carries no key (${m[1]})`);
    }
    for (const m of src.matchAll(/message\s*:\s*"([^"]*)"/g)) assert.ok(!/xoxb/.test(m[1]));
  }
  const call = code(read(`${SLACK}call.xs`));
  const callResponse = call.slice(call.lastIndexOf('response ='));
  assert.deepEqual(callResponse.match(/token|sealed|header/gi), null, 'the call answer never carries the key');
  assert.match(read(`${SLACK}call.xs`), /trace: true/, 'the do-not-trace warning is written down');
  const table = read('static/tables/comm_channel_secret.xs');
  assert.match(table, /sealed_key\?[\s\S]{0,40}sensitive = true/);
});

test('UT-COMM-07-06: a bad key is refused in plain words before anything is stored (T-COMM-07-2)', () => {
  assert.equal(looksLikeBotToken('xoxb-123456789012345678901'), true);
  assert.equal(looksLikeBotToken('xapp-123456789012345678901'), false, 'the app token is not the bot token');
  assert.equal(looksLikeBotToken(' abc '), false);
  const connect = code(read(`${SLACK}connect.xs`));
  assert.ok(connect.indexOf('api.request') > 0, 'connect checks the key with Slack');
  assert.ok(connect.indexOf('api.request') < connect.indexOf('comm_channel_secret {'), 'the check comes before any store');
  assert.match(read(`${SLACK}connect.xs`), /slack\.com\/api\/auth\.test/);
  assert.match(connect, /E-COMM-" ~ "021/);
  assert.match(connect, /xoxb-/);
});

test('UT-COMM-07-07: Replace overwrites the sealed key in one save; Disconnect destroys it and keeps addresses (S-1, T-COMM-07-10)', () => {
  const connect = code(read(`${SLACK}connect.xs`));
  assert.match(connect, /db\.patch comm_channel_secret/, 'replace patches the existing row');
  assert.match(connect, /channel\.key_replaced/);
  assert.match(connect, /db\.transaction/);
  const disc = code(read(`${SLACK}disconnect.xs`));
  assert.match(disc, /db\.del comm_channel_secret/, 'the sealed key row is deleted, not blanked');
  assert.ok(!/db\.del comm_address|db\.del comm_topic_route/.test(disc), 'addresses and routes are kept');
  assert.match(disc, /enabled: false/, 'sends stop at once');
  assert.match(disc, /channel\.revoked/);
});

test('UT-COMM-07-08: a refused key switches the pipe off once and logs one event (T-COMM-07-7)', () => {
  const call = code(read(`${SLACK}call.xs`));
  assert.match(call, /invalid_auth,token_revoked,account_inactive,not_authed,token_expired/);
  assert.match(call, /enabled == true/, 'only when the pipe was still on, so one event, not one per message');
  assert.match(call, /channel\.needs_reconnect/);
  assert.match(call, /E-COMM-026/);
  const state = code(read('functions/communication/channels_state.xs'));
  assert.match(state, /needs_reconnect/);
});

test('UT-COMM-07-09: Send test goes only to the admin own address (T-COMM-07-3)', () => {
  const t = code(read(`${SLACK}test.xs`));
  assert.match(t, /\$input\.user_id/);
  assert.match(t, /comm_address/);
  assert.ok(!/destination: \$/.test(t), 'a test never uses a topic route');
  assert.match(t, /E-COMM-" ~ "022/);
  assert.match(t, /channel\.test_sent/);
});

test('UT-COMM-07-10: the pipe plugs in as the plug-in rule says (one registry entry, one dispatch branch, one folder)', () => {
  assert.match(code(read('functions/communication/pipe_kinds.xs')), /kind: "slack"/);
  assert.match(code(read('functions/communication/pipe/dispatch.xs')), /communication\/pipe\/slack\/send/);
  for (const core of ['match_event', 'open_notification', 'select_rules', 'pick_recipients', 'resolve_audience', 'write_trace', 'close_for_event']) {
    assert.ok(!/slack/i.test(code(read(`functions/communication/${core}.xs`))), `${core} knows no pipe by name`);
  }
  const deliver = code(read('functions/communication/deliver.xs'));
  assert.ok(!/slack/i.test(deliver), 'deliver names no pipe');
  assert.match(deliver, /account_id: \$v\.account_id/, 'deliver passes the account to the pipe');
});

test('UT-COMM-07-11: a routed topic is sent to its destination with or without a personal address, and the row records where it went (story 06 review 1)', () => {
  const d = code(read('functions/communication/deliver.xs'));
  assert.match(d, /\$has_target = |value = \$is_outside && \(\(\$addr != ""\) \|\| \(\$destination != ""\)\)/);
  assert.match(d, /address\s*:\s*\$recorded_to/);
  assert.match(d, /\$destination != "" \? \$destination : \$addr|\(\$destination != ""\) \? \$destination : \$addr/);
  const r = code(read('functions/communication/retry_delivery.xs'));
  assert.match(r, /\$recorded_to/);
});

test('UT-COMM-07-12: the four endpoints are admin only and the key is never an answer (S-1)', () => {
  const eps = [
    ['apis/communication/735_communication_slack_connect_POST.xs', 'communication/slack/connect', 'communication/pipe/slack/connect'],
    ['apis/communication/736_communication_slack_disconnect_POST.xs', 'communication/slack/disconnect', 'communication/pipe/slack/disconnect'],
    ['apis/communication/737_communication_slack_test_POST.xs', 'communication/slack/test', 'communication/pipe/slack/test'],
    ['apis/communication/738_communication_slack_directory_GET.xs', 'communication/slack/directory', 'communication/pipe/slack/directory'],
  ];
  for (const [file, path, fn] of eps) {
    const ep = read(file);
    assert.match(ep, new RegExp(`query "${path}" verb=`), file);
    assert.match(ep, /api_group = "journey-map"/);
    const admin = ep.indexOf('communication/assert_admin');
    const call = ep.indexOf(`function.run "${fn}"`);
    assert.ok(admin > 0 && call > admin, `${file}: the admin check comes first`);
    assert.match(ep, /account_id: \$who\.account_id/, 'the account is the admin\'s own, never an input');
  }
  assert.match(read(eps[0][0]), /sensitive = true/, 'the pasted key field is marked sensitive');
});

test('UT-COMM-07-13: the error codes for this story are catalogued', () => {
  const catalog = JSON.parse(read('webapp/protype-2/src/ops/errorCatalog.json'));
  for (const c of ['E-COMM-020', 'E-COMM-021', 'E-COMM-022', 'E-COMM-026']) assert.ok(c in catalog, c);
});

test('UT-COMM-07-14: the Slack panel never keeps or shows the key and offers connect, replace, test and disconnect (T-COMM-07-1, S-1)', () => {
  const ui = read('webapp/protype-2/src/communication/channels/SlackSection.tsx');
  assert.match(ui, /type="password"/, 'the key field is masked');
  assert.match(ui, /setKey\(''\)/, 'the field is cleared the moment the key is sent');
  for (const id of ['comm-slack-connect', 'comm-slack-test', 'comm-slack-disconnect', 'comm-slack-state', 'comm-slack-use-server-key']) assert.ok(ui.includes(id), id);
  assert.ok(!/localStorage|sessionStorage|console\.log/.test(ui), 'the key is never stored or logged in the browser');
  const page = read('webapp/protype-2/src/communication/channels/ChannelsPage.tsx');
  assert.match(page, /SlackSection/);
  const api = read('webapp/protype-2/src/communication/communicationApi.ts');
  for (const p of ['/communication/slack/connect', '/communication/slack/disconnect', '/communication/slack/test', '/communication/slack/directory']) assert.ok(api.includes(p), p);
});

test('UT-COMM-07-15: quiet hours hold and the hourly cap apply to outside pipes, never to in-app (Opus review)', () => {
  const d = code(read('functions/communication/deliver.xs'));
  assert.match(d, /communication\/is_quiet/);
  assert.match(d, /communication\/policy_for/);
  assert.match(d, /hourly_cap/);
  assert.match(d, /"held"/);
  assert.match(d, /"capped"/);
  assert.match(d, /"R-07"/);
  assert.match(d, /"R-11"/);
  assert.match(d, /\$is_now == false/, 'urgency now is never held or capped');
  assert.ok(d.indexOf('"in_app"') < d.indexOf('communication/is_quiet'), 'the in-app notice is delivered before any hold is decided');
  const r = code(read('functions/communication/retry_delivery.xs'));
  assert.match(r, /\$last_result == "held"/, 'a held send can be released');
  const w = code(read('functions/communication/worker_retry_sends.xs'));
  assert.match(w, /result == "held"/);
  assert.match(w, /communication\/is_quiet/, 'released only when quiet hours are over');
  assert.match(w, /released/);
  assert.ok(!/slack/i.test(w), 'still names no pipe');
});

test('UT-COMM-07-16: Replace with another workspace is reported; Slack gets a full link only when the app address is known (Opus review)', () => {
  const c = code(read('functions/communication/pipe/slack/connect.xs'));
  assert.match(c, /workspace_changed/);
  const s = code(read('functions/communication/pipe/slack/send.xs'));
  assert.match(s, /APP_BASE_URL/);
  assert.match(s, /Open: /);
  const ui = read('webapp/protype-2/src/communication/channels/SlackSection.tsx');
  assert.match(ui, /workspace_changed/);
});

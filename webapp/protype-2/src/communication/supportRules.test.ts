import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {
  REASONS,
  LIFE_WORDS,
  NO_EVENT_TEXT,
  TRACE_FIELDS_ALLOWED,
  bundleHasForbidden,
  lineText,
  reasonFor,
  workerState,
} from './supportRules';

// COMM-1 story 09 - support: the "why not?" lookup, the Health panel, Try again, the AI tool, the bundle.

const repo = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(repo(path), 'utf8');
const code = (s: string) => s.replace(/\/\/.*$/gm, '');

const codesIn = (text: string) => [...new Set([...text.matchAll(/R-\d\d/g)].map((m) => m[0]))].sort();

test('UT-COMM-09-01: every reason has plain words, who fixes it and the fix (T-COMM-09-1)', () => {
  assert.equal(REASONS.length, 14);
  for (const r of REASONS) {
    assert.match(r.code, /^R-\d\d$/);
    assert.ok(r.plain.length > 10, r.code);
    assert.ok(r.who.length > 0, r.code);
    assert.ok(r.fix.length > 0, r.code);
  }
  assert.match(reasonFor('R-10').who, /not a system fault|The person/i);
  assert.match(reasonFor('R-10').fix, /not a system fault/i, 'R-10 says plainly it is not a fault');
  assert.equal(reasonFor('R-99').plain, 'Unknown reason.');
  assert.match(reasonFor('matched').plain, /notice was opened/i);
});

test('UT-COMM-09-02: a detail is shown in brackets, nothing else is added', () => {
  assert.equal(lineText('R-09', 'slack'), `${reasonFor('R-09').plain} (slack)`);
  assert.equal(lineText('R-02', ''), reasonFor('R-02').plain);
});

test('UT-COMM-09-03: "no event recorded" points at Execution and Health (T-COMM-09-2)', () => {
  assert.match(NO_EVENT_TEXT, /No event was recorded for this step/);
  assert.match(NO_EVENT_TEXT, /Execution/);
  assert.match(NO_EVENT_TEXT, /Health/);
});

test('UT-COMM-09-04: the worker is red after 10 minutes and says so first', () => {
  const now = 1_800_000_000_000;
  assert.equal(workerState(now - 30_000, now).state, 'ok');
  assert.equal(workerState(now - 9 * 60_000, now).state, 'ok');
  assert.equal(workerState(now - 10 * 60_000, now).state, 'stopped');
  assert.match(workerState(now - 25 * 60_000, now).text, /stopped: last ran 25 minutes ago/);
  assert.equal(workerState(0, now).state, 'never');
});

test('UT-COMM-09-05: reasons agree in SUPPORT.md, the TypeScript catalog and the server catalog (T-COMM-09-6)', () => {
  const support = read('product/stories/Epic-34/COMM-1-communication/SUPPORT.md');
  const section3 = support.split('## 3.')[1].split('## 4.')[0];
  const inDoc = [...new Set([...section3.matchAll(/^\| (R-\d\d) \|/gm)].map((m) => m[1]))].sort();
  const inTs = REASONS.map((r) => r.code).sort();
  const server = read('functions/communication/reason_catalog.xs');
  const inServer = codesIn(code(server));
  assert.deepEqual(inTs, inDoc, 'TypeScript catalog = SUPPORT.md');
  assert.deepEqual(inServer, inDoc, 'server catalog = SUPPORT.md');
  for (const word of Object.keys(LIFE_WORDS)) assert.ok(server.includes(`"${word}"`), `server catalog has ${word}`);
  // Every reason code the matcher and the worker can write is in the catalog.
  const used = new Set<string>();
  for (const f of ['match_event', 'open_notification', 'deliver', 'pick_recipients', 'select_rules', 'resolve_audience']) {
    for (const m of code(read(`functions/communication/${f}.xs`)).matchAll(/"(R-\d\d)"/g)) used.add(m[1]);
  }
  for (const c of used) assert.ok(inTs.includes(c), `${c} is written by the engine but not in the catalog`);
});

test('UT-COMM-09-06: explain is ONE read-only function, scoped by account, limited to 200 lines (T-COMM-09-1, -7)', () => {
  const fn = read('functions/communication/explain.xs');
  assert.ok(!/db\.(add|patch|del)\s+notification/.test(code(fn)), 'it only reads the trace');
  assert.match(code(fn), /db\.query notification_trace/);
  assert.match(code(fn), /\$db\.notification_trace\.account_id == \$input\.account_id/, 'every query is scoped by account');
  assert.match(code(fn), /sort = \{notification_trace\.id: "desc"\}/, 'newest first');
  assert.match(code(fn), /200/);
  assert.match(code(fn), /communication\/reason_catalog/);
  assert.match(code(fn), /NO_EVENT|No event was recorded for this step/);
  const literals = [...code(fn).matchAll(/"([^"\r\n]*)"/g)].map((m) => m[1]);
  assert.deepEqual(literals.filter((l) => l.includes('|')), [], 'no | inside a string literal');
});

test('UT-COMM-09-15: person + job includes the recipient-0 "nobody was told" lines (Opus review)', () => {
  const fn = code(read('functions/communication/explain.xs'));
  assert.match(fn, /\$has_scope && \$db\.notification_trace\.recipient_user_id == 0/);
  assert.ok(!/\? \(\([^)]*\) \?/.test(fn), 'no nested ternary');
});

test('UT-COMM-09-07: the explain output carries ids and codes, never message text or an address (T-COMM-09-7)', () => {
  const fn = code(read('functions/communication/explain.xs'));
  for (const f of ['address', 'message', 'body']) {
    assert.ok(!new RegExp(`\\b${f}\\s*:`).test(fn.split('response')[1] ?? ''), `explain's response has no ${f}`);
  }
  for (const f of TRACE_FIELDS_ALLOWED) assert.ok(fn.includes(f) || f === 'at', `${f} is carried`);
});

test('UT-COMM-09-08: the AI tool is read-only, behind the gate, scoped to the caller account (T-COMM-09-7)', () => {
  const tool = code(read('ai/tool/comm_trace.xs'));
  assert.match(tool, /tool comm_trace/);
  assert.match(tool, /function\.run "journey\/tool_gate"/);
  assert.match(tool, /kind: "read"/);
  assert.match(tool, /communication\/explain/);
  assert.ok(!/db\.(add|patch|del)\b/.test(tool), 'it never writes');
  assert.match(tool, /\$cop1_gate\.account_id/, 'the account comes from the gate, never from an input');
  assert.ok(!/int account_id/.test(tool), 'no account input on the tool');
  const policy = read('functions/aim/policy.xs');
  assert.match(policy, /comm_trace\s*:\s*"read"/, 'comm_trace is class read in the AI policy');
});

test('UT-COMM-09-09: the Health panel and the lookups are platform-admin only, in the Ops group (T-COMM-09-9)', () => {
  const eps = [
    ['apis/ops/730_ops_comm_GET.xs', 'ops/comm', 'communication/health_panel'],
    ['apis/ops/731_ops_comm_explain_GET.xs', 'ops/comm/explain', 'communication/explain'],
    ['apis/ops/732_ops_comm_notification_GET.xs', 'ops/comm/notification', 'communication/notification_life'],
    ['apis/ops/733_ops_comm_retry_POST.xs', 'ops/comm/retry', 'communication/retry_delivery'],
    ['apis/ops/734_ops_comm_bundle_GET.xs', 'ops/comm/bundle', 'communication/comm_bundle'],
  ];
  for (const [file, path, fnName] of eps) {
    const ep = read(file);
    assert.match(ep, new RegExp(`query "${path}" verb=`), file);
    assert.match(ep, /api_group = "Ops"/, file);
    const admin = ep.indexOf('ops/require_platform_admin');
    const call = ep.indexOf(`function.run "${fnName}"`);
    assert.ok(admin > 0 && call > admin, `${file}: the admin check comes before the work`);
  }
});

test('UT-COMM-09-10: the panel only reads, counts with count queries, and lists are capped (T-COMM-09-4)', () => {
  const fn = code(read('functions/communication/health_panel.xs'));
  assert.ok(!/db\.(add|patch|del)\b/.test(fn), 'the panel logs nothing and writes nothing (polled page)');
  assert.ok(!/ops\/log_event/.test(fn));
  assert.match(fn, /worker\.heartbeat/);
  assert.match(fn, /type: "count"/);
  for (const key of ['opened', 'acted', 'acknowledged', 'escalated', 'failed_sends', 'last_run_at', 'failed_list', 'past_deadline', 'nobody_acted']) {
    assert.ok(fn.includes(key), key);
  }
  assert.match(fn, /pipes/);
});

test('UT-COMM-09-11: Try again makes ONE new attempt; the unique index refuses a duplicate number (T-COMM-09-5)', () => {
  const fn = code(read('functions/communication/retry_delivery.xs'));
  assert.match(fn, /communication\/pipe\/dispatch/);
  assert.match(fn, /db\.add notification_delivery/);
  assert.match(fn, /comm\.delivery\.retry_requested|delivery\.retry_requested/);
  assert.match(fn, /E-COMM-031|already/);
  assert.match(fn, /E-COMM-030|not found/i);
  assert.match(fn, /\$input\.account_id/, 'scoped by account');
  assert.ok(!/db\.(patch|del)\s+notification\b/.test(fn), 'it never edits the notification row');
  const table = read('static/tables/notification_delivery.xs');
  assert.match(table, /btree\|unique/);
});

test('UT-COMM-09-12: the diagnostic bundle is built from an allow-list and holds no key, address, name or text (T-COMM-09-8)', () => {
  const fn = code(read('functions/communication/comm_bundle.xs'));
  assert.ok(!/db\.(add|patch|del)\b/.test(fn));
  const resp = fn.split('response')[1] ?? '';
  assert.deepEqual(bundleHasForbidden({trace: [{id: 1, reason: 'R-02'}], deliveries: [{channel_kind: 'in_app', result: 'ok'}]}), []);
  assert.deepEqual(bundleHasForbidden({deliveries: [{address: 'x'}], user: {name: 'a'}}), ['address', 'name']);
  for (const f of ['address', 'message', 'body', 'email', 'secret', 'token']) {
    assert.ok(!new RegExp(`\\b${f}\\s*:`).test(resp), `bundle response has no ${f}`);
  }
  assert.match(fn, /communication\/notification_life/, 'built from the one notification lookup');
  assert.match(fn, /trace:/);
  assert.match(fn, /deliveries:/);
  assert.match(fn, /comm_setting/);
  assert.ok(!/\$a\.reason|\$d\.reason/.test(fn), 'the pipe reason text is left out of the bundle');
});

test('UT-COMM-09-13: the new error codes and events are catalogued', () => {
  const catalog = JSON.parse(read('webapp/protype-2/src/ops/errorCatalog.json'));
  const codes = Array.isArray(catalog) ? catalog.map((e: {code: string}) => e.code) : Object.keys(catalog);
  for (const c of ['E-COMM-012', 'E-COMM-030', 'E-COMM-031', 'E-COMM-032']) assert.ok(codes.includes(c), c);
  const explain = read('functions/communication/explain.xs');
  assert.match(explain, /comm\.explain\.run|explain\.run/);
});

test('UT-COMM-09-14: the Health page mounts the Communication panel and calls the Ops base address (T-COMM-09-10)', () => {
  const page = read('webapp/protype-2/src/health/HealthPage.tsx');
  assert.match(page, /CommunicationPanel/);
  const api = read('webapp/protype-2/src/xano.ts');
  for (const p of ['/ops/comm', '/ops/comm/explain', '/ops/comm/notification', '/ops/comm/retry', '/ops/comm/bundle']) assert.ok(api.includes(p), p);
  assert.match(api, /getOpsComm[\s\S]{0,200}getXanoOpsBaseUrl\(\)/);
  const panel = read('webapp/protype-2/src/health/CommunicationPanel.tsx');
  assert.match(panel, /data-testid="health-communication"/);
  assert.match(panel, /data-testid="comm-explain-button"/);
});

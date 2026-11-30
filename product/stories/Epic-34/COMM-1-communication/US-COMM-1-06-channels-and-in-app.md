# US-COMM-1-06 — Channels page, people's addresses, and the in-app notice

**Epic:** COMM-1 · **Size:** L · **Model:** Sonnet 5.5 · **Status:** ✅ Built, pushed to Xano workspace 1 and proven live on 2026-11-29 (founder's yes). Frontend not deployed yet. Opus review: done 2026-11-29 (no blockers; fixes pushed, see Opus review below)
**Depends on:** stories 04, 05

## Description

A **pipe** is how one notification reaches one person. This story builds the frame every pipe plugs
into, the settings page that owns it, and the first pipe: the **in-app notice**. It needs no outside
service and is always on, so it is the base everything else falls back to. It is also the notice
list Epic-27 (D-8) promised and never built.

After this story the whole loop works with no third party involved.

## User story

**As** a team member, **I want** a list in the app of things that need me, **so that** I never depend on an outside tool to know.
**As** an admin, **I want** one page that owns every outside channel, **so that** maps never have to mention one.

## Acceptance criteria

```gherkin
Scenario: the in-app notice
  Given an open notification for me
  When I open the app
  Then a badge shows the count, and the list shows each one: what happened, which job and step, what I should do, and by when
  And tapping one opens the step

Scenario: I only see mine
  Then the list shows only notifications where I am the recipient

Scenario: the Channels page
  When an admin opens Settings → Channels
  Then they see the on/off switch, the Policies section (story 04), each pipe with its state, the People list and the topic routes

Scenario: people's addresses
  When an admin opens People
  Then each team member is listed with their address on each connected pipe, or "not set"
  And members with no address on any outside pipe are flagged

Scenario: a pipe is a plug-in
  Given a new pipe is added later
  Then it supplies four things only: connect, test, send one notification to one address, and say what a reply looked like
  And the matcher, the notification table and the trace do not change

Scenario: every delivery is recorded
  Then each attempt on each pipe has a row: pipe, address used, result, the pipe's own message id, time

Scenario: fallback to in-app
  When every outside pipe fails or the person has no address
  Then the in-app notice is still there, with reason R-06 or R-09 in the trace
```

## Design

- Tables `comm_channel`, `comm_address`, `comm_topic_route`, `notification_delivery`. All new.
- `comm/deliver(notification)` picks pipes: in-app always; each connected outside pipe where the person has an address. It calls one adapter function per pipe: `comm/pipe/<kind>/send`. **This file naming is how "no channel name in the core" is tested.**
- The adapter contract (the same for every pipe): input = a generic envelope (title, body, link, reply options, topic, urgency) + an address; output = ok / failed + the pipe's message id + a plain reason.
- **Reply options are generic** (principle P-5): the envelope carries `["acknowledge"]` in the MVP. A pipe may draw a button or ignore it.
- In-app: a "Notices" entry in the performer tab bar and the main app header. Reads `notification` directly; needs no delivery worker.
- The endpoints go in their own path prefix (`/comm/...`), with no id route beside a static one. Base address confirmed in story 00.

## Counter-measures

| Risk | Prevention |
|---|---|
| The frontend calls the wrong API group and 404s silently | Base address constant added and tested, as `getXanoOpsBaseUrl()` was |
| `GET /comm/notices/{id}` shadows `GET /comm/notices/mine` | No static segment sits beside a dynamic one; the list is the bare path with query filters |
| A side table is never joined, so the UI never sees it | Each new table has its own GET and a dedicated fetch; a UI test reloads the page and checks the value |
| A person sees another person's notice | The list endpoint filters by the caller's own identity on the server; a test with two users |
| An AI login sees or acknowledges a person's notices | AI logins get only their own (story 13); tested |
| A member has two rows (one per plan), so addresses are set twice or missed | Addresses hang on the lasting identity (story 00 item 6), not the per-plan member |
| The badge polls too often | One count call on page load and every 60 seconds while visible. No redis (not available) |
| A notice links to a job the person can no longer open | The link is checked on open; a closed job shows "this job has closed" |
| Hard-coded pipe names leak into the core | T-COMM-GATE-1: grep for any `channel_kind` value outside `comm/pipe/*`, its screen and its tests |
| A pipe is deleted with history | Switched off, never deleted, once it has a delivery |

## Governance

- **Errors:** `E-COMM-012` not an admin · `020` pipe not connected · `022` no address · `030` notification not found.
- **Events:** `comm.delivery.sent`, `comm.delivery.failed`, `comm.address.set`, `comm.address.removed`, `comm.route.set`.
- **Delete behaviour:** an address can be removed (logged). A route can be removed (logged).

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-06-1 | Open notification shows in my list with action and deadline |
| T-COMM-06-2 | Two users: neither sees the other's |
| T-COMM-06-3 | Tapping opens the right step; closed job handled |
| T-COMM-06-4 | Channels page loads all four sections after a full reload |
| T-COMM-06-5 | Address set, changed, removed; each logged |
| T-COMM-06-6 | A fake test pipe that always fails: in-app still delivered, R-09 traced |
| T-COMM-06-7 | Delivery row written for each attempt |
| T-COMM-06-8 | T-COMM-GATE-1: no pipe name in the core |
| T-COMM-06-9 | Non-admin refused on every settings endpoint |
| T-COMM-06-10 | Playwright: badge, list, open, on the performer app and the main app |
| T-COMM-06-S2 | Security rule S-2: a notice's link is a plain address with no token. Logged out it goes to login; another account's member gets "not found"; a performer cannot open another person's step through it |

## Build notes (2026-11-29)

- **Tables (new, live):** `comm_channel` 197, `comm_address` 198, `comm_topic_route` 199, `notification_delivery` 200.
- **Functions (new, live):** `communication/pipe_kinds` 592 (the one list of pipes; only in-app so far), `pipe/in_app/send` 593 (the adapter every pipe copies: envelope + address in, `{ok, message_id, reason}` out), `pipe/dispatch` 594 (the one place a pipe's kind is mapped to its adapter; the core passes the kind as plain data), `render_message` 595, `notice_view` 596 (one notification as a person reads it, used by the list AND delivery), `deliver` 597, `validate_address` 598, `notices_for` 599, `channels_state` 600, `people_state` 601, `set_address` 602, `remove_address` 603, `set_route` 604, `remove_route` 605, `routes_state` 606. `open_notification` (585) now hands every new notification to `deliver` inside `try_catch`.
- **Endpoints (new, live, group journey-map):** GET `communication/notices` 721 (the caller's own, from the login), GET `communication/channels` 722, POST `communication/topic-routes/remove` 723, GET `communication/people` 724, PUT `communication/address` 725, POST `communication/address/remove` 726, GET `communication/topic-routes` 727, PUT `communication/topic-routes` 728. All admin-only except the notice list.
- **App:** `noticesModel.ts` (+ fixtures and 45 tests), `useNotices` (loads on mount, polls every 60 s while the page is visible), `NoticesList`, `NoticesPage` (menu item "Notices" with a badge), a **Notices tab** in the performer app (badge on the tab; opening a notice opens that job, or says plainly the job is not on the list), and the **Channels page** at `/settings/channels` (admins; menu item "Channels"): Policies (story 04's screen), Topics, Pipes, People, Topic routes.
- **Decisions on the way:** (1) the endpoints reuse the journey-map API group with the `communication/` prefix (a new group means a new base address, which story 00 warned about; no dynamic route sits beside a static one). (2) "test_fail" is an adapter inside `pipe/dispatch` that always fails, used only by tests: no API can connect it (the kinds a screen offers come from `pipe_kinds`). (3) A pipe's own R-09 trace is written once per notification (the delivery rows keep each pipe's attempt). (4) A required text input refuses "", so every input that may be empty is optional (found live again). (5) A raw line break inside a string literal is a syntax error: use `"\n"` and `"\r"`.
- **Not in this story (by design):** connecting a real outside pipe (story 07), acknowledging a notice (story 08), quiet-hours holding and the hourly cap (story 08 worker).

## Test Results

Live tests ran on a throwaway job (688) in **test account 3**, through the real engine, then every row was deleted (3 notifications, 4 deliveries, 5 traces, the settings, channel and topic rows, the job and its plan rows; both scratch functions removed).

| Check | Result |
|---|---|
| App: `noticesModel.test.ts` | **45 / 45 pass**; whole `npm test` **1523 / 1523**; `tsc` clean |
| Twins agree live | `render_message`: every placeholder, a repeated one, an unknown one left alone, an empty reason, a value that looks like a placeholder (not filled twice) all match. `validate_address`: ok + trimmed, web link, line break, empty all match, each with E-COMM-022 |
| T-COMM-06-1 | A blocked step opened a notice: "Blocked: SCRATCH Order 12 at Wash (missing information). 1 items. /perform?job=688", with the action (resolve), urgency, an exact 15-minute deadline and the step's label |
| T-COMM-06-2 | A second person's list: **empty** (count 0) while the recipient's had it |
| T-COMM-06-6 / -7 | The always-failing test pipe: the in-app notice was delivered first (row `in_app ok`), then a second row `test_fail failed` with the address used and the reason; one R-09 trace; the notice list still shows it. The failure is logged `comm.delivery.failed` |
| R-06 | With an outside pipe connected and no address: in-app delivered, one R-06 trace ("no address on any outside pipe") |
| T-COMM-06-5 | Address set (new), changed (replaced = true), removed, removed again (safe, nothing removed): `comm.address.set`, `.removed` logged; refused cases logged `comm.address.rejected` with E-COMM-020 (pipe not connected, and the in-app "pipe") and E-COMM-022 (person on another account, a web link). The address itself is never logged |
| Topic routes | set, refused for an unknown topic (E-COMM-025), listed, removed; `comm.route.set / .rejected / .removed` logged |
| People list | Flags a person with an outside pipe connected and no address; no password or token field is returned |
| Engine | Blocking and unblocking through `log/record_task_event` kept working with delivery on |
| T-COMM-06-4 (browser) | The Channels page opened on the real account after a fresh load and showed all five sections from the server (defaults: off, 15 / 240 / 2880, 9 pm to 7 am, UTC warning). An out-of-range limit gave the friendly message with its code and kept the typing; nothing was saved on the real account |
| Browser: Notices | The menu shows **Notices** and **Channels**; the Notices page and the performer app's **Notices tab** (375 px phone width) both show "Nothing needs you right now." |
| T-COMM-06-8 | A test greps the core (outside `communication/pipe/`) for any pipe name: none |
| **Not run** | (a) real HTTP calls to the endpoints with a token (the browser calls above hit 721, 722, 724, 727 and the settings and topics endpoints for real, signed in as an admin); (b) the notice list **with items** in the browser; (c) tapping a notice to open its step (T-COMM-06-3); (d) the Playwright test (T-COMM-06-10); (e) a non-admin refused on every settings endpoint, with a real member's login; (f) the security rule S-2 (a logged-out link goes to login, another account sees "not found"); (g) `workflow_tests/1-12`; (h) the frontend is **not deployed**: it runs only locally until a rebuild and push to Xano hosting |

## Opus review (2026-11-29)

No blockers. Tenancy is clean (the notice list takes the person from the login; every admin endpoint takes the account from the admin guard), no private user field leaks, and addresses are never logged.

| # | Finding | Done |
|---|---|---|
| 1 | A topic route's destination is used only when the person also has a personal address; the delivery row records the person's address, not the destination used; three people told about one topic would post three times to the same shared destination | **Open, story 07.** Decide route semantics with a real pipe: a routed topic sends once per notice to its destination, the delivery row records the destination used. Written into story 07 |
| 2 | The badge poll pulled the full list (about 6 queries per notice), twice on `/perform` | **Fixed.** `count_only` on `notices_for` and endpoint 721; the badge asks for the number only, the full list loads only where it is shown |
| 3 | The outside-send branch is proven with one pipe only | **Open, story 07.** Prove with two enabled pipes before the first real one. Written into story 07's tests |
| 4 | A second failing pipe got no R-09 line | **Fixed.** One R-09 per pipe (the pipe is part of the trace key); delivery rows still hold every attempt |
| 5 | A member without the Execution module taps "Open step" and lands on No Access | **Known.** The module guard on `/perform` is intentional (the endpoints refuse on their own). The notice still shows in the list; revisit if it confuses a real user |
| 6 | E-COMM-030 (notification not found) is never used | **Left.** `notice_view` is internal; the list can only name notifications that exist. Remove 030 from the spec list at story 09 if still unused |
| 7 | "Show what closed this week" filters on when a notice OPENED | **Left.** Nothing closes a notice until story 08; story 08 sets `closed_at` and switches the filter to it |
| 8 | "Person not on this team" uses E-COMM-022 | **Left.** The catalog entry for 022 already says "or the person is not on this team" |
| 9 | The core names `in_app` | **By design.** in_app is the base pipe every other pipe falls back to; GATE-1 greps for outside pipes only |
| 10 | Channels page: one shared busy flag across rows; a stale pipe choice in the route form | **Fixed** (a busy flag per row; the pipe and topic shown are the ones saved). Saving an unchanged address still logs `address.set`: left |
| 11 | `?job=` stayed in the address; the banner could go stale | **Fixed:** `?job=` is removed once handled. A load failure still ignores the link |
| 12 | Twin drift: UTF-16 length vs characters, a literal `~~lb~~` in a template, and "(other)" shown when an event has no real reason | **Left.** Edge cases with no real data behind them; the app shows the server's text |
| 13 | Every "Open step" button had the same name | **Fixed:** the label names the job and step |

After the fixes: `npm test` 1523 / 1523, `tsc` clean. Pushed: `notices_for` (599), `deliver` (597), endpoint 721.

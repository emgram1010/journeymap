# INT-1 — Connections: one way in and one way out for outside systems

**Epic ID:** INT-1
**Status:** 📋 Draft, written 2026-11-25. Nothing is built. No code, no Xano change.
**Size:** XL (eleven stories; 00–09 are the MVP, 10 is the move-over, 11 is deferred)
**Model:** Sonnet 5.5 for stories 00, 01, 02, 04, 05, 08, 09 · **Opus 5.5** for 03 (a door with
no sign-in), 06 and 07 (delivery and signing), 10 (it touches Publish version) · then an Opus review.
**Depends on:** OBS-1 (events, Health page), GOV-1 (guards, delete rules), VAL-1 (friendly errors),
USR (team admin check), DEMAND-1 (the order intake this epic generalises).
**Written against:** the repo files. **Live Xano was not compared.** Story 00 does that first.

---

## 1. Goal

**Pain:** every time Emgram has needed to talk to an outside system, it was built as a one-off.
There are now four of them, each with its own key, its own log and its own gaps (section 2).
The next one would be a fifth.

**Win:** one place called **Connections**. An admin links an outside system once, picks what
comes in and what goes out, and can see every event, whether it worked, and try it again.
Adding a new kind of event later is a small, known job, not a new build.

**In plain words, a webhook is a message one system sends another the moment something
happens.** This epic builds both directions:

| Direction | Meaning | Example (an illustration, not the design) |
|---|---|---|
| **In** | An outside system tells Emgram something happened | "A new order was booked" |
| **Out** | Emgram tells an outside system something happened | "This job's step was marked done" |

## 2. What exists today (repo files, 2026-11-25; live not compared)

| # | Piece | What it does | Gap |
|---|---|---|---|
| F-1 | `automation_connection` (table 29) + the push at the end of Publish version (`apis/journey_map/201_…publish_POST.xs`, line 654) | Sends the published map to a saved address | **Not signed**, so the receiver cannot tell it came from Emgram. **One try only.** On a failure the row is set to `error`, and the push only reads `active` rows, so **it never tries that address again** until someone resets it by hand. It runs inside the publish request, so a slow receiver slows Publish version |
| F-2 | `automation_api_token/generate` (endpoint 197) | Gives an outside tool a token | It is a **full user sign-in token that lasts one year** and cannot be switched off. The file says so itself: "grants access to all user-scoped journey-map endpoints" |
| F-3 | `order-inbound` (endpoint 679), `order_route` (176), `order_inbox` (177), `functions/orders/*` | Accepts an order from an outside order system (DEMAND-1) | The best of the four: key stored as a hash, every arrival logged, the same order twice is safe. But it accepts **orders only**, and the key lives on the routing rule |
| F-4 | `agent_access_token` (173) | A key for one AI member | A third, separate key model. Good shape (hash, expiry, revoke, last used) and worth copying |
| F-5 | `stage_automation_config` (31) | A stage can say "a webhook starts this" | Nothing receives such a webhook |
| F-6 | `product/docs/architecture/SECURITY-WEBHOOKS.md` | Lists the controls a webhook needs | States that inbound sign-in "is not yet defined" |
| F-7 | `product/docs/architecture/RUNTIME-EVENT-CONTRACT.md` | A draft shape for an outside system reporting real work | Never built. Its field names predate the plan and job tables |
| F-8 | DEMAND-1 story 03 "not built" list | Retries, the Health page panel, the 30-day clean-up | These are needed by every connection, not only orders. They belong here |
| F-9 | `product/docs/ROADMAP.md` line 125 | "Anything that requires a user to understand what a webhook is" is ruled out | So the screen says **Connections**, never "webhooks" |

**Platform facts that shape the design (all from CLAUDE.md, each learned live):**

| Fact | Consequence here |
|---|---|
| `redis.*` is refused on this plan | Queues, retries and rate limits are tables and counts, not redis |
| A transaction does not stop two overlapping requests; only a unique index does | "The same event twice" is settled by a unique index, never by a check |
| A scheduled task once ran 8 hours writing nothing | Every worker task records a heartbeat each run |
| A static path next to a dynamic one can be dead for ever | Connections get their **own API group**, with no id routes beside them |
| Each API group has its own base address | The app needs a base address for the new group, confirmed before wiring |
| `updateTableSchema` drops text validators | New tables only. Nothing is added to an existing table |
| Hashing must not go through `json_encode` | A signature is made over the exact text sent, built once |

## 3. Rule

**Every outside system comes in through one door and is told things through one door.**

1. **A connection is one outside system linked to one account.** It has a name, a switch and a key.
2. **Nothing arrives without a trace, and nothing leaves without a trace.** Every event in or out has a row that says what happened to it.
3. **The same event any number of times does the work once.**
4. **An event is stored first, then acted on.** If acting on it fails, it is tried again; it is never lost.
5. **A connection can do only what its event list allows.** It is never a user sign-in.
6. **Emgram sends facts, not people.** Ids, statuses, dates, quantities. No customer names, addresses, phones or prices.
7. **The names are generic.** `source_system`, `event_type`, `external_id`. No table or field is named for a vendor.

## 4. Do not break

- The order intake built in DEMAND-1 (endpoint 679 and its tests): same answers, same single job per order.
- Publish version: same gate, same version, same hash. Only *how the push is sent* changes, and only in story 10.
- "Pause all AI" still holds incoming orders (DEMAND-1 decision 6).
- A day is made live only by a person or an approved action, never by an incoming event.
- The five step statuses stay fixed. No event adds a sixth.
- The AI tool door (the connector and `usr/mcp_caller`) is untouched. It is a separate door for a separate caller.

## 5. Non-goals

- A library of ready-made vendor connectors. One standard shape first (decision D-2).
- A screen that maps a vendor's fields to Emgram's fields. Deferred to story 11.
- Signing in to an outside system on the user's behalf (the "connect your account" pop-up). Deferred.
- Emgram calling an outside system to fetch data on a timer. That is DEMAND-1 story 04 (backup polling) and stays there.
- Email. Every "notify" here is an in-app notice and the Health page (Epic-27 decision D-8).
- Changing what the AI connector can do.

## 6. How it works

```
IN                                             OUT
outside system                                 something happens in Emgram
   │  key + event                                 │  one line: "emit this event"
   ▼                                              ▼
one address  ──►  inbox row (stored)           outbox row (stored), one per connection that asked
                     │                            │
                     ▼                            ▼
              handler for that                 worker sends it, signed
              event type                          │
                     │                     worked ─┴─ failed → wait, try again
              job made / updated                              (1, 5, 15, 60 minutes… up to 8)
                                                              then "needs a person"
```

**The plug-in point is the event type.** Adding a new kind of incoming event means: one entry in
the catalog, one handler function. Adding a new outgoing event means: one entry in the catalog,
one "emit" line where the thing happens. The door, the key check, the log, the retries, the
screen and the Health panel are already there.

### The envelope (the same wrapper for every event, both directions)

| Field | Meaning |
|---|---|
| `event_id` | The sender's own id for this event. Used to spot a repeat |
| `event_type` | A name from the catalog, for example `order.upserted` |
| `version` | The version of that event's shape, starting at 1 |
| `occurred_at` | When it happened, in UTC |
| `data` | The facts, in the shape the catalog lists for that type and version |

### New tables (all new; ids are the next free ones, checked live in story 00)

| Table | One row is | Key rules |
|---|---|---|
| `integration_connection` | One outside system linked to one account | Unique (account, name). Archived, never deleted, once it has any event |
| `integration_key` | One key for a connection | Only the hash is stored. Unique hash. Has expiry, revoked-at, last-used. Never deleted |
| `integration_event_setting` | "This connection accepts / is sent this event type" | Unique (connection, direction, event type). An on/off switch |
| `integration_inbox` | One event received | **Unique (connection, event_id).** Append-only apart from its outcome and try count. Kept 30 days |
| `integration_outbox` | One event to deliver to one connection | **Unique (connection, event key).** Holds tries, next try time, last answer. Kept 30 days |

`order_inbox` stays as it is. The order handler keeps writing to it.

## 7. Stories

Build order: **00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09**, then 10. Story 11 is deferred.
Stories 03–05 (in) and 06–07 (out) share only 01 and 02, so the out side can wait if in is wanted first.

---

### US-INT-1-00 — Check what is really there (read-only)

**Description.** Local files can be behind live Xano. Three things in this design are also
unproven on this platform. This story reads and probes; it changes nothing that stays.

**As** the builder, **I want** the live state and three platform answers written down,
**so that** nothing in stories 01–10 is built on a guess.

```gherkin
Scenario: live is compared with the repo
  When the live source of tables 29, 31, 173, 176, 177 and endpoints 197, 201, 679 is fetched
  Then every difference from the local file is listed in Test Results
  And if any differ, the builder stops and asks before going on

Scenario: is anyone using the old pieces?
  Then Test Results says how many automation_connection rows exist, how many are active,
       and when each last pushed
  And says whether any one-year automation token is likely in use (it cannot be listed; say so)

Scenario: can Emgram sign a message?
  When a scratch function tries to make an HMAC-SHA256 of a text with a secret
  Then Test Results records whether it works and the exact syntax, checked against a known answer

Scenario: can Emgram read exactly what was sent?
  When a scratch endpoint with no sign-in receives a body and headers
  Then Test Results records whether the raw body text and a custom header can be read

Scenario: can Emgram send exactly what it signed?
  When a scratch function sends a pre-built text body with custom headers to a test address
  Then Test Results records whether the receiver got the same bytes
```

| Risk | Prevention |
|---|---|
| A scratch function is left behind | Deleted at the end; the count is checked (standing OK for own test data) |
| The probe calls a real outside address | Only an echo address the founder has approved; asked first, it is outward |
| "It works" is taken from an empty result | Each probe compares against a known answer, not "no error" |

---

### US-INT-1-01 — A connection and its key

**Description.** Today each one-off has its own idea of a key. This story adds the one record
everything else hangs from, with the key model that `agent_access_token` already proved.

**As** a team admin, **I want** to add an outside system as a connection and get a key for it,
**so that** it can talk to Emgram without using anyone's sign-in.

```gherkin
Scenario: add a connection
  Given I am a team admin
  When I add a connection with a name and a system label
  Then it is saved for my account, switched on, with no events chosen yet
  And an event "connection.created" is logged with who and when

Scenario: the key is shown once
  When I make a key for the connection
  Then I see the key one time
  And only its hash is stored
  And the screen says it cannot be shown again

Scenario: replace a key (decision D-5)
  When I make a new key
  Then the old key keeps working for 24 hours, then stops
  And both the new key and the end of the old one are logged

Scenario: switch a key off now
  When I revoke a key
  Then the next event that uses it is refused
  And the row stays as history

Scenario: switch a connection off
  Then incoming events are refused with a clear answer and logged
  And outgoing events are held, not lost, and sent when it is switched back on (up to 24 hours old)

Scenario: remove a connection that has history
  Then it is archived, its keys are revoked, and its events stay readable

Scenario: who may do this
  When a member who is not a team admin, an AI member, or another account tries any of the above
  Then it is refused

Scenario: a name that is already used
  Then the save is refused with a friendly message and my typing is kept
```

| Risk | Prevention |
|---|---|
| A key is stored or logged in the clear | Hash only (`sha256`); a test searches every log row and table for the plain key |
| Two connections share a hash | Unique index on the hash |
| A key identifies the wrong account | The account comes from the key's connection, never from the request body |
| An AI member gives itself a connection (AIM-1 story 08) | Managing connections is on the list of things an AI login can never do |
| A removed connection orphans its events | Archive, never delete, once any event exists (GOV-1 delete matrix) |
| A key never expires and is forgotten | Last-used is stamped; a key unused for 90 days is listed on the Health page |

---

### US-INT-1-02 — The event catalog

**Description.** With no single list, every integration invents its own names and shapes. The
catalog is the one list of event types, in and out, each with a version and its fields.

**As** the founder, **I want** one list of every event Emgram accepts and sends,
**so that** I can tell a customer exactly what they can connect, and nothing is undocumented.

```gherkin
Scenario: one source of truth
  Then one function returns every event type with its direction, version, field list and a plain description
  And the door, the worker, the screen and the docs page all read that function

Scenario: an unknown type
  When an event arrives with a type that is not in the catalog
  Then it is stored, refused with a clear answer, and nothing else happens

Scenario: a shape changes later
  When a field is added to an event
  Then it is a new version; the old version keeps working for connections that use it

Scenario: the list is readable by a person
  Then the Connections screen shows each event in plain words, with an example
```

**First set (decision D-3; examples of the pattern, the list can grow):**

| Direction | Type | When |
|---|---|---|
| In | `order.upserted` | An order was created or changed (today's order intake) |
| In | `order.cancelled` | An order was cancelled |
| Out | `map.version_published` | Publish version finished (today's snapshot push) |
| Out | `plan.day_published_live` | Publish to live finished for a day |
| Out | `job.created` | A job was added, by a person or by an order |
| Out | `task.status_changed` | A step moved between the five fixed statuses |
| Out | `job.flagged` | A job was flagged (order changed, order cancelled, exception) |

| Risk | Prevention |
|---|---|
| The catalog is copied into the door and the worker and drifts | One function; a test fails if a type is handled or emitted that the catalog does not list |
| A frontend copy drifts from the backend | A TypeScript twin, with a test that compares the two lists |
| A payload quietly gains a personal field | Each type lists its allowed fields; anything else is dropped before storing or sending; tested |
| Old senders break when a shape changes | Versions; never change a published version's fields |

---

### US-INT-1-03 — One door in

**Description.** Today the only inbound address accepts one shape (an order). This story adds
one address that accepts any event in the catalog, checks the sender, stores the event and
answers quickly. **Opus 5.5:** it is a door with no sign-in.

**As** an outside system, **I want** one address to send any event to,
**so that** I integrate with Emgram once.

```gherkin
Scenario: a good event
  Given a live key and an event type this connection is allowed to send
  When the event arrives
  Then an inbox row is stored with outcome "received"
  And the answer says it was accepted and gives Emgram's id for it

Scenario: no key, wrong key, revoked key, expired key
  Then it is refused, nothing is stored against an account, and the refusal is logged
  And at most 5 such refusals are logged an hour (as the order door does today)

Scenario: the same event twice, even at the same moment
  When the same event_id arrives 10 times at once
  Then one inbox row exists and the other nine are answered "duplicate"

Scenario: an event type this connection is not allowed to send
  Then it is stored as "refused" with the reason, and nothing else happens

Scenario: an old event
  When occurred_at is older than the allowed window
  Then it is refused as too old

Scenario: too big or malformed
  Then it is refused with a friendly reason, and the body is not stored in full

Scenario: too many
  When one connection sends more than its limit in a minute
  Then further events are refused with "slow down", logged once, and the sender may try again

Scenario: the account is paused
  Then the event is stored as "held" and tried again when the pause ends
```

| Risk | Prevention |
|---|---|
| Two overlapping deliveries both pass a "have I seen this?" check | Unique index (connection, event_id); the loser is answered "duplicate" |
| A stolen key is replayed | Time window on `occurred_at`; the unique index; revoke in one click |
| The door is used to guess keys | Refusals are rate-limited by count on the log; the answer never says why a key failed |
| A huge body fills the table | Size cap before storing; only allowed fields are kept |
| The new path is shadowed by an id route | Its own API group, no dynamic routes beside it; checked with `listAPIs` |
| The app or a sender uses the wrong base address | The group's address is confirmed from its own spec and written in this file |
| A sender signs its own way (most vendors do) | v1 accepts Emgram's key and shape; a translator sits outside (decision D-2). If story 00 shows raw-body signing works, a signature is added as a second check, not instead |
| Free text carries instructions aimed at an AI (AIM-1 story 09) | No free-text field in any v1 event; anything stored is treated as data and never fed to a prompt |
| The door fails silently | Every arrival writes a row, including refusals |

---

### US-INT-1-04 — Handlers, and orders as the first one

**Description.** A stored event has to become work. A dispatcher picks the handler for the
event type. The order handler is the **existing** `orders/process`, unchanged, so DEMAND-1's
tested behaviour is reused, not rebuilt.

**As** the owner, **I want** an order sent through a connection to become a job exactly as it does today,
**so that** moving to Connections changes nothing I rely on.

```gherkin
Scenario: an order through the new door
  Given a connection allowed to send order.upserted and a matching routing rule
  When the order arrives
  Then one job exists, with the same fields the old address would have made
  And the inbox row's outcome matches what the order intake reported

Scenario: the old address still works
  When the same order is sent to the old address with the old key
  Then the result is the same as before this epic

Scenario: the same order through both doors
  Then one job exists (the order's own unique index decides)

Scenario: a handler fails
  Then the inbox row is marked "failed" with the reason, and it waits to be tried again

Scenario: a type with no handler yet
  Then it is stored as "refused: not supported yet" and listed on the Health page
```

| Risk | Prevention |
|---|---|
| The order rule is copied into a second handler | One function (`orders/process`); both doors call it |
| The dispatcher branches wrongly inside a loop (a known XanoScript trap) | One event per run; the branch reads the event's own type, set before any loop |
| An optional input is left out of `function.run` and inherits the caller's | Every input is passed explicitly, with `""`, `0` or `false` for "none" |
| The old key on the routing rule and the new connection key disagree | The old key works only at the old address; the screen shows which sources still use it |

---

### US-INT-1-05 — Try again (in)

**Description.** DEMAND-1 holds or fails an order and waits for a person. A general connection
needs the system to try again by itself first.

**As** the owner, **I want** an event that could not be handled to be tried again without me,
**so that** a short outage does not lose work.

```gherkin
Scenario: a failed event is tried again
  Given an inbox row marked failed or held
  When the worker runs
  Then it is tried again after 1, 5, 15 and 60 minutes, then hourly, up to 8 tries

Scenario: it finally works
  Then the outcome is updated and the tries are recorded

Scenario: it never works
  Then after the last try it is marked "needs a person" and listed on the Health page

Scenario: a person tries it again
  When an admin presses "Try again" on a listed event
  Then it runs once now, and who pressed it is logged

Scenario: the worker stops running
  When no heartbeat has been written for 15 minutes
  Then the Health page shows the worker as stopped
```

| Risk | Prevention |
|---|---|
| The task fails silently for hours (it has happened) | A heartbeat row every run, with how many rows it looked at; the Health page checks its age |
| The task's query uses a filter in `where` | The cut-off time is computed into a variable first |
| Two worker runs pick the same row | A claim step guarded by a unique index or a claimed-until time checked on write; tested with overlapping runs |
| A retry makes a second job | Handlers are safe to repeat (the order's unique index) |
| A poisoned event blocks the queue | Each row is tried on its own; one failure never stops the rest |

---

### US-INT-1-06 — One door out

**Description.** Today the only outgoing message is the map push, sent once, inside the publish
request. This story adds an outbox: the moment something happens, one row is written per
connection that asked for it, and a worker delivers it. **Opus 5.5.**

**As** an admin, **I want** to choose which events a connection is told about,
**so that** my other systems hear about work without anyone copying it across.

```gherkin
Scenario: an event is queued
  Given a connection that asked for task.status_changed
  When a step is marked done
  Then one outbox row exists for that connection
  And the action that caused it is not slowed or failed by the delivery

Scenario: nobody asked
  Then no row is written

Scenario: it is delivered
  When the worker runs
  Then the event is sent to the connection's address and the answer is recorded

Scenario: the receiver is down
  Then it is tried again after 1, 5, 15 and 60 minutes, then hourly, up to 8 tries
  And after the last try it is marked "not delivered" and listed on the Health page

Scenario: the same thing is emitted twice
  Then one outbox row exists (unique on connection and event key)

Scenario: a connection keeps failing (decision D-6)
  When every delivery to it has failed for 24 hours
  Then it is paused, its admin gets an in-app notice, and its waiting events are kept

Scenario: only my account's events
  Then a connection is never sent an event from another account

Scenario: no loops
  Given an event was caused by an incoming event from connection A
  Then it is not sent back to connection A
```

| Risk | Prevention |
|---|---|
| Sending happens inside a transaction or a user's request | "Emit" only writes a row; the worker does all sending |
| An emit failure breaks the real action | Emit is wrapped; a failure is logged as a failed event and the action goes on |
| A slow receiver stalls the worker | A short time limit per send; a cap on sends per run |
| One dead receiver starves the others | Rows are picked oldest first **per connection**, with a per-connection cap per run |
| The receiver gets events out of order | Each event carries `occurred_at` and the entity's current status; the docs say order is not promised and repeats are possible |
| Events pile up for a paused connection | Waiting rows older than 24 hours are marked "expired" and counted, never sent late |
| Elapsed time is computed inside an object literal (`now` trap) | Computed into variables first |

---

### US-INT-1-07 — Signed and safe to send

**Description.** Today's push carries no proof it came from Emgram, and goes to whatever
address was typed. **Opus 5.5.**

**As** the owner of the receiving system, **I want** to be able to prove a message came from Emgram,
**so that** nobody else can post fake events to my address.

```gherkin
Scenario: every message is signed
  Then it carries a signature made with the connection's signing secret, a timestamp and the event id
  And the receiver can check it with the steps in the docs

Scenario: the address must be safe
  When an admin saves an address that is not https, or points at a private or local address
  Then the save is refused with a friendly reason

Scenario: only facts leave
  Then no outgoing body contains a customer name, email, phone, address, price or free-text note

Scenario: the signing secret
  Then it is shown once, stored so it can sign but never shown again, and can be replaced
```

**Headers (from `SECURITY-WEBHOOKS.md`, kept):** `X-Emgram-Signature`, `X-Emgram-Timestamp`,
`X-Emgram-Event-Id`.

| Risk | Prevention |
|---|---|
| Emgram cannot make the signature on this platform | Story 00 proves it first. If it cannot, the fallback is a per-connection secret sent as a header over https, and this file says so plainly |
| The signature is made over a re-encoded body and never matches | Sign the exact text that is sent, built once by fixed concatenation |
| The signing secret must be readable to sign, so a hash will not do | **Assumed:** stored in its own table with no read endpoint; confirm the safest store in story 00 |
| An address is used to reach Emgram's or Xano's own network | https only; private, local and link-local addresses refused at save **and** at send |
| An address is safe at save and unsafe later | Checked again each send |
| Personal data leaks through a new field | The catalog's allowed-field list is applied before sending; a test scans every outgoing body |

---

### US-INT-1-08 — The Connections screen

**Description.** The founder is the only support person and not an engineer. Everything above
has to be usable and diagnosable without reading code or knowing the word "webhook".

**As** a team admin, **I want** one screen to add, check and fix a connection,
**so that** I never need an engineer to see why an event did not arrive.

```gherkin
Scenario: the list
  Then I see each connection with its name, on or off, last event in, last event out, and a health mark

Scenario: add one, step by step
  Then I name it, choose what it may send in, choose what it is told, and get its key and address once

Scenario: recent activity
  Then I see the last events for a connection, each with a plain outcome and time
  And I can open one to see what was sent (facts only) and what came back

Scenario: send a test event
  When I press "Send a test"
  Then a clearly marked test event is sent or accepted, shown in activity, and makes no real work

Scenario: try again / send again
  Then a failed incoming event can be tried again and a failed outgoing one sent again, each logged with who

Scenario: a save is refused
  Then the reason is in plain words and my typing is kept

Scenario: not an admin
  Then the screen is not shown and its endpoints refuse the call
```

| Risk | Prevention |
|---|---|
| The screen shows data the list endpoint never returns (side-table trap) | Each table has its own read endpoint; a test loads the page after a full reload |
| A test event makes a real job | Test events carry a test mark that every handler refuses to act on; tested per handler |
| The key is shown again by accident | No endpoint returns a key after creation; tested |
| Wording drifts into jargon | Copy review against the rule in F-9: no "webhook", "payload", "endpoint" or "JSON" on the screen |
| An untouched number or dropdown reads as real data (`0`, `""` traps) | "Never happened" is shown from a real empty signal, not a zero |

---

### US-INT-1-09 — Health page, notices and clean-up

**Description.** DEMAND-1 story 03 left its Health panel and clean-up unbuilt. Built once here, for every connection.

**As** the support person, **I want** connection problems to show up where I already look,
**so that** I find out before a customer tells me.

```gherkin
Scenario: the panel
  Then the Health page shows, for the last 24 hours: events in, events out, refused, failed, waiting
  And three lists: incoming that need a person, outgoing not delivered, connections paused

Scenario: the workers
  Then each worker's last heartbeat is shown, and a stopped worker is an issue

Scenario: a notice
  When a connection is paused or an event needs a person
  Then the connection's admin gets one in-app notice, not one per event

Scenario: clean-up
  When inbox and outbox rows are older than 30 days
  Then a task removes them and logs how many

Scenario: the diagnostic bundle
  Then "Copy bundle" includes the connection's recent events, with no key and no personal data
```

| Risk | Prevention |
|---|---|
| A second log is created | Events go to `event_log` through `ops/log_event`; the panel reads the inbox and outbox tables for lists only |
| The clean-up deletes only the first row (`db.del` trap) | Query, then delete each by id inside a transaction; the count is checked afterwards |
| The clean-up removes rows still waiting | Only finished rows are removed |
| A flood of notices | One notice per connection per problem per day |

---

### US-INT-1-10 — Move the old ones over

**Description.** Once the new doors work, the two old outbound pieces (F-1, F-2) are a
weaker copy of them. This story moves them, behind a flag, with a way back.
**Opus 5.5: it changes the end of Publish version.** Ask before every step.

**As** the founder, **I want** one integration system, not two,
**so that** there is one place to look and one set of rules.

```gherkin
Scenario: the map push goes through the outbox
  Given the flag is on
  When Publish version finishes
  Then map.version_published is queued for each connection that asked
  And the publish answer no longer waits for any outside system

Scenario: existing addresses keep receiving the same body
  Then a connection moved from the old table receives a body its current set-up still understands

Scenario: the flag is off
  Then Publish version behaves exactly as it does today

Scenario: old rows are moved
  Then each automation_connection row becomes a connection, tested first on a clone
  And the old rows are kept, not deleted

Scenario: the one-year token (decision D-8)
  Then new ones can no longer be made
  And the founder is told plainly that existing ones cannot be listed or switched off, and what that means
```

| Risk | Prevention |
|---|---|
| Publish version's version or hash changes | The push is the only part touched; PUB-1's tests and the pinned hash must pass unchanged |
| A live n8n or Make set-up stops receiving | Story 00 counts real use first; same body; flag; old path kept until the founder says to retire it |
| The migration damages real data | Run on a clone of map 178's data first, never the original; additive only |
| The old token keeps working for up to a year | Stated in Test Results; the only cure is the tokens expiring or a platform-level change, which needs its own decision |

---

### US-INT-1-11 — Deferred (not in this build)

| Item | Why it waits |
|---|---|
| A field-mapping screen (their field → Emgram's field) | Needs real customers' shapes first; until then a translator sits outside (D-2) |
| An outside system reporting a step started or done (`task.event` in) | It writes to the activity log and status engine (LOG-1); needs its own Opus-level story and the old `RUNTIME-EVENT-CONTRACT.md` rewritten |
| A stage that starts when an event arrives (`stage_automation_config.trigger_type = webhook`) | Depends on the item above |
| Ready-made vendor connectors and "connect your account" sign-in | After the standard shape has proven itself |
| Narrowing a connection to chosen plans or maps | Account-wide first (D-9) |
| Checking a vendor's own signature inside Emgram | Depends on story 00's raw-body answer |

## 8. Decisions for the founder

Each has a recommendation. None blocks story 00.

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D-1 | What it is called in the app | **Connections** | The roadmap rules out making users learn "webhook" |
| D-2 | Who translates a vendor's own shape | **Outside Emgram for now** (a small listener, or a tool like Zapier, Make or n8n). Emgram accepts one standard shape | Keeps Emgram generic; a mapping screen is a large build best designed from real cases |
| D-3 | First events | **The seven in story 02** | They cover today's two one-offs plus the loop's key moments |
| D-4 | Who manages connections | **Any team admin; never an AI member** | Same as resetting a member (Epic-27 D-2) and AIM-1's limits |
| D-5 | Replacing a key | **Old key works 24 more hours** | Lets the other system be updated without an outage |
| D-6 | A connection that keeps failing | **Pause it after 24 hours of nothing but failures, and notify** | Stops endless retries; nothing is lost |
| D-7 | How long events are kept | **30 days** | Same as `order_inbox` |
| D-8 | The one-year full-access token (F-2) | **Stop making new ones in story 10** | It is the weakest key in the product |
| D-9 | What a connection can see | **Its whole account**, narrowed only by its event list | Simplest; narrowing by plan or map is deferred |
| D-10 | Is DEMAND-1 story 03's Emgram-side remainder (retries, panel, clean-up) moved here? | **Yes**; the listener in the order system's workspace stays in DEMAND-1 | Build it once for every connection. Needs a one-line note in DEMAND-1, which I will not edit without a yes |

## 9. Governance

**Constraints and delete behaviour**

| Table | Unique | Delete |
|---|---|---|
| `integration_connection` | (account, name) | Archived once it has any event; a never-used one may be deleted |
| `integration_key` | hash | Never; revoked rows are history |
| `integration_event_setting` | (connection, direction, event type) | Deleted with a never-used connection; otherwise switched off |
| `integration_inbox` | (connection, event_id) | By the 30-day task only |
| `integration_outbox` | (connection, event key) | By the 30-day task only |

Every foreign key is indexed and every table is in the schema audit manifest (the Epic-27 audit
failed on exactly this).

**Error codes (suggested; register the final ones in `functions/ops/error_catalog.xs`).**
`E-HOOK-001` to `010` are already DEMAND-1's and are not reused.

| Code | Friendly message |
|---|---|
| `E-INT-001` | This key is not recognised or is switched off. |
| `E-INT-002` | This connection is switched off. |
| `E-INT-003` | This connection is not set up to send that kind of event. |
| `E-INT-004` | That kind of event is not known. |
| `E-INT-005` | This event is too old to accept. |
| `E-INT-006` | This event is too large or is missing a required part. |
| `E-INT-007` | Too many events at once. Please slow down and try again. |
| `E-INT-008` | Incoming events are paused for this account. This one is kept and will be tried again. |
| `E-INT-009` | A connection with this name already exists. |
| `E-INT-010` | The address must start with https and be reachable from the internet. |
| `E-INT-011` | This event could not be delivered after several tries. |
| `E-INT-012` | Only a team admin can manage connections. |

**Events (through `ops/log_event`, feature `INT-1`):** `connection.created`, `.updated`,
`.switched_off`, `.switched_on`, `.archived`, `.paused_after_failures` · `key.created`,
`.revoked`, `.expired` · `inbound.received`, `.duplicate`, `.refused`, `.held`, `.handled`,
`.failed`, `.needs_person`, `.retried_by_person` · `outbound.queued`, `.delivered`,
`.retry_scheduled`, `.not_delivered`, `.expired`, `.resent_by_person` · `worker.heartbeat` ·
`cleanup.completed`. Every step writes a success or a failure; none is silent.

## 10. Tests (write first)

| ID | Kind | Test |
|---|---|---|
| T-INT-01 | Functional | Key shown once; no table or log row contains it in the clear |
| T-INT-02 | Functional | Wrong, revoked, expired and missing key are all refused and logged, at most 5 an hour |
| T-INT-03 | Functional | Replaced key: old works inside 24 hours, refused after |
| T-INT-04 | Functional, parallel, real HTTP | The same event 10 times at once → one inbox row |
| T-INT-05 | Functional | Unknown type, disallowed type, too old, too big: each refused with its code |
| T-INT-06 | Functional | An order through the new door makes the same job as the old address |
| T-INT-07 | Functional | The same order through both doors makes one job |
| T-INT-08 | Functional | A failed event is retried at the right gaps, then marked "needs a person" |
| T-INT-09 | Functional | Overlapping worker runs never handle one row twice |
| T-INT-10 | Functional | An emitted event queues one row per asking connection, none for others or other accounts |
| T-INT-11 | Functional | Receiver down: retries, then "not delivered"; 24 hours of failures pauses the connection |
| T-INT-12 | Functional | Signature checks out against a known answer; a changed body fails the check |
| T-INT-13 | Functional | http, private and local addresses refused at save and at send |
| T-INT-14 | Functional | No stored or sent body holds a name, email, phone, address, price or note |
| T-INT-15 | Functional | An event caused by connection A is not sent back to A |
| T-INT-16 | Functional | A test event makes no job and is marked as a test everywhere |
| T-INT-17 | Functional | Another account, a plain member and an AI login are refused everywhere |
| T-INT-18 | Functional | Worker heartbeat missing for 15 minutes shows as an issue |
| T-INT-19 | Functional | Clean-up removes only finished rows older than 30 days and logs the count |
| T-INT-20 | Unit | Catalog twin: backend and TypeScript lists match; retry-gap maths; address check |
| T-INT-21 | UI | Add a connection, see the key once, send a test, see it in activity, after a full reload |
| T-INT-22 | UI | A refused save keeps the typing and shows the friendly message |
| T-INT-23 | Regression | Story 10, flag off: Publish version is unchanged, hash and all; flag on: same body reaches a moved connection |

There is no tool to run a `workflow_test` from a session (CLAUDE.md). Each functional test is
driven through `runWorkspaceFunction` or real HTTP, and Test Results will say so.

## 11. Completion gate

- T-INT-01 to T-INT-22 pass; T-INT-23 passes before story 10 is called done.
- The same event sent 10 times at once makes one row and one job.
- A receiver switched off for an hour, then on: every event arrives once, in a sensible order.
- A worker task switched off, then on: nothing is lost, and the Health page said it was stopped.
- The founder can add a connection, send a test and read why an event failed, without help.
- Existing suites green: `npm test` in `webapp/protype-2`, `workflow_tests/1–12`, Playwright, DEMAND-1's tests.
- Opus review pass done. Test Results filled in, including everything not built or not run.

## 12. Keep a pulse on

- **The one-year token (F-2)** stays a risk until the last one expires, whatever this epic does.
- **The dead map push (F-1):** any connection already in `error` has been silent since it failed. Story 00 counts them.
- **Volume.** Tables and a 1-minute task are fine for a small business. If one account sends thousands of events an hour, the queue design needs a second look.
- **A vendor that cannot send Emgram's shape or key** needs the outside translator (D-2). That is extra set-up for each customer until the mapping screen exists.
- **Two keys for orders** (the old one on the routing rule, the new one on the connection) until the old address is retired.

## 13. Test Results

Not built. Nothing has been run.

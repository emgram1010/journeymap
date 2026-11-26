# BRIEF-1 — Task brief: the map's context reaches the Planner and Execution

**Epic ID:** BRIEF-1
**Status:** 🟡 In progress. Stories 01–03 done; story 03 pushed live 2026-11-26 (snapshot, hash, field list, Publish version, error catalog). Stories 04–07 not built. See Test results.
**Depends on:** PUB-1 (Publish version), JOB-1 (jobs and tasks), APP-2 (Execution screens), RATE-1 (snapshot schema v2). All done.
**Raised by:** founder, 2026-11-25. A task designed in the Intelligent Layer arrives in the Planner and in Execution with a title and almost nothing else.
**Size:** M.

---

## 1. Goal

When the architect publishes a map version, the context they wrote travels with it. The scheduler
sees what they need to place the work. The person doing the work sees what they need to do it. The
architect decides which fields travel, and the map marks every field that will.

The example used here (a sprint map with a QuickBooks stage) shows the pattern. Build the pattern;
do not build for the example.

## 2. Decisions

| # | Decision | Status |
|---|---|---|
| D-1 | Keep "reference, do not copy". Tasks keep pointing at the pinned map version. The fix is to publish more, not to copy text onto task rows. | ✅ Founder agreed in chat, 2026-11-25 |
| D-2 | The architect controls what travels, **field by field**. Working fields start checked and travel with no action. The architect can uncheck any of them. Every field that will travel carries a visible mark on the map: "Shows in Plan and Execution". Replaces the earlier "one switch per row" answer. | ✅ Founder, 2026-11-25 (second message) |
| D-6 | How wide one uncheck reaches. **The whole row**: unchecking a field on a row hides that field for that row at every stage, not one cell at a time. Any row, any actor type; a named row in this file is only an illustration. Why: far fewer clicks, and one place to look to know what a row shows. | ✅ Founder, 2026-11-25 ("put my answer on D6") |
| D-3 | Which cell fields travel: **a fixed "working" set only** (objective, done-when, tools, information needed, decisions, deliverable, handoffs, entry trigger). Fields that describe problems or people (pain points, friction, assumptions, employee constraints) **never travel**, and the architect cannot switch them on. Why: a performer should not open their task and read the architect's notes about their weaknesses. | ✅ Founder, 2026-11-25 ("Yes, never") |
| D-4 | A cell with free text but no Task/Objective field. Today it produces no task text at all. **Show the free text in the brief, but never let it create tasks.** Why: creating tasks from free text would change how many tasks a new version produces. | ✅ Founder, 2026-11-25 ("Yes, show only") |
| D-5 | Long text. **Refuse Publish version with a friendly message naming the stage and row when one brief field is over the limit.** Never trim silently; that would hide instructions. The limit starts at 2,000 characters, which is a guess: story 01 measures the longest real text, and the builder confirms the number with the founder before story 03. | ✅ Founder, 2026-11-25 ("Yes, refuse"). Number to confirm |

## 3. What exists today

Read from the repo files on 2026-11-25. **Live Xano was not compared; story 01 does that.** Line
numbers are from a code read by a helper agent and were not each re-opened.

| Fact | Where |
|---|---|
| A job step stores only `stage_key`, `lens_key` and status. "There is deliberately no text column here" | `static/tables/123_work_task.xs` |
| The job pins a map version (`journey_map_version_id`) and has its own typed title | `static/tables/122_work_item.xs` |
| The published snapshot holds, per cell, only `task`, `done_when`, `duration_minutes` | `functions/pub/build_map_snapshot.xs` (about line 308), twin `webapp/protype-2/src/versionHash.ts` |
| `task` is the cell's Task/Objective field; `done_when` is its Success Criteria field | same file, about lines 275–279 |
| Per stage the snapshot holds only `key`, `label`, `owner_lens_key`. **The stage goal is not included** | same file, about lines 170–176 |
| **The Description row is not in the snapshot.** Only rows that do planned work are included | same file, about line 235 |
| The cell's free text is used only to decide if the cell is filled. It is not stored | same file, about line 241 |
| Links between maps are in the snapshot. No Execution screen shows them | same file, about lines 370–376 |
| Execution, Today and Session screens: job title, stage label, minutes. No task text | `webapp/protype-2/src/perform/TodayScreen.tsx`, `SessionScreen.tsx` |
| Execution, Step screen: the only place that shows `task` and "Done when" | `perform/StepScreen.tsx` |
| Planner cards: title, minutes, notes | `planner/components/DayBoard.tsx`, `PlanCanvas.tsx` |
| Planner edit window says "the person doing the work still sees the map's own instructions". **This is only partly true today** | `planner/components/EditModal.tsx` (about line 1111) |
| A per-row switch pattern already exists ("Plans work"), stored in a side table and frozen into the snapshot | `static/tables/111_journey_lens_planned_work.xs`, `functions/does_planned_work.xs` |
| No per-row or per-field "who sees this" flag exists anywhere | searched `static/tables` |

### The example, seen from each seat (map 308, stage "QuickBooks setup")

| Seat | What the map holds | What that seat sees today |
|---|---|---|
| Architect | Description: subtasks, "Depends on week-1 cost list", "Due Sun 12/6". Stage goal: "Done when: agreed cost line items exist as QuickBooks categories". Jav's cell: objective and success criteria | Everything |
| Scheduler | — | A card with a title and minutes. No dependency, no due date, no stage goal |
| Performer | — | Stage label on Today and Session. Objective and "Done when" on the Step screen only. No subtasks |

## 4. Rule

**The brief is frozen at Publish version and read from the pinned version. It is never copied onto
a job, a step or a calendar slot, and it never changes under work that is already planned.**

## 5. Do not break

- Stored snapshots and their hashes. A version published before this epic must still verify.
- `work_task`, `work_item` and `planner_task` get **no new text columns**.
- How many tasks a version produces (`jobs/tasks_from_version`). The brief adds context, not tasks.
- "Plans work" keeps its meaning. The new checkboxes are separate.
- `product/validation-publish-execution/` is not edited.

## 6. Non-goals

- Structured due dates or dependencies between steps. The brief carries the architect's words; it does not schedule from them.
- Attachments, images and checklists a performer can tick.
- Editing the brief from the Planner or Execution. It is read-only there.
- Per-person visibility ("only Jav sees this"). A checkbox covers a field on a row, for everyone.

---

## 7. Stories

### US-BRIEF-1-01 — Know what is really live (read-only)

**As** the builder **I want** the live source of every piece this epic touches **so that** I extend what exists and push nothing blind.

```gherkin
Scenario: inventory before any change
  Given local files and the live workspace may differ
  When I fetch live: pub/build_map_snapshot, the Publish version endpoint, jobs/tasks_from_version,
       planner/job_step_hydration, api 555, perform/hydrate_statuses, api 567, and the list_my_tasks tool
  Then I record for each whether local matches live
  And I record the largest brief text that exists on a real map today
  And I change nothing
  And I tell the founder what I found before story 02
```

Counter-measure: no push in this story. If local and live differ, stop and ask which is right.

### US-BRIEF-1-02 — One list of which fields travel, and to whom

**As** the architect **I want** the system to know which fields are instructions and which are private notes **so that** private notes never reach the team.

```gherkin
Scenario: a working field travels
  Given a cell with Tools and Information Needed filled in
  When the brief is built
  Then both appear in the brief

Scenario: a private field never travels
  Given a cell with Pain Points and Employee Constraints filled in
  When the brief is built
  Then neither appears in the brief, for any row, and no checkbox is offered for them

Scenario: a new actor type
  Given an actor type with its own field list
  When a field has no audience set
  Then it does not travel
```

- Each field definition (`webapp/protype-2/src/constants.ts`) gains an audience: `plan`, `execution`, `both` or `none`. **Missing means `none`.**
- The server holds the same list in ONE function (suggested `pub/brief_fields`). A test pins both lists so they cannot drift.
- Applies to every actor type, not only internal.

Counter-measure: the default is "does not travel". A forgotten field stays private instead of leaking.

### US-BRIEF-1-03 — Publish version freezes the brief (snapshot schema v3)

**As** the architect **I want** the brief saved inside the version I publish **so that** planned work never changes when I keep editing the map.

```gherkin
Scenario: publish with a brief
  Given a map with a Description row, stage goals and filled working fields
  When I press Publish version
  Then the snapshot has schema_version 3
  And each stage holds its goal and its Description text
  And each task cell holds its travelling fields
  And unchecked fields contribute nothing

Scenario: an older version still verifies
  Given a version published before this epic
  When its hash is checked
  Then it matches, unchanged

Scenario: editing only the Description
  Given a published map
  When I change one word in the Description row
  Then the map shows unpublished changes

Scenario: text too long (D-5)
  Given one brief field over the limit
  When I press Publish version
  Then publish is refused with a message that names the stage and row
  And nothing I typed is lost
```

- Additive. Schema becomes 3 only when the map has brief content, the same way RATE-1 gated v2.
- The hash covers the brief. Built by fixed-order concatenation, never `json_encode` (CLAUDE.md). Expected hash pinned on both sides.
- No `|` inside any separator string; use `::`.
- Any object-literal value that holds a ternary or a filter with arguments is wrapped or hoisted (CLAUDE.md).

Counter-measure: verify every existing stored version's hash before and after, on a clone of map 178, never the original.

### US-BRIEF-1-04 — The architect sees and chooses which fields travel

**As** the architect **I want** every travelling field marked on the map, with a checkbox I can clear **so that** I always know, and control, what the team sees.

```gherkin
Scenario: defaults need no action
  Given a new map
  Then every working field on Description and on rows that plan work is checked
  And each checked field shows the mark "Shows in Plan and Execution"

Scenario: the mark is visible while building
  Given I am filling a cell
  Then each field that will travel shows its mark beside the field name
  And a field that will not travel shows no mark

Scenario: uncheck a field
  Given Tools is checked on a row
  When I uncheck it and publish a version
  Then that version's brief has no Tools text for that row
  And the mark is gone from that field

Scenario: check it again
  Given Tools is unchecked on a row
  When I check it again and publish a version
  Then Tools is back in the brief

Scenario: a private field has no checkbox (D-3)
  Given Pain Points on any row
  Then it shows no mark and no checkbox
  And it never travels

Scenario: the stage goal and Description
  Given a stage goal and a Description row
  Then each shows the same mark and the same checkbox

Scenario: see it before publishing
  Given a filled stage
  When I open "What the team will see" for that stage
  Then I see the scheduler's view and the performer's view, built from the draft

Scenario: a draft change is not live yet
  Given I uncheck a field on a published map
  Then the map shows unpublished changes
  And planned work keeps the old brief until I publish a version
```

- An uncheck applies to the whole row (D-6).
- Only the **exceptions** are stored: the list of unchecked fields per row. A row with nothing stored uses the defaults, computed in one function, like `does_planned_work`. A new working field added later is therefore on by default.
- Stored in a **side table** (suggested `journey_lens_brief`), not a new column on `journey_lens`. That table has trimmed text columns, and `updateTableSchema` drops their validators (CLAUDE.md).
- The list is a `json` column. **`db.patch` on a json column merges; it does not replace** (CLAUDE.md). Write it in two steps: patch to `null`, then patch the new list. Otherwise re-checking a field would not remove it from the stored list.
- The side table gets its own `GET` list endpoint, merged into the app's state. Without it the checkboxes silently never load (CLAUDE.md, AUTH-1).
- The mark uses an icon and words, not colour alone, and has a tooltip saying where the field appears (Plan, Execution, or both).
- The preview uses the same function as story 03. No second copy of the rule.
- The server applies the list again at Publish version. The checkbox is a help; the server decides.

Counter-measure: the mark is drawn from the same rule the publish uses, so the map can never say "shows" for a field the version leaves out.

### US-BRIEF-1-05 — Every reader returns the brief

**As** the builder **I want** the brief read from the pinned version in one place **so that** all screens and the AI agree.

```gherkin
Scenario: a planned step
  Given a job pinned to a v3 version
  When the Planner, the job detail, Execution or the AI's task list loads it
  Then each step carries the same brief for its stage and row

Scenario: a step on an older version
  Given a job pinned to a v1 or v2 version
  When any reader loads it
  Then the step carries task and done-when as today
  And a flag says "no brief in this version"
```

- ONE function (suggested `brief/for_step`) used by `planner/job_step_hydration`, api 555, `perform/hydrate_statuses` and the `list_my_tasks` tool.
- Stored JSON keys are read through `??` into a `var` before any branch. A snapshot without the key must not crash the loop (CLAUDE.md, RATE-1).
- Audience is applied here: the Planner gets `plan` and `both`; Execution gets `execution` and `both`.

Counter-measure: smoke test with real, non-empty data on all three snapshot versions before trusting a clean push.

### US-BRIEF-1-06 — The scheduler sees enough to place the work

**As** the scheduler **I want** the stage, its done-when and its dependencies on the task **so that** I do not schedule work before the thing it waits for.

```gherkin
Scenario: open a scheduled step
  Given a step with a brief
  When I open it in the Planner
  Then I see the stage name, the stage goal, the Description and the handoffs
  And the text is read-only and says which map version it came from

Scenario: the card
  Given a step with a brief
  Then the card shows the stage name under the title

Scenario: no brief
  Given a step on an older version
  Then I see "This version has no brief. Publish a new version to add it."
```

- Replaces the sentence in the edit window that promises instructions the performer does not get.
- A slot holding several steps shows each step's brief, not only the first.

### US-BRIEF-1-07 — The performer sees what to do

**As** the person doing the work **I want** the instructions on my screen **so that** I do not have to ask what a title means.

```gherkin
Scenario: Today and Session
  Given my steps for today
  Then each step shows its task line, not only the stage name

Scenario: the Step screen
  Given a step with a brief
  When I open it
  Then I see the task, "Done when", the stage goal, the Description, tools and information needed
  And long text is folded with "Show more"

Scenario: on a phone
  Given a 375 px wide screen
  Then the brief reads without sideways scrolling
```

Counter-measure: the brief sits below the action buttons, so Start and Done never move off screen.

### US-BRIEF-1-08 — Bring live work onto a newer brief

**As** the scheduler **I want** to know when a map has a newer version than my job uses **so that** I can decide to take it.

```gherkin
Scenario: a newer version exists
  Given a job pinned to version 3 and the map now has version 4
  When I open the job
  Then I see "A newer version of this map exists" with what changed in the brief
  And nothing changes unless I choose it
```

- **Deferred. Not MVP.** Listed so the gap is visible: without it, fixing a typo in a brief only reaches new jobs.

**MVP scope:** stories 01 to 07.

---

## 8. Governance

| Item | Rule |
|---|---|
| New table | `journey_lens_brief`: `journey_lens_id` (unique index), `hidden_fields` json (the unchecked field keys). Written with the two-step patch. Deleting a row of the map deletes its entry in the same transaction, looped by `id`. Where the stage goal's own checkbox lives is settled in story 01, after reading the live stage tables |
| Existing tables | No changes |
| Validation | Brief field length checked at Publish version (D-5). Friendly message names the stage and row. The typing is kept |
| Error codes | New codes registered in the catalog before use: publish refused for length; unknown row or unknown field on the checkbox endpoint; an attempt to check a private field |
| Events (OBS-1) | Success and failure events for: field checked or unchecked (row, field, who), version published with a brief (field count, total size), brief read failed |
| Health page | A failed brief read shows as an issue. The step still loads with task and done-when |
| Rollback | Delete function 456 and table 180; nothing depends on them until story 03. After story 03: publish goes back to building v2. Readers already handle versions with no brief. No stored data needs undoing |

## 9. Counter-measures

| Risk | What stops it |
|---|---|
| Private notes reach the team | Fields travel only if listed, and missing means no (story 02). The architect previews before publishing (story 04) |
| Old versions stop verifying | v3 only when brief content exists; every stored hash checked before and after on a clone |
| Readers crash on an old snapshot | Keys read through `??`; all three versions smoke-tested with real data |
| Two copies of the rule drift apart | One function builds, one function reads, and a test pins the field list on both sides |
| A checkbox saves but never shows | Dedicated `GET` endpoint for the side table, covered by a UI test after a full reload |
| The snapshot grows too large | Length limit per field; total size recorded on every publish event |
| Every map suddenly shows "unpublished changes" | Expected once, because the hash now covers more. Say so in the release note; do not auto-publish |

## 10. Test plan

- **Unit (`npm test`, protype-2):** field audience list; v3 hash pinned; v1 and v2 hashes unchanged; default checked rule; unchecked-list rule; audience filter.
- **Backend:** each scenario above driven through `runWorkspaceFunction` on a clone of map 178. Workflow test files cannot be run from a session; say so in Test results.
- **UI (Playwright):** a checkbox and its mark survive a reload; a private field offers no checkbox; the preview; Planner edit window; Execution Step screen at 375 px.
- **Existing suites:** `npm test`, `workflow_tests/1–12`, existing Playwright specs. All green before the gate.

## 11. Model guidance

- **Story 03: Opus 5.5.** It changes the publish snapshot and its hash (same risk class as PUB-1). Opus review after.
- **Stories 01, 02, 04–07: Sonnet 5.5.**
- **Fixtures and the field list: Haiku 5.5.**

## 12. Keep a pulse on

- All six decisions are settled. D-5's number (2,000 characters) waits on story 01's measurement.
- Map 308, the founder's example, has **never been published**. It needs a published version before it can show a brief at all.
- Story 08 is deferred. Until it is built, a corrected brief reaches only new jobs.
- Due dates and dependencies stay as the architect's words. If schedulers start reading them by hand every day, that is the signal to make them structured.

## 13. Test results

### Story 02 — field list (2026-11-25, Fable 5.2)

| What | Result |
|---|---|
| `src/brief/briefFields.test.ts`, UT-BRIEF-1-01 to 16 | ✅ 16 of 16 pass |
| Full `npm test` (protype-2) | ✅ 1082 of 1082 pass |
| `tsc --noEmit` | ✅ clean |
| `functions/pub/brief_fields.xs` | ✅ Pushed with the founder's OK: function **456**. Smoke-tested with `runWorkspaceFunction`: returns all 28 entries and the 4 private keys, matching the app's list |
| Table `journey_lens_brief` | ✅ Created with the founder's OK: table **180**, unique index on `journey_lens`. Empty. Nothing reads or writes it yet. Local file `static/tables/180_journey_lens_brief.xs` |
| `workflow_tests/1–12`, Playwright | Not run. Story 02 changes no screen and no endpoint |

Built: `webapp/protype-2/src/brief/briefFields.ts` (the list, the default-checked rule, the unchecked-list rule, the audience filter, the mark's words) and its server twin. UT-BRIEF-1-15 reads the `.xs` file and fails if the two lists differ.

**Differs from the epic:** the audience lives in its own file, not on each field in `constants.ts`. One list is easier to pin against the server than nine templates.

**Choices made by the builder, for the founder to check:**

| Actor type | Travels (who sees it) |
|---|---|
| Internal | Task (both), Entry trigger (both), Tools (execution), Information needs (execution), Decisions (execution), Handoffs (both), Success criteria (both), Deliverable (both) |
| AI agent | Model/agent (both), Input data (execution), Decision/output (both), Confidence threshold (execution), Escalation logic (both), Model owner (plan) |
| Handoff | Trigger event, Upstream dependencies, Handoff output, Timing, Downstream actor (both); Prerequisite data (execution) |
| Vendor | Role at this step, Engagement trigger, Dependency on internal (both); Information needs, Information returned (execution) |
| Customer, Financial, Operations, Engineering, Metrics | Nothing travels |
| Any row | Free text (both) |
| Description row | Its text and the stage goal (both). The stage goal's checkbox lives here (S-7) |

### Story 01 — live vs local inventory (2026-11-25, read-only, by a helper agent)

Nothing was changed in Xano or the repo. No scratch function was needed.

| Check | Result |
|---|---|
| 17 objects compared (snapshot, hash, Publish version api 201, tasks_from_version, job_step_hydration, api 555, hydrate_statuses, api 567, `list_my_tasks`, the "Plans work" pattern, tables 7, 8, 9, 110, 111) | ✅ All exist live and match local in logic. Differences are Xano's formatter only |
| Names free | ✅ table `journey_lens_brief`; functions `pub/brief_fields`, `brief/for_step`. Highest live table id: 179 |
| Route collision for `GET journey_lens_brief` in the journey-map group | ✅ None |
| Longest Description text | 1,637 characters (map 297). 6 values over 1,000, **none over 2,000** |
| Longest stage goal / longest single cell field | 359 / 350 characters |
| **D-5 limit** | **2,000 refuses nothing that exists today.** Kept |

**Not verified:** runtime behaviour (nothing was executed); stored version hashes (story 03 checks them on a clone); table validators in the dashboard; API groups other than journey-map and planner.

**What story 01 changes in the build:**

| # | Finding | Effect |
|---|---|---|
| S-1 | Never paste Xano's live rendering back as source. It drops parentheses this workspace needs | Edit and push the local `.xs` files only |
| S-2 | `list_my_tasks` reads no snapshot today: no task text, no done-when | Story 05 adds a snapshot read to it |
| S-3 | More readers than listed: api 559 (backlog) hydrates on its own; api 548 (board) uses `job_step_hydration` | Added to story 05 |
| S-4 | `schema_version` is read in more places: `pub/verify_version`, `pub/evaluate_readiness`, `ops/audit_rates`, `estimate/compute_estimate`, `exceptions/exception_targets`, apis 607 and 610. Snapshot and hash have other callers too (apis 520, 521; `live/build_publication`) | Story 03 checks each against a value of 3 before pushing |
| S-5 | D-4 is common, not an edge: 350 work cells have free text and no Task field | Confirms D-4 matters. No change to the decision |
| S-6 | `actor_fields` holds numbers, lists and objects as well as text | The brief takes text values only |
| S-7 | The stage goal's checkbox has no table. `journey_stage` cannot take a column | **Builder's call:** the stage goal is one more field on the Description row's entry in `journey_lens_brief` (key `stage_goal`). One uncheck hides stage goals for the whole map, in line with D-6. No second table |
| S-8 | 300 of 675 Description cells and 377 of 675 stage goals are empty | "No brief content" is normal. Screens show nothing for an empty piece, not an error |

### Story 03 — the brief frozen in each version (2026-11-25, Opus 5.5). Local only; nothing pushed yet.

| What | Result |
|---|---|
| `src/brief/briefHash.test.ts`, UT-BRIEF-1-20 to 28 | ✅ 9 of 9 pass |
| UT-BRIEF-1-17 (task line and done-when always shown, no checkbox) | ✅ pass |
| Full `npm test` (protype-2), including the error-code registry guard | ✅ 1092 of 1092 pass |
| `tsc --noEmit` | ✅ clean |
| Old hashes unchanged in TypeScript: v1 golden, v2 golden, rate goldens | ✅ pinned tests pass unchanged |
| New golden `src/fixtures/version-hash-golden-brief.json` | 📌 Hash `ed3cf6bd…170a`. **Not yet reproduced by Xano** |
| Server files changed locally: `pub/canonical_hash` (fn 91), `pub/build_map_snapshot` (fn 92), `pub/brief_fields` (fn 456), Publish version (api 201), `ops/error_catalog` | 📝 **Not pushed, not run live** |
| `workflow_tests`, Playwright | Not run. No screen changed |

**Differs from the epic, and why:**

| # | Change | Why |
|---|---|---|
| S-9 | **No schema v3.** `schema_version` stays 1 or 2. The brief rides in two new arrays, `stage_briefs` and `cell_briefs`, present only when non-empty, and the hash adds their lines only when present | Every reader (estimate, exceptions, backlog, lines, readiness, rates audit, verify) treats `schema_version >= 2` as "this map has an Items row". A v3 would make a map without one look like it has one. With presence-gating no reader changes, and an old version re-serialises to exactly its old bytes |
| S-10 | The task line and done-when are **always shown, with no checkbox** | Tasks are built from them. An uncheck would change how many tasks a version produces, which the epic forbids. The map shows the mark without a checkbox |
| S-11 | The "no `\|` in a string" rule is not used for the hash | `canonical_hash` already uses `"\|"` in strings live and verifies (story 01, finding 8). The brief lines follow that proven format and escape chain |
| S-12 | The length check runs at Publish version only, not on the readiness checklist | Smallest safe change. The refusal names the stage, row and field (E-BRIEF-001) |

**What the brief holds:** per stage, its goal and Description text; per work cell, its free text and its travelling fields (key, who sees it, text), sorted by key. Rows qualify if they plan work or their actor type has listed fields. Text values only (S-6).

**Expected side effect once pushed:** every map whose stages have goals or Description text will show "unpublished changes" once, because its live definition now includes the brief. Nothing is auto-published; planned work keeps its pinned version.

### Story 03 — pushed live and checked (2026-11-26, Opus 5.5, founder's yes)

| What | Result |
|---|---|
| Pushed, in this order | `pub/canonical_hash` (91), `pub/build_map_snapshot` (92), `pub/brief_fields` (456, the story-03 copy with `locked_keys` and `actor_types`), Publish version (api 201, the repo file), `ops/error_catalog` (69) |
| Golden hash reproduced by Xano | ✅ `pub/canonical_hash` over `version-hash-golden-brief.json` gives exactly the pinned canonical string and `ed3cf6bd…170a` |
| Stored versions, before and after | ✅ `ops/audit_rates`: 38 versions both times; 35 verify, the same 3 fail both times (map 200, versions 1–3, a mismatch that predates this story). No new failure |
| Snapshot on real maps | ✅ map 358: four `stage_briefs` (goal + Description) and four `cell_briefs` holding only the free text; map 193 (Items row, v2): readiness unchanged; map 297 (longest text): no length issue |
| Field list was stale live | ⚠️ Found and fixed: live 456 was the story-02 copy (no `locked_keys`), so the task line and done-when were repeated inside `cell_briefs`. After pushing the repo copy they are not repeated |
| Over-long text (D-5) | ✅ throwaway map 377 with 2,232 characters of Description text: `brief_issues` names stage "Stage 1", row `description`, the length and the limit. Map deleted after |
| 201 push | First attempt (earlier the same day, for MAPKIND-1) was refused with "Missing closing ')'": comments **inside** the response object. Moved above it; the repo file then pushed as written (not Xano's rendering, S-1) |
| `ops/error_catalog` | Live had 54 codes, all in the repo copy; the push adds E-BRIEF-001 and MAPKIND-1's three. Nothing dropped |
| Not run | Publish version itself over real HTTP (needs a sign-in token), so `E-BRIEF-001` refusing a publish and a version actually storing `stage_briefs` are not yet seen live. `workflow_tests`, Playwright |

**Expected now:** maps with stage goals or Description text show "unpublished changes" once, because their live definition includes the brief. Nothing is auto-published.

### Stories 04–07

Not built.

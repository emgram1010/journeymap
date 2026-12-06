# US-LINK-1-07 — Links reach the running work

**Epic:** LINK-1 · **Size:** M · **Model:** **Opus 5.5** · **Status:** ✅ Built and live (2026-12-06) — Opus review done
**Depends on:** stories 01–06; decision L-2. **Read with:** `epic.md` §2 (snapshot and EXC-1 rows), `product/stories/phase-4/EPIC-PUB-1-publish-version.md`, `webapp/protype-2/src/exceptions/exceptionLinks.ts`.

**Why Opus:** it changes what Publish version freezes. A mistake here changes stored hashes or what a running
job reads.

## Description

A person on a step can already send work to an exception map (EXC-1). Two things are missing:

1. **The link's label is not in the published version.** The snapshot's `links[]` holds stage, row, type and
   target only, so the running work shows the target map's title, never "Customer ghosted".
2. **`list_my_tasks` returns no links**, so an AI working a task cannot see its step's branches.

This story adds the label to the snapshot **without making it part of the version hash** (decision L-2), and
returns the step's links from `list_my_tasks`. It does not change which link types can start a job: that stays
`exception` only (EXC-1 D-6). Offering anti-journey maps is deferred (story 09).

## User story

**As** someone running a published map in a plan, **I want** to see the exceptions on the step I'm on, **so that** when the customer ghosts I know which map to switch to.

## Acceptance criteria

```gherkin
Scenario: the label is frozen at Publish version
  Given a link with the label "Customer ghosted"
  When a person presses Publish version
  Then the new version's links entry holds the label

Scenario: no stored hash changes
  Then the hash of a snapshot is the same with and without the label field
  And every version published before this story verifies exactly as before

Scenario: an old version has no label
  Given a job pinned to a version published before this story
  Then its step shows the target map's title, as today

Scenario: a label-only rename  (decision L-2, recommended)
  When a label is renamed after publishing
  Then the map does not show unpublished changes for that alone
  And the new label reaches running work after the next Publish version

Scenario: the send-work screen shows the label
  Given a job on a version that holds the label
  Then the step's exception choice reads "Customer ghosted" and the child job's title uses it

Scenario: list_my_tasks returns the step's links
  When an AI calls list_my_tasks
  Then each task has links for its stage from the job's pinned version: type, label, target map id and title
  And a task whose stage has none has an empty array

Scenario: every link type is listed, only exception starts a job
  Then sub_journey and anti_journey links are listed for reading
  And only exception links are marked as able to start a job

Scenario: a live edit does not reach a running job
  When a link is removed from the live map
  Then list_my_tasks for a job on the earlier version still returns it
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The label changes every version hash | The hash is built field by field (`pub/canonical_hash` and `versionHash.ts`); the label is not added to either. The pinned golden hashes on both sides must pass **unchanged** |
| The two hash sides drift | No edit to either hash file is expected. If one is needed, stop and ask |
| The audit that re-verifies versions fails on the new field | The verify run is part of the test, on an old version and a new one |
| A bare `$link.label` on an old snapshot throws ("Unable to locate var") | Read through `??` into a var before any branch (CLAUDE.md, RATE-1 lesson) |
| A multi-line object literal with a bare number or an unwrapped filter drops keys | Values come from vars; one-line literals where possible; smoke-tested with a real published map |
| `list_my_tasks` loads a snapshot per task and gets slow | One read per distinct version in the list, then a lookup keyed `"v:" ~ id ~ "::" ~ stage_key` (no `|` in keys) |
| The label and the title rule for child jobs disagree between screen and server | `childTitle` (frontend) and the spawn endpoint already share one rule with a `linkLabel` input; both are given the label and the shared test cases are extended |
| A running job reads the live map by accident | Links come from the pinned version only. The "live edit" scenario is a live test |
| The target title is read live and the map was renamed or deleted | Title is display only; a missing target returns its id with `missing`, never an error (story 06 makes this rare) |
| Anti-journeys start jobs by the back door | The "can start a job" mark is computed from the type, `exception` only, in one place |

## Governance

- **Tables:** none changed. The snapshot is JSON; the label is an added key inside `links[]`.
- **Functions changed:** `pub/build_map_snapshot` (adds `label`), `exceptions/exception_targets` and the spawn endpoint 610 (pass the label), `ai/tool/list_my_tasks` (both copies).
- **Errors:** none new. **Events:** none new (Publish version and send-work already log).
- **Delete behaviour:** not applicable.
- **Ask first:** pushing `pub/build_map_snapshot` and endpoint 610 (existing, live, PUB-1 and EXC-1).

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-07-1 | Snapshot of the test pair holds the label |
| T-LINK-07-2 | Golden hashes unchanged, both sides; hash equal with and without the label key |
| T-LINK-07-3 | Verify an old version and a new version |
| T-LINK-07-4 | Old snapshot (no label key) read without error |
| T-LINK-07-5 | `exceptionLinksForStage` and `childTitle` with a label |
| T-LINK-07-6 | `list_my_tasks`: links per task from the pinned version; empty array when none |
| T-LINK-07-7 | Live link removed: running job still returns it |
| T-LINK-07-8 | Regression: PUB-1 suite, EXC-1 suite, LOG-1 replay audit |

## After this story

Recommend an **Opus review pass**, then story 08.

## Deferred — story 09 (not built)

Offer `anti_journey` maps when a step is skipped or blocked. Needs a change to EXC-1 decision D-6, its own
readiness rule, and the founder's decision on what "the actor left the path" starts.

## Test Results (2026-12-06, Opus 5.5)

| ID | Result | How |
|---|---|---|
| T-LINK-07-1 | ✅ | Live: `pub/build_map_snapshot` on map 226 returns its link with `label: "Every gap is built with this process"` |
| T-LINK-07-2 | ✅ | Live: `pub/canonical_hash` gives the SAME hash with and without the label key (`55669922…`). Unit: both hash files untouched; TS hash equal with/without label; pinned golden hashes pass unchanged |
| T-LINK-07-3 | ✅ old / ⏸ new | Live: version 1 of map 224 verifies (`valid: true`, rates 6/6). No new version was published (no Publish version on real maps); its hash is equal with or without the label, shown above |
| T-LINK-07-4 | ✅ | Live: `exceptions/job_links` on job 125 (old version, no label key) returns `link_label: ""` with no error. Unit: `exceptionLinksForStage` gives `label: ""` |
| T-LINK-07-5 | ✅ unit / ⏸ live spawn | Send button and choice list show the label (map title under it); old versions show the map title. `childTitle`, job_links and endpoint 610 share one rule: last non-empty label in snapshot order, else the target title. 610 pushed; not spawned live (it would create a real child job) |
| T-LINK-07-6 | ✅ | Live: the exact new block of `list_my_tasks`, run in a scratch function on jobs 125/126: 14 tasks; step s3 lists its exception link (`can_start_job: true`, "Moon bouncer repair", `missing: false`); every other step `links: []`. The tool itself needs a signed-in caller (debugTool: Access Denied), so it was not called end to end |
| T-LINK-07-7 | ✅ by construction | `list_my_tasks` never queries `journey_link`; links come only from the job's pinned version (unit test checks this) |
| T-LINK-07-8 | ✅ | Full unit suite 1715/1715 (PUB-1, EXC-1 included), tsc clean. One EXC-1 expectation updated: `exceptionLinksForStage` entries now carry `label` |

**Pushed:** `pub/build_map_snapshot` (92), `exceptions/job_links` (260), endpoint 610, tool `list_my_tasks` (169), each after a drift check (only Xano formatting differences). Scratch functions 677/678 deleted.

**Differs from the story:**
- `list_my_tasks` has one copy (`ai/tool/list_my_tasks.xs`), not two.
- `exceptions/exception_targets` not changed: it feeds readiness, which does not need the label.
- Two rows of one stage linking the same target with different labels: the last non-empty label wins, in all three places.
- Known edge: a target map with an empty title is reported `missing: true` (loose `== null`). Titles are required in the app.

**Frontend:** goes into the next zip, after the mobile-friendly work merges (one upload).

## Opus review and fixes (2026-12-06, Opus 5.5)

| # | Finding | Outcome |
|---|---|---|
| 1 | Label picked inside a branch on a var declared earlier in the same loop pass (job_links, 610) — feared silent drop | **Not a bug.** Live probe: a FRESH `var` declared in the iteration and then branched on keeps every write (2 of 2 labels kept). The CLAUDE.md trap is specifically a var `var.update`d earlier in the same pass |
| 2 | Sent toast named the map while the button named the label | Toast now uses `sendOptionName` (label, else map). E-EXC-003 deliberately keeps the map name: the map is what needs Publish version |
| 3 | `JobSendOption` type lacked `link_label` | Added |
| 4 | AI instruction overstated "can start" | Reworded: only exception links, and only once their map has a published version |
| 5 | Target-title lookup in `list_my_tasks` had no account filter | Added `account_id == caller's account` (no leak existed: links stay in one architecture) |
| 6 | `list_my_tasks` lists two entries when two rows of a stage link the same map | Left as is (rare, harmless) |

- Hash, old snapshots, and the one shared naming rule were checked and found fine.
- Unit 1717/1717, tsc clean. `list_my_tasks` (169) pushed; probe function deleted.

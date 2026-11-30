# US-COMM-1-03 — Publish check, and freezing the rules into the version

**Epic:** COMM-1 · **Size:** L · **Model:** **Opus 5.5**, then an Opus review · **Status:** ✅ Built, pushed to Xano workspace 1 and proven live on 2026-11-29 (founder's yes). Opus review pass: done, 2026-11-29 (no blockers; fixes below are app-only, not deployed yet)
**Depends on:** stories 01, 02. Re-run story 00 items 3 and 12 first.
**Risky:** this touches Publish version, the snapshot and the version hash.

## Description

Work in flight reads its definition from a pinned version (PRD principle 4). Rules must follow the
same law, or editing a draft would change who gets told about a job already running.

Today the snapshot freezes work rows and items only. This story adds the rules to the snapshot and
adds the rule checks to the publish gate, **without changing the hash of any map that has no rules**.

## User story

**As** a map owner, **I want** Publish version to check my rules and lock them in, **so that** running jobs keep the rules they started with and a broken rule never goes live.

## Acceptance criteria

```gherkin
Scenario: a map with no Communication row
  When it is published
  Then the snapshot text and the version hash are byte-for-byte what they were before this story

Scenario: a map with a Communication row but no rules
  Then the same: identical snapshot and hash

Scenario: rules are frozen
  Given a map with rules
  When a person presses Publish version
  Then the version holds every rule, in a fixed order, with its stage key
  And editing the draft afterwards does not change the version

Scenario: a broken rule blocks publishing
  Given a push rule with no expected action, or a rule on a stage that no longer exists
  When Publish version is pressed
  Then it is refused, the checklist names the stage and the rule, and a link jumps to it

Scenario: an audience that cannot resolve
  Given a rule for "next step performer" on the last stage
  Then publishing is refused with "There is no next step after this one"

Scenario: a warning, not a block
  Given a stage whose rules would tell the same audience about four or more things
  Then publishing is allowed and the checklist shows a warning

Scenario: the check tool agrees with the button
  When check_publish_ready is called
  Then it returns the same rule findings Publish version would

Scenario: knowledge maps
  Given a Knowledge map
  Then it cannot hold a Communication row (it has no steps to fire from)
```

## Design

- `pub/build_map_snapshot` gains a `communication` block: rules sorted by stage order then `rule_key`. **The block is left out entirely when there are no rules**, so old maps hash the same.
- `pub/canonical_hash` appends the block only when present, by explicit concatenation in a fixed field order (never `json_encode`). The TypeScript twin (`versionHash.ts`) does the same.
- `pub/evaluate_gate` calls `comm/validate_rule` (story 02) per rule plus the cross-checks above. `pub/check_map_ready` shares it.
- New function `comm/rules_for_version(version_id)`: the only way anything reads rules at run time.

## Counter-measures

| Risk | Prevention |
|---|---|
| The hash of an existing map changes, so stored hashes stop matching | Golden hashes for map 193's current version and two others are pinned in tests on both sides **before** any edit. They must still pass after |
| Backend and TypeScript hashes drift | The same rule fixtures hashed on both sides; expected value pinned in both test suites |
| An empty rules list still adds an empty block (`[] == null` is true in XanoScript) | Count the rules into an int first; branch on `count > 0`, never on null |
| MAPKIND-1 or BRIEF-1 edited the same files since this was written | Story 00 item 3. Diff live against local before the first edit; stop on any difference |
| Publish fails halfway and leaves half a version | The rule block is built before the transaction; the transaction only writes |
| Rules read from the draft at run time by mistake | `comm/rules_for_version` takes a version id only. A test edits the draft after publish and proves the matcher still sees the old rule |
| The gate gets slower | Rules are capped at 100 per map (story 02). Measure publish time on map 193 before and after |
| The `publish_gate` flag is off for an account | With the flag off, rules are still frozen but not checked. Recorded as a warning event. **Assumed** acceptable; confirm with the founder |
| A static path beside a dynamic one | No new endpoint is added in this story |

## Governance

- **Errors:** `E-COMM-001` to `005` surface through the existing publish checklist; `E-COMM-009` "This rule's audience cannot be resolved on this stage".
- **Events:** the existing publish success and failure events gain `rule_count` in metadata. No new event.
- **Rollback:** the snapshot block is absent for maps without rules, so reverting the functions restores today's behaviour exactly. Versions already published with rules stay valid; nothing reads the block.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-03-1 | Golden hash: map with no Communication row, unchanged (backend and app) |
| T-COMM-03-2 | Golden hash: Communication row with zero rules, unchanged |
| T-COMM-03-3 | Rules frozen; draft edit does not change the version |
| T-COMM-03-4 | Each broken-rule case blocks, names stage and rule |
| T-COMM-03-5 | "Next step" on the last stage blocked |
| T-COMM-03-6 | Noisy stage warns and still publishes |
| T-COMM-03-7 | `check_publish_ready` and the button give the same findings |
| T-COMM-03-8 | Same rules, different input order → same hash |
| T-COMM-03-9 | Knowledge map refuses the row |
| T-COMM-03-10 | Existing PUB-1 suite green |

## Build notes (2026-11-29, Opus 5.5)

**Before any edit:** the four publish functions (91, 92, 94, 402) still had the same live `updated_at` as story 00's check (2026-11-26), so nothing had changed under us. Stored hashes of map 193 version 4 (`1dd2ebf9…`) and version 2 (`87d6c01c…`) verify. Story 00 item 12 (which jobs pin map 193) stays unchecked: that query was declined earlier, and the hash rule below protects pinned work either way.

Differences from the draft above, and why:

- **The Communication row is kept OUT of the snapshot's `lenses[]`.** Story 01 had it adding a `lens|` line, which would change the hash of a map that has the row but no rules, against this story's own acceptance rule. It does no work and owns nothing, so it does not belong in the work definition; its rules travel in their own block. Result: no row, or a row with no rules, = byte-for-byte the old snapshot and hash.
- **The rule checks live in one new function, `communication/gate_findings`** (pure; the gate passes in the one database fact, how many Communication rows the map has). `evaluate_gate` adds its blockers after the knowledge allow-list, so a knowledge map holding the row is refused. Endpoint 520 and `check_publish_ready` already call `evaluate_gate`, so all three give the same findings with no change of their own.
- **New error codes `E-COMM-016`** (audience cannot be resolved: next person on the last stage, previous person on the first, or a stage that is gone) **and `E-COMM-017`** (knowledge map with a Communication row). The draft's `E-COMM-009` was already taken by story 01. Two Communication rows reuse `E-COMM-008`; a key used twice reuses `E-COMM-005`.
- **A knowledge map now refuses the row at creation too** (`ensure_communication_row` asks `map/kind_of`).
- **The checklist shows the rule findings at once** (app twin `gateFindings.ts`), each naming its stage with an **Open** button that selects that stage's Communication cell. The server still checks again on Publish version.
- **Not done: `rule_count` in the publish event's metadata.** It needs another full push of endpoint 201 (the riskiest file) for a number support can already read with `communication/rules_for_version`. Recommended: add it the next time 201 has to change for another reason.
- **The `publish_gate` flag question is moot:** with the flag off, endpoint 201 writes no version at all, so there is nothing to freeze rules into.
- **`step_performer` on a stage with no step is not refused.** The draft does not ask for it; the matcher (story 05) sends such a case to the fallback person and traces why.

**In the repo, not yet live:** new `communication/gate_findings`, `communication/rules_for_version`; changed `pub/build_map_snapshot`, `pub/canonical_hash`, `pub/evaluate_gate`, `communication/ensure_communication_row`, `ops/error_catalog`; app `versionHash.ts` (the `crule` lines), `gateFindings.ts`, `snapshotBlock.ts`, the checklist block. Endpoint 201 is not touched.

## Test Results

**Pushed 2026-11-29 (founder approved), in this order:** new `communication/gate_findings` (570); `pub/canonical_hash` (91) **before** `pub/build_map_snapshot` (92); `pub/evaluate_gate` (94); new `communication/rules_for_version` (572); `communication/ensure_communication_row` (564); `ops/error_catalog` (69). Each existing function was rebuilt from its live source plus the story 03 insertions. Endpoint 201 untouched. Scratch helpers (569, 571, 573) and the throwaway map (392, never published) were deleted afterwards.

| Check | Result |
|---|---|
| App: `gateFindings.test.ts` (18 gate cases, block order, pinned `crule` bytes, **pinned cross-twin sha256**, escaping, draft isolation, backend file checks) | **31 / 31 pass** |
| App: whole `npm test` | **1381 / 1381 pass** before the pinned-hash test was added; `tsc --noEmit` clean |
| **T-COMM-03-1 live: no Communication row, hash unchanged** | Live hash recorded BEFORE the push and again after both functions changed: map 193 `cbf4328c…`, map 295 `a44347eb…`, map 306 `dd95565c…`: **identical** |
| **T-COMM-03-2 live: a row with no rules, hash unchanged** | Throwaway map: `8532d245…` before the row, **`8532d245…` after adding the row** |
| Stored versions still verify | Map 193 v4 (`1dd2ebf9…`) and v2 verify. The integrity audit over all 50 versions: **47 verify; the same 3 that the nightly audit has flagged every day before today** (map 200 v1–v3, hand-built fixtures whose stored "hash" is a placeholder such as `job1-golden-v2-fixture-hash`). Not caused by this story |
| **Twins agree byte for byte** | The same snapshot through the live `pub/canonical_hash` and through `versionHash.ts`: identical canonical text (including the escaped `a\pb
c`) and identical sha256 **`f7e382a7…`**, now pinned in the app test |
| T-COMM-03-3 / -8 live: rules frozen, order fixed | Rules saved out of order came out as s1 r-1, r-2, r-3, r-4, then s3 r-a, r-z; the Communication row is **not** in `lenses[]`. Re-saving the same rules in another order gave the **same hash** (`03d35909…` both times) |
| T-COMM-03-4 / -5 / -6 / -9 live: the 18 golden gate cases through the live `gate_findings` | **All 18 match the app twin**, messages included |
| T-COMM-03-7 live: the check tool and the button agree | `check_map_ready` (the tool's function, which uses the same `evaluate_gate` as Publish version and endpoint 520) on the throwaway map: blocker **COMM_NO_NEXT_STEP (E-COMM-016) naming stage s3 and rule r-z**; warning **COMM_NOISY_STAGE** (4 to plan admins on s1); ready = false |
| Map 193 regression | `check_map_ready` still says ready, with only its existing Items warning |
| Knowledge maps | With the kind set to Knowledge: the gate adds **COMM_ON_KNOWLEDGE_MAP (E-COMM-017)** on top of the knowledge checks; after removing the row, adding it again is **refused with E-COMM-017** |
| Run-time read | `rules_for_version` on map 193 v4 (published before this story): **0 rules, no error** |
| **Not run** | (a) a real Publish version of a map with rules (left out on purpose: a version row can never be deleted; the stored snapshot is exactly what `build_map_snapshot` returns, which was proven above); (b) the checklist block in a browser; (c) `workflow_tests/1–12` and Playwright; (d) publish time on map 193 before and after (not measured; the snapshot run times on maps 193 / 295 / 306 were the same before and after, 3.6 s / 5.2 s / 7.5 s) |

## Opus review (2026-11-29)

No blockers. What was found, and what was done:

| # | Finding | Done |
|---|---|---|
| 1 | Publish version and the "N of M stages ready" pill ignored rule blockers; server-refused rule blockers were listed twice | **Fixed (app).** `publishReady` = stage checks AND no rule blockers drives the button, its tooltip and the pill ("· rules to fix"). Server blockers on the Communication row are hidden only while the checklist already shows them |
| 2 | Findings named the stage but not the rule | **Fixed (app).** Each finding adds "Rule: …" from `describeRule` |
| 3 | Backend `|sort` vs JS ordering unproven for keys like `r-9a` / `r-10b` | **Open, low risk.** Real keys are `r-` + uuid (fixed-length hex), so both sorts agree. Probe it before any other key shape is allowed |
| 4 | Maps published after story 01 holding the row might show "changed" | **Moot.** The newest versions (67, 68) predate the row; no stored version has a `communication` lens |
| 5 | `COMM_RULE_NO_STAGE` cannot fire end to end | **Safe by design.** `journey/remove_stage` deletes the stage's cells, so a rule can't outlive its stage. Check kept as a guard |
| 6 | Nits: duplicate-key tie-break, malformed `rules` crashing the page, links on Communication cells | Malformed `rules` **fixed** (non-list or non-object entries ignored). Others noted, no change |

After the fixes: `tsc --noEmit` clean; `npm test` **1382 / 1382 pass**. Not checked in a browser; not deployed (Xano static hosting needs a rebuild, ask first).

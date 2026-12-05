# US-LINK-1-03 — The AI can change and remove a link

**Epic:** LINK-1 · **Size:** M · **Model:** **Opus 5.5** · **Status:** ✅ Built and live on Xano (2026-12-05) — one live check left (see Not tested)
**Depends on:** stories 01, 02; decision L-4. **Read with:** `epic.md` §2, §7.

**Why Opus:** two new AI write tools pass through the tool gate, one of them deletes, and three existing parts
must keep agreeing with it: Items cells (which rewrite their own links), EXC-1 readiness (which reads exception
links), and the app's own endpoints.

## Description

Today the app can change a link's type and label and delete a link (endpoints 73 and 74). The AI cannot. This
story adds two connector tools, `update_link` and `unlink_map`, and moves the app's two endpoints onto the same
shared functions so there is one rule, not two.

It also fixes the `link_map` tool: its text still tells the AI to call `publish_map` (the AI never publishes) and
to "delete via API", and its two copies in the repo have drifted.

A link change is a change to the **live map**. A published version keeps the links it was published with until
a person presses Publish version again. That is already how it works; this story tests it.

## User story

**As** the owner or an AI, **I want** to rename or remove a link, **so that** test links and mistakes don't stay forever.

## Acceptance criteria

```gherkin
Scenario: rename a link
  When update_link is called with a link id and a new label
  Then the link has the new label, the type is unchanged, and get_map shows it

Scenario: clear a label
  When update_link is called with an empty label
  Then the label is cleared (today the app's endpoint silently keeps the old one)

Scenario: change the type
  When update_link changes an "anti_journey" link to "exception"
  Then the link has the new type
  And the answer says that exception links are checked at Publish version (the target must be published and have an Items row)

Scenario: leave a field out
  When update_link is called with only a label
  Then the type keeps its value (and the same the other way round)

Scenario: nothing to change
  When update_link is called with no label and no type
  Then it is refused in plain words and nothing is written

Scenario: remove a link
  When unlink_map is called with a link id
  Then the link row is gone, both maps still exist with every cell unchanged
  And a second call answers "link not found" without an error storm

Scenario: a link an Items cell owns
  Given a sub_journey link created by an Items cell's method
  When update_link or unlink_map is called on it, by the AI or through the app's endpoints
  Then it is refused and the message says to change the method in the Items cell

Scenario: someone else's link
  When the caller does not own the link's map (or the tool gate refuses the map)
  Then it is refused and nothing is written

Scenario: a published version is not touched
  Given the source map has a published version that holds the link
  When the link is renamed or removed
  Then the published version's snapshot is byte-for-byte the same
  And a job on that version still sees the link

Scenario: every attempt leaves a record
  Then a success records link.updated or link.removed with the old and new values
  And a refusal records link.change_rejected with the reason

Scenario: link_map tells the truth
  Then its text says a person presses Publish version, and that a link is removed with unlink_map
  And both copies of the tool are the same and both pass through the tool gate
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The app and the AI follow different rules | `journey/link_update` and `journey/link_remove` hold the rules. Endpoints 73 / 74 and both tools call them. No rule in a caller |
| An outside change fights the Items cell and is silently undone on its next save | `managed` links are refused for every caller (new code). "Managed" = `sub_journey` on a cell of the Items row, the exact set endpoint 605 rewrites |
| "Field left out" is mistaken for "set to empty" and a label is wiped | Raw input with a sentinel (`__absent__`), the three-way split from CLAUDE.md. Tested: omitted, empty, value |
| A retype quietly changes which maps can start a job | The answer states it; `check_publish_ready` is run in the test before and after to show the readiness change is reported |
| The AI deletes the wrong link | The tool takes a link id only (from `get_map`), returns what it removed (type, label, both map titles), and logs the old values so a person can recreate it |
| The tool gate does not know the new tools | Added to `aim/policy` as `draft_map`, to `journey/tool_gate`'s write kinds, to the COP-1 tool list, and to the TOOLMAP-1 binding list |
| A tool is added in one place and missing in another | Four files per tool (`ai/tool`, `tools/N`, both MCP server files). A test lists all four for each new tool |
| Changing endpoints 73 / 74 breaks the architecture page | Their inputs and answers stay the same. The page's rename / delete is in the regression run |
| Removing a link changes a hash that is already stored | Only the live map changes. Test: the stored version hash and snapshot are compared before and after |
| The delete only removes one of two duplicate rows | Delete is by link id. Duplicates (if story 00 found any) are listed for story 06 |
| A failure after the write loses the event | The write and nothing else is in the transaction; the event is logged after, and a refusal is logged before the error is raised |

## Governance

- **Tables:** none changed. **Functions (new):** `journey/link_update`, `journey/link_remove`, `journey/link_is_managed`.
- **Tools (new):** `update_link`, `unlink_map` (four files each). **Changed:** `link_map` (text, both copies), endpoints 73 and 74 (call the shared functions).
- **Errors (new codes, both catalogs):** link not found · not your link · link owned by an Items cell · nothing to change.
- **Events:** `link.updated`, `link.removed`, `link.change_rejected` (ids, old and new values).
- **Delete behaviour:** a real delete of one `journey_link` row. Neither map, no cell and no version is touched.
- **Ask first:** pushing the changed endpoints 73 / 74 (existing, live).

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-03-1 | `link_update`: label only, type only, both, neither; omitted vs empty vs value |
| T-LINK-03-2 | `link_remove`: row gone, maps and cells unchanged, second call is "not found" |
| T-LINK-03-3 | Managed link refused for the tool AND for endpoints 73 / 74 |
| T-LINK-03-4 | Not the owner / gate refusal: nothing written |
| T-LINK-03-5 | Published snapshot and stored hash identical before and after |
| T-LINK-03-6 | Retype to and from `exception`: readiness result changes and is reported |
| T-LINK-03-7 | Events for success and refusal |
| T-LINK-03-8 | Each new tool present in all four files and in `aim/policy` |
| T-LINK-03-9 | `link_map`: both copies identical, gate present, text has no `publish_map` |
| T-LINK-03-10 | Regression: architecture page rename and delete, Items cell save, EXC-1 send-work |

## After this story

Recommend an **Opus review pass** before story 04 (CLAUDE.md model guidance).

## Test Results (2026-12-05, Opus 5.5)

- **Functions (live):** `journey/link_is_managed` (663), `journey/link_update` (664), `journey/link_remove` (665). They hold every rule; nothing else decides.
- **Tools (live):** `update_link` (216), `unlink_map` (217), both gated as writes and refusing a caller with no account. `link_map` (69) text fixed; `tools/69_link_map.xs` now identical to `ai/tool/link_map.xs`.
- **Registered:** MCP server 8, `aim/policy` (both `draft_map`, L-4), TOOLMAP bindings (370). Not in the two copilots, same as `link_map`.
- **Endpoints 73 / 74 (live):** same inputs and answers, now call the shared functions. Live was checked against local first: no drift.
- **Error codes (both catalogs, backend pushed):** E-LINK-001 not found · 002 other account · 003 an Items cell owns it · 004 nothing to change · 005 unknown type.
- **Tests:** `links/mapLinksFiles.test.ts` 28 of 28 (10 new, run red first: 10 failed). Whole `npm test` 1648 of 1648; `tsc` clean.
- **Live, on the functions (temporary links, all deleted; table back to 20 rows, checked by count):**
  - Label only → type kept. Type only → label kept. Label "" → cleared. Neither → E-LINK-004, nothing written.
  - Other account → E-LINK-002. Type "bogus" → E-LINK-005.
  - Managed (sub_journey on an Items cell): update and remove both refused E-LINK-003, row untouched. An exception on an Items cell retyped to sub_journey also refused.
  - Remove → row gone, answer names both maps. Second remove → E-LINK-001.
  - Events: 3 `link.updated`, 2 `link.removed`, 7 `link.change_rejected` with the right codes.
  - Retype anti_journey → exception: answer carries the Publish version note, and `check_publish_ready` gains an `exception_map_unpublished` warning for that cell (none before).
  - Published version 78 of map 193: hash of the whole row identical before and after renaming and removing a link from that map.
- **Live, on the tool:** `update_link` with no sign-in is refused (Access Denied), link 52 unchanged.

**Differences from the story**

- **Ownership is the source map's account**, not `link.owner_user` (0 on some rows). Any member of the account can now change a link through the app, as with every other map write since SEC-1.
- **A fifth code** (E-LINK-005, unknown type) and a second managed check: retyping a link INTO a managed one is refused too.
- **"Four files per tool"** turned out to be three here: there is no numbered `tools/N` copy for new tools (tag tools have none either); `mcp_servers/8_journey_map.xs` is stale and was not edited.
- **The app's edit box still cannot clear a label**: it leaves the label out when blank. The endpoint now supports clearing; the UI is unchanged (out of scope).

**Not tested**

- **The two tools' happy path through the real connector.** This session's connector still lists its old tools; they appear after a reconnect. Run once: `update_link` then `unlink_map` on a temporary link.
- **T-LINK-03-10 regression in the browser** (architecture page rename/delete, Items save, EXC-1 send-work): not run. Endpoints keep their inputs and answers; `workflow_tests/1–12` and Playwright not run.
- **Pre-existing, not from this story:** the backend catalog copy lacks many app codes (for example E-TEAM-005).

## Opus review (2026-12-05, Opus 5.5)

Read fresh: `link_update`, `link_remove`, `link_is_managed`, both tools, endpoints 73/74, endpoint 605, `tool_gate`, and the two app screens that call 73/74.

**Fixed in this review (app only, nothing pushed to Xano)**

- **The app swallowed every refused link change.** `ArchitectureGraph.tsx` (edit popover) had `try/finally` with no `catch`, and `ArchitectureDetail.tsx` put the link back with no message. Before this story nothing was refused; now an Items-owned link answers E-LINK-003, so a person saw "nothing happened" (or the link vanish and come back). Both now show the server's own sentence (`friendlyError`).
- **Clearing a label in the popover kept the old label.** It sent `label: undefined` for an empty field. It now sends `""`, which endpoint 73 treats as "clear" since this story.
- Test T-LINK-03-11 guards both. `npm test` 1649 of 1649; `tsc` clean. Needs a frontend rebuild to reach the live app.

**Checked and fine**

- The managed rule matches endpoint 605 exactly (`sub_journey` + that cell), including a retype into or out of `sub_journey`.
- A missing link through the tools: `tool_gate` skips the map check for id 0, so the caller gets E-LINK-001, not a confusing gate error.
- A link in another account through the tools: `tool_gate` refuses first and answers as "not found" (COP-2), so the AI cannot probe other accounts.
- Retype cannot create a duplicate: target and cell are unchanged, and the (cell, target) pair is already unique.

**Open, not fixed (decision for the founder)**

- **`link_map` (and the app's create endpoint) can still CREATE a managed link**: a `sub_journey` link on an Items cell. The next Items save of that cell deletes it (605 removes sub_journey links not in the method lines), and `update_link`/`unlink_map` refuse it in the meantime. Recommended fix: the same `link_is_managed` refusal (E-LINK-003) in `link_map` and the create endpoint.
- **Minor:** endpoint 73/74 answer E-LINK-002 for a link in another account, which confirms the id exists. The tools do not leak this (the gate answers first). Low risk; ids are sequential anyway.

**Follow-up (founder approved 2026-12-05): refuse creating a managed link**

- New `functions/journey/link_create_guard.xs` (reuses `link_is_managed`, logs `link.create_rejected`, raises **E-LINK-006**, its own code: GUARD-REG-01 caught that reusing E-LINK-003 gave one code two meanings). Called before the write in `link_map` (both copies) and endpoint 71. The map editor (`App.tsx`) shows the refusal. Exception and anti_journey links on Items cells are still allowed.
- T-LINK-03-12 written first (red), now green; 30 of 30 link tests; `tsc` clean. Live tool 69 and endpoint 71 matched local before editing (no drift).
- **Live (2026-12-05, after a Xano 503 outage cleared):** function `journey/link_create_guard` (id 668), tool `link_map` (69) and endpoint 71 pushed. On the Items cell 10170 (map 193): `sub_journey` refused with E-LINK-006; `exception` allowed. A non-Items cell (11438) allows `sub_journey`. The tool path through `debugTool` stops at sign-in (Access Denied), so it was not run end to end; the guard it calls is the one tested. No link rows were written. Scratch function deleted.
- E-LINK-006 added to both error catalogs. `npm test` 1650 of 1650; `tsc` clean. The map-editor and architecture-page messages need a frontend rebuild to reach the live app.

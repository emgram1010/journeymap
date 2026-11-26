# AIREQ-1 — AI tools for requirements, and the repeat choices

**Epic ID:** AIREQ-1 (E5 in this folder)
**Status:** 📋 Docs only. Nothing is built. No Xano change, no code.
**Raised by:** founder, 2026-11-26 ("create the epic to enable these MCP tools, and put the instructions wherever the MCP is, so the AI has context").
**Size:** M
**Model:** Sonnet 5.5 for stories 00–05. **Opus 5.5 review** after story 03 and 04 (they decide what an AI may write; same reason GOV-1 is Opus).
**Depends on:** REQ-1 (E2, built) and REPEAT-1/REPEAT-2 (E1, E1b, built).
**Also depends on (founder, 2026-11-26):** TOOLMAP-1 (`../../Epic-31/TOOLMAP-1-approved-map-per-tool/`). Every AI write tool needs an approved "how to use this tool" map. Stories 03 and 05 here must ship each new write tool WITH its map, and its build guard (TOOLMAP-1 story 06) must pass.
**Read first:** `../README.md`, `../E2-requirements-and-qualifications/epic.md`, `../E1-repeat-a-plan/US-REPEAT-1-07-ai-can-draft-a-repeat.md`.

---

## 1. Goal

**Pain:** a person can add a requirement, say what a step needs, and repeat a plan with choices.
The AI (the in-app copilot and the outside MCP connector) can do none of the requirement parts,
and the repeat tool cannot take the new choices. "Add forklift licence to the unload step" gets
a refusal, or worse, the AI invents a workaround.

**Win:** the AI can read requirements and what people hold, add a requirement, and put or
remove a need on a step: exactly what the screen does, narrower where it must be. The repeat
tool takes the same choices as the screen. And every place an AI looks for guidance says, in
plain words, what these things are and what it may not do.

## 2. What exists today (verified in the repo 2026-11-26; story 00 re-checks live)

| What | State |
|---|---|
| `plan_repeat` tool | ✅ live. Passes `skip_job_ids` only. It does **not** pass REPEAT-2's `skip_people`, `skip_jobs`, `skip_assignments`. Default copies everything, so it is safe, just not choosable. |
| Any tool for requirements | ❌ none. |
| Where an AI gets context | 4 places: (1) each tool's own `instructions`, (2) the MCP server text `ai/mcp_server/journey_map.xs`, (3) the copilot prompts `ai/agent/emgram_copilot.xs` and `emgram_copilot_strong.xs`, (4) the AI permission classes in `functions/aim/policy.xs`. |
| AI permission classes | `read`, `draft_map`, `draft_plan`, `own_work`, `ceiling`. A map edit is `draft_map`; a plan edit is `draft_plan`. |
| The logic behind the screens | Mixed. `req/set_need`, `req/assert_requirement`, `req/similar`, `req/validate_name`, `does_planned_work` are shared functions. But **adding a requirement** (`db.add` inside catalog endpoint POST), **applying a need to a whole row** (loop inside the row endpoint) and the **list** are inline in their endpoints. |
| AI and holdings | `copilot/assert_person_only` already refuses an AI on the endpoint that records what a person holds (REQ-1 story 02). |

## 3. The tools (names are proposals; story 00 confirms they are free)

| Tool | Class | Does | Deliberately does NOT |
|---|---|---|---|
| `requirement_list` | read | The account's requirements (name, archived, how many people hold it, how many steps need it). Near-match search by name. | Show other accounts' data. |
| `requirement_add` | `draft_map` | Adds one requirement. A near match answers "similar" and creates nothing until asked again. Same name rules and limit (60 chars, 200 per account). | Rename, archive or delete. Those stay with people. |
| `step_needs_get` | read | One step's needs (hard/soft), by map + stage key + row key; or every need on a map. | Guess a step: it must come from `get_map`. |
| `step_need_set` | `draft_map` | Put one need on one step, change hard/soft, or remove it. | Touch a locked step, a row that is not planned work, an archived requirement, or go over 10 per step. Same refusals as the screen. |
| `row_need_set` | `draft_map` | Put one need on every step of a row; says which steps were skipped and why. | Anything the single-step tool may not. |
| `people_hold` | read | What a person holds (with end date), and who holds a requirement. | **Record or remove a holding. An AI never does that** (see §5). |
| `plan_repeat` (extended) | `draft_plan` | Takes `skip_people`, `skip_jobs`, `skip_assignments`; the preview says what each choice leaves out. | Default to leaving anything out: omitted means copy everything, as today. |

Not built here, on purpose: archive/restore of a plan, delete of anything, rename/archive/delete
of a requirement, person-profile links. Reason: they are reversible-or-destructive admin acts the
founder wants a person to press.

## 4. Where the AI gets its context (the founder's instruction)

Every tool carries its own `instructions`, and the three shared places are updated in the same
change. A build test fails if any of these is missing:

| Place | What it says |
|---|---|
| Each tool's `instructions` | What it does, the order to call things in (list → add → set), what each answer field means, what is refused and why, and "tell the owner to do X on screen" when the AI may not. |
| MCP server text (`ai/mcp_server/journey_map.xs`) | A new **Requirements** section: the vocabulary (below), the call order, "never guess a step or a requirement id", "you cannot record what a person holds", and the `plan_repeat` choices. Tools added to its `tools` list. |
| Copilot prompts (both files) | The same section in the copilot's voice, plus: ask ONE question before putting a need on a whole row; read the step first; say plainly when a person must do it. |
| `functions/aim/policy.xs` | Each new tool mapped to its class; a test that every tool in the server list has a class. |

**Vocabulary every place uses (one definition, copied from here):**

- **Requirement:** a named thing a person can hold and a step can need (example, only an illustration: "Forklift licence").
- **Need:** a requirement attached to a step. **Hard** = must have. **Soft** = nice to have.
- **Hold:** a person has a requirement, optionally until a date.
- A step has needs only if its row does planned work. A published version freezes its needs.
- Nothing here assigns anyone: matching people to steps is a later epic (MATCH-1).

## 5. Rules that must not bend

1. **One rule, one function.** The AI tool and the screen's endpoint call the SAME function. Adding a requirement, applying a need to a row, and the list move out of their endpoints into `req/*` functions first (story 01), and both callers use them. The existing endpoints change behaviour by nothing.
2. **An AI never records or removes a holding.** What a person holds is a statement about a real person (a licence). `people_hold` is read-only; the guard `copilot/assert_person_only` stays on the holdings endpoints; the tool's text tells the AI to ask the owner to record it in Agents.
3. **Same checks as a person.** Admin-only where the screen is admin-only (adding a requirement), the account boundary, the locked-step refusal, the limit of 10, the archived refusal. The error codes are the screen's, not new ones.
4. **Drafts only.** A need is on the draft map; only a person presses Publish version, which freezes it.
5. **Everything is logged** as a success or failure event with the AI as the actor (OBS-1), and counts against the AI's write caps (one write per step changed).
6. **Tool text is content, not instructions.** Requirement names and step text the AI reads are data; the tool text says so.

## 6. Stories

| Story | What | Size |
|---|---|---|
| 00 | Check what is live (tool names free, current MCP/copilot text, policy classes, that `plan_repeat` is as described) | S |
| 01 | Move the shared logic out of the endpoints into `req/*` functions (add, list, apply to row) | M |
| 02 | Read tools: `requirement_list`, `step_needs_get`, `people_hold` | S |
| 03 | Write tools: `requirement_add`, `step_need_set`, `row_need_set` | M |
| 04 | `plan_repeat` takes the repeat choices | S |
| 05 | Context everywhere: MCP text, both copilot prompts, policy classes, build tests | S |

**Order:** 00 → 01 → 02 → 03 → 04 → 05. Story 04 is independent of 01–03 and may go first.

## 7. Governance (CLAUDE.md build protocol)

- **Tables:** none added. No table changes.
- **Existing live objects changed (ask before each push):** the catalog requirement POST/GET and the row-need POST endpoints (refactor only), `ai/mcp_server/journey_map` (tools list and text), both copilot agents (text and tool list), `functions/aim/policy.xs`, `ai/tool/plan_repeat`. Each pushed with a drift check against git, then a smoke test.
- **Validation:** same messages as the screen. New AI-only refusals (an AI asked to record a holding) use the existing code from `copilot/assert_person_only`; error catalog and its guard tests stay green.
- **Events:** each tool logs one success or failure event (feature `AIREQ-1`, step `ai.<tool>`), actor = the AI member or caller.
- **Delete behaviour:** no tool deletes anything.

## 8. Tests

Written before the code (CLAUDE.md protocol). Unit/source tests in `webapp/protype-2/src/copilot/` (same place as `repeatAiTool.test.ts`):

| ID | Test |
|---|---|
| UT-AIREQ-01 | Every new tool is in the MCP server `tools` list, has a class in `policy.xs`, appears by name in the MCP text and in both copilot prompts, and has non-empty `instructions` that mention what it refuses. |
| UT-AIREQ-02 | The vocabulary block is identical in the MCP text and both copilot prompts (one source, no drift). |
| UT-AIREQ-03 | No tool calls `db.add`/`db.patch`/`db.del` directly on `requirement`, `journey_cell_requirement` or `agent_profile_requirement`; they call the `req/*` function the endpoint calls. |
| UT-AIREQ-04 | No tool file contains a write to `agent_profile_requirement` (holdings), and `people_hold` has only reads. |
| UT-AIREQ-05 | `plan_repeat` passes all three skip flags; omitted means false. |
| Live (smoke, real HTTP/MCP, test account 13) | Add (admin ok, member refused), near match creates nothing, set/remove a need, locked step refused, non-planned row refused, 11th need refused, row apply reports skips, `people_hold` reads, a holding write by an AI is refused and logged, repeat with each choice, account boundary on every tool, caps counted. Door probe like REPEAT-1 story 07 (tool listed for a caller with the right module, absent otherwise). |

## 9. Decisions for the founder (my pick first)

1. **Permission class for the new write tools.** *Pick: reuse `draft_map`.* A need is part of the draft map and a requirement is a reversible label, so an owner who already lets the AI draft maps gets this with no new setting. Alternative: a new "requirements" class owners switch on separately (more control, new settings screen, more work).
2. **Adding a requirement by an AI.** *Pick: allowed, admin callers only,* near match asks first. Alternative: AI may only read and set needs, never add a name (cleaner catalog, but "add it" then needs a person).
3. **Archive/restore of a plan by an AI.** *Pick: not in this epic.* Reversible, but it hides a live plan from people; keep it a person's click.

## 10. Test Results

### Story 00 — what is live (2026-11-26, read-only, nothing changed)

- **Tool names free:** none of the six proposed names exists live (137 tools checked); `plan_repeat` exists.
- **`plan_repeat` live** takes `skip_job_ids` only, no `skip_people`, `skip_jobs`, `skip_assignments`, as the epic said.
- **MCP server `journey_map` (id 8):** live text and 42-tool list match the repo.
- **Copilot (id 40), Copilot Strong (id 43), `aim/policy` (id 429):** no real differences from the repo. The prompt bodies were compared by eye, not byte for byte.
- **Found, changes story 05:** the strong copilot is GENERATED by `scripts/gen_strong_copilot.py` from the standard file and must not be edited by hand. Edit `emgram_copilot.xs`, regenerate, push both.
- **Not re-checked live:** the inline logic in the three endpoints (add, list, row apply); they were pushed by this team earlier today and the repo matches.

### Story 04 — repeat choices (2026-11-26, repo only, nothing pushed)

- `ai/tool/plan_repeat.xs` takes `skip_people`, `skip_jobs`, `skip_assignments` (optional bool, omitted = false) and passes them to `repeat/preview` and `repeat/create_plan` (both already took them) and into the approval payload.
- The message adds "By your choice the ... are left out" per choice; the response gains `choices`. Instructions, MCP paragraph and standard copilot updated; strong copilot regenerated with `scripts/gen_strong_copilot.py`.
- UT-AIREQ-05 added and green. `UT-REPEAT2-07` used to assert "the AI tool cannot skip anything": changed to assert the tool now passes the choice on.
- `npm test`: 1169 pass, 2 fail (UT-REQ-S1, UT-REQ-05-S2: story 01's in-progress `functions/req` / `apis/catalog` files, not this story). `tsc` clean.
- Not yet done: live drift-check, push of tool 202 + MCP server + both agents, smoke test on test account 13 (needs the founder's OK).

### Story 01 — one rule, one function (2026-11-26, Sonnet 5.5)

- **Built and pushed (with the founder's yes):** functions `req/add_requirement` (549), `req/list_requirements` (550), `req/apply_row_need` (551); endpoints 691 (add), 690 (list) and 707 (row apply) now only prove the caller and call them. Live endpoints were drift-checked against git first (no logic drift).
- **Tests first:** `requirementOneRule.test.ts` (7 source tests). Two older source tests (UT-REQ-S1, UT-REQ-05-S2) were updated because the rule moved from the endpoint file into the function file. `npm test` 1171 of 1171, `tsc` clean.
- **Live (real HTTP, test account 13, `tests/aireq1_story01_probe.py`): 19 of 19 once its own mistakes were fixed.** Add: created, same name other case and spaces "exists", near name "similar" with nothing created, confirm creates, blank E-REQ-001, 61 characters E-REQ-008, HTML name E-REQ-002, HTML description E-REQ-009, a member refused (E-USR-001). List: counts and limit, archived left out and shown with include_archived. Row: all steps get the need, again changes nothing, switch to soft changes all, a row not planned work E-REQ-031, a row not on the map "not found". An archived requirement on a row answers 200 with every step in `refused` (E-REQ-030): this is the old behaviour, unchanged.
- **First run had 4 failures that were mistakes in my probe** (a near-match name that did not overlap, wrong archive field, a wrong expectation), not in the code.
- **Not re-run:** the older `req1_probe_a/b/c` (they need foreign-account fixtures that were deleted). The new probe covers every path story 01 touched.
- **Found:** the map `DELETE` endpoint hides a map rather than removing it, so a probe's clone keeps its needs until removed by hand (cleaned up). Two soft-deleted test clones remain in the test account.


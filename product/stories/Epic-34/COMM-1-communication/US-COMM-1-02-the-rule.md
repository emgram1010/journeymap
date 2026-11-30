# US-COMM-1-02 — The rule: shape, editor, validation

**Epic:** COMM-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built, pushed to Xano workspace 1 and checked live on 2026-11-29 (founder's yes). Workflow tests 1–12, Playwright and one AI-tool refusal are still open (see Test Results)
**Depends on:** story 01

## Description

A Communication cell holds that stage's rules. A rule is six choices from fixed lists and one short
message (the full shape is in `epic.md` §2). This story builds the editor in the cell panel, the
save endpoint, and the server check. It does not send anything.

## User story

**As** a map owner, **I want** to say "when this happens at this stage, tell this role, this urgently, so they do this", **so that** the right person hears about it without me posting by hand.

## Acceptance criteria

```gherkin
Scenario: add a push rule
  Given the Communication cell of a stage
  When the owner picks a trigger, an audience, an expected action and an urgency, and writes a message
  Then the rule is saved on the draft and shown as one line: "When blocked → tell plan admins → resolve (now)"

Scenario: a push rule must name an action (principle P-1)
  When a push rule is saved with no expected action
  Then it is refused with "Say what the person should do, or make this an FYI" and the typing is kept

Scenario: an FYI rule
  When the owner picks kind FYI
  Then audience, expected action and urgency are not asked for
  And the line reads "FYI: step done → report only"

Scenario: only known values
  When a rule arrives with a trigger, audience, action, urgency or topic that is not in its list
  Then it is refused, naming the field

Scenario: the message
  Then it is at most 280 characters and uses only the listed placeholders
  And it cannot contain a web address, an @mention or a channel name

Scenario: the cell shows what a person will see
  When the owner opens a rule
  Then a preview shows the message with example values filled in

Scenario: an AI drafts a rule
  When an AI tool proposes a rule
  Then the same server check runs, the rule is saved on the draft only, and nothing is live until a person presses Publish version

Scenario: limits
  Then a stage holds at most 10 rules and a map at most 100
```

## Design

- Stored in `journey_cell.actor_fields.rules[]`, the same pattern as the Items row's `lines`.
- One validator function `comm/validate_rule` used by the save endpoint and by the publish check (story 03). TypeScript twin for the editor.
- The lists (triggers, audiences, actions, urgencies) live in one catalog file with a twin, like the error catalog. A test keeps them equal.
- `rule_key` is made by the server on first save and never changes; the editor never sends one for a new rule.
- New AI tool **not** in the MVP. The generic cell tools refuse a system-row cell and name this story's endpoint.

## Counter-measures

| Risk | Prevention |
|---|---|
| A channel sneaks into a rule ("post in #inventory") | No channel field exists. The message check refuses `#`, `@` and web addresses |
| A customer's name is typed into a message | Placeholders only fill ids and counts. The editor says so. The message is static text the map owner wrote; reviewed at publish by a person |
| Omitted optional inputs arrive as `""` / `0` (CLAUDE.md) | Read the rule list from the raw JSON body; every field checked with explicit `!= ""` |
| `db.patch` on a json column merges, so a removed rule comes back | Two-step patch (null, then the new value) inside a transaction. A test removes a rule and re-reads |
| A ternary or piped value inside an object literal drops later keys | Build each rule object from plain variables; a live smoke test saves a rule and reads back every key |
| The catalog drifts between backend and app | One test loads both and compares |
| `rule_key` reused after a delete, so an old notification points at the wrong rule | Keys are random and never reused; the validator refuses a key seen on any earlier version of this map |
| Too many rules bury people (the team already said so) | Per-stage and per-map limits; the editor shows "this stage already tells plan admins about 3 things" |
| A rejected save loses typing | The form keeps its state on any error |

## Governance

- **Errors:** `E-COMM-001` to `E-COMM-006` (see `epic.md` §8).
- **Events:** `comm.rule.saved`, `comm.rule.rejected` (with the error code), `comm.rule.removed`.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-02-1 | Save a valid push rule; read back every field |
| T-COMM-02-2 | Push rule with no action refused; typing kept |
| T-COMM-02-3 | FYI rule saved with no audience, action or urgency |
| T-COMM-02-4 | Unknown trigger / audience / action / urgency / topic each refused by name |
| T-COMM-02-5 | Message: too long, unknown placeholder, `#`, `@`, web address each refused |
| T-COMM-02-6 | Remove a rule; it is gone on re-read |
| T-COMM-02-7 | 11th rule on a stage refused |
| T-COMM-02-8 | Backend and app catalogs are equal |
| T-COMM-02-9 | The junk-input list from VAL-1 against the message field |
| T-COMM-02-10 | UI: add, edit, preview, remove |

## Build notes (2026-11-29, Sonnet 5.5)

Differences from the draft above, and why:

- **Topic is a short id, not yet a list.** The account's topic list is a table that story 04 builds (`comm_topic`). Until then a topic must look like a key (letters, numbers, hyphens, at most 40) or be empty. Story 04 and the publish check (story 03) add "must be one of the account's topics".
- **Rule keys.** The server mints each new key (`r-` and a random id) and a sent key must be one this cell already holds, once. "Refuse a key seen on any earlier version" waits for story 03, because versions do not hold rules until then.
- **Three more error codes** so every refusal names its cause: `E-COMM-013` (a field is not on its list; the answer names the field), `E-COMM-014` (address, @mention, channel name or formatting in the message), `E-COMM-015` (100 rules on a map). `001`–`006` are as drafted.
- **The map limit of 100 is the server's.** The editor can see only its own cell, so it enforces 10 per stage and leaves 100 to the server.
- **"Web address" is a plain substring test** (`://`, `www.`, and `.com .net .org .io .app .dev .biz .info`), because the backend cannot hold a regex with alternation (a pipe inside a string literal breaks the XanoScript parser). The app twin does the same, so both give one answer. A message like `Done.com` is refused; that is the accepted cost.
- **AI cell tools:** `update_actor_cell_fields` refuses a Communication cell (`E-COMM-009`) and `fill_cells` skips it and says so in `skipped_detail`. The content-only tools (`update_cell`, `batch_update`) are untouched: they cannot write rules, and the grid shows rules, not content.
- **One shared golden file** (`ruleFixtures.json`, 41 rule cases and 11 list cases) is run by the app twin now and by the backend through `runWorkspaceFunction` once pushed.
- **FYI rules** drop an audience, action and urgency they are sent instead of refusing them.

**In the repo, not yet live:** new functions `communication/rule_catalog`, `communication/validate_rule`, `communication/validate_cell_rules`; new endpoint file `NEW_…communication_cell_journey_cell_id_rules_PUT.xs` (`PUT journey_map/{id}/communication-cell/{cell_id}/rules`); changed `ops/error_catalog`, tools `update_actor_cell_fields` and `fill_cells`; app: `ruleCatalog.ts`, `ruleValidation.ts`, `CommunicationCellEditor.tsx`, the API call, the cell panel and Save & Close wiring. No table or schema change.

## Test Results

**Pushed 2026-11-29 (founder approved):** new functions `communication/rule_catalog` (565), `communication/validate_rule` (566), `communication/validate_cell_rules` (567); new endpoint **714** `PUT journey_map/{id}/communication-cell/{cell_id}/rules`; edited `ops/error_catalog` (69), tools `update_actor_cell_fields` (12) and `fill_cells` (51). The two tools were compared with the last commit before overwriting and matched. No table or schema change. A scratch runner function (568) was used for the golden cases and deleted afterwards; so was the throwaway map (391).

| Check | Result |
|---|---|
| App: `ruleValidation.test.ts` (65 tests) | **65 / 65 pass** |
| App: whole `npm test` | **1351 / 1351 pass**; `tsc --noEmit` clean; error-code guard passes with the 9 new codes |
| Live: all golden cases through the real validators (35 rule cases and 11 list cases, plus the 281-character message and 41-character topic run directly) | **All match** the golden file: same ok / code / field, FYI fields dropped, message trimmed, key carried through, limits 10 and 100, held / unknown / duplicate keys. (Two of my own mistyped inputs were caught and re-run correctly.) The exact 280 / 281 boundary and the 10 000-character message are proven by the app twin only |
| Live, in the browser (founder signed in), throwaway map 391: add a rule | The new rule reads **"When blocked → tell plan admins → resolve (now)"**; the FYI rule reads **"FYI: step done → report only"** and shows no audience, action or urgency boxes |
| Live: Save with an empty message | Refused on screen, **"Write the message people will see. (E-COMM-004)"**, rule kept |
| Live: message with `#inventory` | Refused on screen, **E-COMM-014**, **the typing stayed in the box** |
| Live: preview | "Triage on Order 1042 is blocked: waiting on someone. Open (link to the step)" |
| Live: save two rules, read back from the server | Both saved with every field; the server made both keys (`r-` and a random id) |
| Live: reload, remove the first rule, save | **Gone on re-read; the kept rule kept its key** (replace, not merge). Events `comm.rule.saved` (new 2, removed 0, then removed 1) and `comm.rule.removed` read back from `event_log` |
| Live, straight to the endpoint (HTTP) with the signed-in session: 6 bad saves | Each returned **HTTP 400 with the right code and plain words**: `#channel` E-COMM-014, no action E-COMM-001, forged key E-COMM-005, 11 rules E-COMM-006, not a list E-COMM-013, unknown trigger E-COMM-002. Each logged `comm.rule.rejected` with its code. The cell was **unchanged** afterwards |
| Live: AI tool `fill_cells` on a Communication cell | Skipped, reason `communication_row_use_rules_editor`, nothing written |
| Story 01 open item read back | `comm.row.added` and `comm.row.removed` events exist in `event_log` |
| **Not run yet** | (a) `update_actor_cell_fields` refusal live (that tool is not exposed to this session's client; it is the same guard shape as `update_stage_contract`, which was proven); (b) `workflow_tests/1–12` (cannot be run from a session); (c) existing Playwright specs; (d) the endpoint's HTTP path for a locked cell and for another owner's map; (e) a map with rules going through Publish version: that is story 03 |

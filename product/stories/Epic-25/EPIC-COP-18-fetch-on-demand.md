# EPIC-COP-18 — Fetch on demand: a short index in context, the full text only when needed

**Status:** 📋 Not started
**Model:** **Opus 5.5** (it changes how the copilot finds the owner's rules; a miss means a rule is not followed). Sonnet 5.5 for the screen and tests. Opus review pass at the end.
**Depends on:** COP-15 (measure). **Do after COP-17 is measured**: relevance may remove the need.
**Risk:** medium. Adds a tool call to some turns, and the copilot has already ignored skills once.

---

## 1. Goal

**Pain:**
- Even filtered by kind, every skill's **full text** is in every call. Most calls use one skill, or none.

**Fix:**
- Put a **short index** in context: number, kind, title, one line "when to use it". The copilot
  calls `get_how_i_work` for the full text of the one or two it needs.
- `get_how_i_work` already exists (read-only, COP-12) and already goes through the tool gate. It
  needs a "which items" input.

**Win:** the skills part of each call shrinks to an index, while every skill is still one tool call away.

### The trade-off, plainly

- Smaller context, **but** an extra round trip (slower, one more model step billed), and the
  copilot must **choose** to fetch. If it skips the fetch it works without the rule. COP-9 showed
  skills can be ignored (real chat 7/8 before the prompt was fixed). This epic is kept only if the
  real scenarios do not get worse.

---

## 2. Stories

### US-COP-18-01 — A short index instead of the full text

**As an** owner **I want** the call to carry only an index **so that** it stays small as the library grows.

```gherkin
Scenario: the index
  Given the library holds more than N items (a setting, default 15) or more than max_load_words
  Then the context holds one line per item: "#3 skill, planning: How I prepare a weekly plan - use when preparing next week's plan"
  And locked and trial markers are kept on the line

Scenario: small libraries unchanged
  Given the library is under the threshold
  Then everything loads in full, exactly as today
  # no cost for the small case

Scenario: the one-line "when to use it"
  Then each item has a short use-when line (up to 120 characters), written by the owner or the copilot when it saves the item, never invented at load time
```

### US-COP-18-02 — Fetch the full text of chosen items

**As the** copilot **I want** to read the items I need **so that** I can follow them in full.

```gherkin
Scenario: fetch by number
  When the copilot calls get_how_i_work with item numbers
  Then it returns the full text of those items and their exceptions, through the tool gate, read-only

Scenario: nothing to follow
  Then the copilot says "No skill for this yet", as today

Scenario: failure
  When the fetch fails
  Then it returns ok false (E-COP-099 logged) and the copilot carries on with its general instructions and tells the owner a skill could not be read

Scenario: the prompt requires it
  Then the copilot's instructions say: before a task, scan the index; if a line fits, fetch it and follow it; record_skill_used as today
```

### US-COP-18-03 — Prove it did not get worse

**As a** founder **I want** a check that skills are still followed **so that** smaller does not mean ignored.

```gherkin
Scenario: the same scenarios
  Then the COP-9 (8), COP-10 (5), COP-11 (2), COP-12 (3) real-AI scenarios pass with the index on

Scenario: a miss is visible
  Then Health counts runs that finished with no record_skill_used while an index line matched ("skipped a matching skill")

Scenario: kept only if it earns its place
  Then it stays on only if COP-15 shows a real saving and the scenarios do not get worse; otherwise the flag goes back to off
```

---

## 3. Governance

- **Tables:** the one-line use-when text needs a field on `copilot_skill`, which has text validators, so by the house rule it goes in the side table (`copilot_skill_meta`, COP-11) as a new column or a new 1:1 table. **Existing table change: ask before any push.**
- **Changed live items:** `ai/tool/get_how_i_work` (item numbers input), `copilot/skill_library` (index mode), the copilot's prompt (one paragraph), endpoint 643 / `run_for_business` (pass the mode). Fetch live, diff, push one at a time, smoke test.
- **Error codes:** E-COP-099 — the skills could not be fetched; the copilot carried on without them.
- **Events:** `copilot.skills.fetched` (success), `copilot.skills.skipped_match` (info), failure as E-COP-099.
- **Security:** unchanged. Fetching is read-only, passes the gate, and returns only this account's items. A skill still cannot grant a permission.

## 4. Counter-measures

| Risk | Counter-measure |
|---|---|
| The copilot skips the fetch and ignores a rule | Prompt makes the scan mandatory; "skipped a matching skill" is counted on Health; real-AI scenarios gate the switch |
| Extra tool call makes chats slower and dearer | Index mode only above the threshold; COP-15 shows net tokens and time |
| A bad one-liner hides a useful skill | The owner can edit it; locked items keep theirs; the index still names the title |
| Fetch fails | ok false, E-COP-099, the copilot says so and carries on |
| Library small, change adds nothing | Threshold: small libraries load in full |

## 5. Test plan

| ID | Type | Checks |
|---|---|---|
| FT-COP-18-01 | Function | Under the threshold: full text as today; over it: one index line per item, markers kept |
| FT-COP-18-02 | Function | `get_how_i_work` with numbers returns only those items and their exceptions; another account's item refused |
| FT-COP-18-03 | Function | A forced failure returns ok false and logs E-COP-099 |
| AI-COP-18-01 | Real AI chat | COP-9/10/11/12 scenarios pass in index mode; a matching skill is fetched and followed |
| AI-COP-18-02 | Real AI chat | A task with no matching line says "No skill for this yet" and does not fetch |
| UT-COP-18-* | Unit | Index line format; threshold rule; error code in catalog |
| UI-COP-18-* | Playwright | Health shows fetches and skipped matches |

## 6. Test results

Not run.

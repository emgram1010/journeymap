# EPIC-COP-17 — Load by relevance: a planning chat loads only planning skills

**Status:** 📋 Not started
**Model:** **Sonnet 5.5**. Opus 5.5 review of story 02 only if a real scenario gets worse.
**Depends on:** COP-11 (kinds switch, live). COP-15 (to show the saving). Best after COP-16, since COP-16 wants the fixed part to stay the same.
**Risk:** low to medium. A skill left out is a skill the copilot does not follow.

---

## 1. Goal

**Pain:**
- Every call loads **every** active skill, whatever the task. A chat about planning also carries the
  map-building and research skills.

**Fix:**
- COP-11 gave `copilot/skill_library` a list-of-kinds input and tagged items with a kind of work
  (map_building, planning, doing_work, research, general). **No caller passes it yet.**
- Decide the kind(s) of each call and pass them, so the call loads those plus `general`.

**Win:** fewer skill tokens per call, with no skill missing when it is needed.

### The trade-off, plainly

- Loading less saves tokens. But if the wrong kind is guessed, the copilot works **without** a skill
  that applied, and the owner sees it ignore their own rule. So the guess must be safe: when unsure, load more, not less.

---

## 2. Stories

### US-COP-17-01 — Decide the kind of work for each call

**As an** owner **I want** each call to load the skills for its job **so that** it doesn't carry the rest.

```gherkin
Scenario: scheduled runs
  Given a scheduled run has a known purpose (plan, research, doing its own tasks)
  Then it loads that kind plus general

Scenario: chat from a screen
  Given the owner is on a map screen, a plan screen, or the research screen
  Then the screen decides the kind(s): map screen -> map_building; plan screen -> planning, doing_work

Scenario: chat with no clear screen
  Then it loads ALL kinds, exactly as today
  # when unsure, load more, never less

Scenario: the owner can see what loaded
  Then the chat shows "Skills loaded: planning, general (3 of 9 items)" so a missing skill is explainable

Scenario: switchable
  Then a flag per account turns it off and everything loads again
```

### US-COP-17-02 — A skill the call needed is never silently missing

**As an** owner **I want** a safety net **so that** a left-out skill can still be reached.

```gherkin
Scenario: the index line
  When some skills were left out for relevance
  Then the context says how many and of which kinds ("4 other skills (map building, research) were not loaded; call get_how_i_work with that kind to read them")

Scenario: counted
  Then each time the copilot asks for a left-out kind, the event copilot.library.kind_miss is logged
  And Health shows how often it happens, so a bad screen-to-kind rule is visible
```

### US-COP-17-03 — Tag the existing items

**As an** owner **I want** my older items to have a kind **so that** relevance works for them.

```gherkin
Scenario: untagged items
  Given items saved before COP-11 have no kind
  Then they count as general and always load (today's behaviour)

Scenario: a suggested tagging
  When the copilot proposes kinds for untagged items
  Then each is a normal save under its approval level, locked items excluded, and the owner can undo it
  # no one-off script that edits many items silently
```

---

## 3. Governance

- **Tables:** none. Uses `copilot_skill_meta` and the loader's `work_kinds` input (COP-11). Flag via `account_feature_flag`. **Ask before any push.**
- **Changed live items:** endpoint 643 and `copilot/run_for_business` (they pass the kinds); `copilot/skill_library` only if the index line is added there.
- **Error codes:** none new. Locks and limits are unchanged and stay on the server.
- **Events:** `copilot.library.kind_miss` (info). `copilot.library.load_trimmed` already exists.

## 4. Counter-measures

| Risk | Counter-measure |
|---|---|
| The wrong kind is picked and a skill is skipped | Unknown screen loads everything; the index line and `get_how_i_work` reach the rest; misses are counted on Health |
| General items are not enough to follow the owner's core rules | Core rules are tagged general and always load |
| The copilot ignores the index line | Same real-AI scenarios as COP-9; a miss is measurable |
| Saves less than hoped | COP-15 shows the share skills take; if small, stop here |

## 5. Test plan

| ID | Type | Checks |
|---|---|---|
| FT-COP-17-01 | Function | Planning call loads planning + general only; no kinds loads all (unchanged) |
| FT-COP-17-02 | Function | The "N other skills not loaded" line names the right kinds and counts |
| AI-COP-17-01 | Real AI chat | The COP-9 scenarios (8) pass with relevance on; a planning chat follows the planning skill |
| AI-COP-17-02 | Real AI chat | Asked about a map-building rule from a planning chat, it calls `get_how_i_work` and follows it |
| UT-COP-17-* | Unit | Screen-to-kinds table; the "skills loaded" label |
| UI-COP-17-* | Playwright | The "Skills loaded" line appears in the chat |

## 6. Test results

Not run.

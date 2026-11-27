# EPIC-COP-19 — The Prompt Optimizer: one screen to see and manage how the AI calls are built

**Status:** 📋 Not started
**Model:** **Sonnet 5.5** for the screen and tests. **Opus 5.5** for story 02 (the settings are guards: they decide what the AI is sent and what it may spend) and a review pass at the end.
**Depends on:** COP-15 (the numbers). Each switch appears as its epic is built: COP-16 caching, COP-17 relevance, COP-18 on-demand index, COP-13 part B (model step-up). **The screen can ship with only the measurements and grow.**
**Risk:** medium. It is the control panel for things that change cost and behaviour, so every setting must be bounded, undoable and admin-only.

---

## 1. Goal

**Pain (from the founder, 2026-11-18):**
- The optimisations in COP-15 to 18 (and COP-13 part B) are only useful if the owner can **see** what is
  happening and **turn each one on, off or up** without asking an engineer or a Xano push.

**Fix:** one screen, called **Prompt Optimizer**, in the same place as Health and the copilot settings.
For each lever it shows: what it does in one plain line, whether it is on, what it has saved so far
(measured, not promised), and the controls. Changes are versioned and one click undoes them.

**Win:** the owner can tune cost against quality by looking at real numbers, and always get back to "exactly as before".

### What the screen shows (top to bottom)

| Section | Shows | Controls | From |
|---|---|---|---|
| **Where the tokens go** | Average call size by part (instructions, tools, skills, memory, history); the biggest part in words | none (read-only) | COP-15 |
| **Prompt caching** | On/off per agent; cached vs fresh tokens; est. saving | switch per agent; "fall back if refused" status | COP-16 |
| **Skills loaded per call** | Load by relevance on/off; the screen-to-kind table; "left out" and "missed" counts | switch; which kinds each screen loads; the word limit (COP-11 setting) | COP-17, COP-11 |
| **Index mode** | On/off; the size threshold; "skipped a matching skill" count | switch; threshold | COP-18 |
| **Models** | Model per agent; step-ups asked, approved, declined, capped | model from an allow-list; daily step-up limit | COP-13 |
| **Presets** | Off / Balanced / Lean | pick one, then adjust | all |

A lever whose epic is not built yet is shown greyed with "Not available yet", never hidden and never faked.

---

## 2. Stories

### US-COP-19-01 — See the numbers

**As an** owner **I want** the screen to open on what is actually sent **so that** I decide from facts.

```gherkin
Scenario: the overview
  Then the top of the screen shows the last 7 days: calls, average and largest call, and the share each part takes
  And one sentence names the biggest part ("Skills are 38% of each call")
  And it says plainly that sizes are estimates (characters / 4) until checked against the Anthropic console (COP-15-03)

Scenario: empty
  Given no calls measured yet
  Then it says "No calls measured yet" and shows controls only as "Not available yet"
```

### US-COP-19-02 — Turn each optimisation on or off, per agent, safely

**As an** owner **I want** a switch per lever **so that** I can try one and go back.

```gherkin
Scenario: switches
  Then each lever has an on/off switch, per agent where it applies (the main copilot first)
  And a switch only appears once the server says that lever exists

Scenario: only an admin, only a person
  Then an account admin can change a setting; a team member sees it read-only
  And an AI identity can never change one (E-COP-100, the same person-only check as locks and limits)

Scenario: bounded
  Then every number has server bounds shown next to it (relevance word limit 1,000-20,000 as in COP-11; index threshold 5-100 items; step-up limit 0-50)
  And an out-of-range value is refused with a plain message and the typed value is kept

Scenario: undo
  Then every change is a version (who, when, from, to) and "Undo" puts the previous settings back in one click
  And nothing is ever lost from the history

Scenario: the server decides
  Then the screen only shows and saves; each epic's server code reads the settings and refuses anything outside them
  # the UI helps, the server always validates again
```

### US-COP-19-03 — Presets

**As an** owner **I want** three ready-made settings **so that** I don't need to understand every switch.

```gherkin
Scenario: the presets
  Then Off = everything as today; Balanced = caching on, relevance on, index mode off; Lean = all on
  And choosing one shows exactly what it will change before it is saved ("Turns on: caching, relevance")

Scenario: custom
  When I change a switch after picking a preset
  Then the screen says "Custom" and keeps my choices

Scenario: the safe default
  Given a new account
  Then it starts on Off, and nothing changes until the owner chooses
```

### US-COP-19-04 — Preview what the AI would be sent

**As an** owner **I want** to see the shape of a call **so that** I can see what a setting does before I trust it.

```gherkin
Scenario: the preview
  When I press "Preview a call" for an agent and business
  Then the screen shows the parts in order with their sizes and which are cached, and the skills listed by number and title (loaded in full, as index lines, or left out and why)
  And it uses the same builder the real call uses, so the preview cannot disagree with the real thing

Scenario: no private text
  Then the preview shows titles, numbers and sizes only; the owner's goals, notes and skill bodies are not displayed or logged
  # the owner can open a skill from the list in How I work as usual

Scenario: no model call
  Then a preview never calls the model and costs nothing
```

### US-COP-19-05 — Proof it is working, per change

**As an** owner **I want** to see what each change did **so that** I keep what helps and drop what doesn't.

```gherkin
Scenario: before and after
  When a setting has been on for at least a day
  Then its section shows the average call size and estimated cost before and after, with the number of calls each side
  And says "Not enough calls yet" instead of a trend when there are fewer than 20

Scenario: a quality guard
  Then the screen shows the "skipped a matching skill" and "skill missed" counts (COP-17, COP-18) next to the saving
  And a plain warning appears if misses went up after a change ("Turned on 3 days ago; the AI skipped a matching skill 6 times")
```

---

## 3. Governance

- **Tables:** settings live in **one small new table** `prompt_optimizer_setting` (one row per account; per-agent switches as columns or a json column) plus its version rows, **or** the existing `account_feature_flag` pattern for the on/off switches and a settings row for the numbers. **Decide in the build; ask before any push.** The COP-11 `copilot_library_setting` row is reused for the word limit, not duplicated.
- **Delete behaviour:** settings and versions are never deleted; Undo writes a new version.
- **Validation (server, friendly messages):** admin-only, person-only; every number inside the bounds above; model ids only from the COP-13 allow-list; one place for the bounds (a server function, mirrored by a unit test).
- **Endpoints (planned):** `GET copilot/optimizer` (settings, availability of each lever, numbers), `POST copilot/optimizer_settings` (admin, bounded), `POST copilot/optimizer_undo`, `GET copilot/optimizer_preview`.
- **Error codes:**
  - E-COP-100: a setting change refused (not an admin, or an AI identity)
  - E-COP-101: a value outside its bounds
- **Events:** `copilot.optimizer.changed` (who, setting, from, to), `copilot.optimizer.undone`, `copilot.optimizer.previewed`, each with success and failure.
- **History:** every change is a version; the screen shows the last ten with Undo.

## 4. Counter-measures

| Risk | Counter-measure |
|---|---|
| A setting quietly makes the AI ignore the owner's rules | Quality guard on the screen (story 05); real-AI scenarios gate each lever's epic; Off preset restores today |
| The AI changes its own settings | Person-only, admin-only (E-COP-100); no AI tool reads or writes these settings |
| The preview leaks private text | Titles, numbers and sizes only; a unit test fails if the preview payload carries a body, note or goal |
| The preview disagrees with the real call | Both call the same builder function |
| A lever is shown that does not exist yet | A lever appears only when the server reports it; otherwise "Not available yet" |
| Settings sprawl | Presets for the common cases; one screen; every lever has a one-line plain description |
| Estimates mistaken for the bill | Always labelled estimates; COP-15-03 compares with the console |

## 5. Test plan

| ID | Type | Checks |
|---|---|---|
| FT-COP-19-01 | Function | Admin saves a setting; a member and the copilot user are refused (E-COP-100); each change is a version |
| FT-COP-19-02 | Function | Out-of-bounds values refused (E-COP-101) with nothing changed; Undo restores the previous version |
| FT-COP-19-03 | Function | A preview calls no model and returns no body, note or goal text |
| FT-COP-19-04 | Function | Preview and a real call build identical parts and sizes for the same input |
| UT-COP-19-* | Unit | Preset to switches mapping; bounds table equals the server's; "biggest part" sentence; before/after and "not enough calls" helpers; error codes in catalog |
| UI-COP-19-* | Playwright | Overview and empty state; a switch saves and Undo reverts; a member sees read-only; "Not available yet" levers; preview shows parts and sizes only |
| AI-COP-19-01 | Real AI chat | With a lever turned on from the screen, the same scenarios still pass |

## 6. Test results

Not run.

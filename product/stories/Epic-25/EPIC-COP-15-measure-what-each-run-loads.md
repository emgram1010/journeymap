# EPIC-COP-15 — Measure what each run loads, and show it on Health

**Status:** 📋 Not started
**Model:** **Sonnet 5.5** (logging and a Health panel over existing patterns).
**Depends on:** none. **Build before COP-16, 17, 18.**
**Risk:** low. It records numbers; it changes no behaviour.

---

## 1. Goal

**Pain:**
- We cannot say how many tokens a copilot chat or run sends, or what it costs. Xano does not return
  token usage, so every cost decision so far rests on list prices and a guess.
- The owner asked for "how much each run loads" on Health, so the real number is on screen when the
  next optimisation is chosen.

**Fix:**
1. At the moment each chat turn or scheduled run is sent to the model, record the **size of each part**
   of what is sent (characters, and an estimated token count).
2. Show it on Health: average and biggest per part, per agent, per day, plus items left out of the skills load.
3. Add a **cost view** from Anthropic's own usage numbers, entered or imported by the owner, so the
   estimate can be checked against the bill.

**Win:** one screen answers "is it worth optimising, and which part is the big one?"

### What is measured (the parts of one call)

| Part | Where it comes from |
|---|---|
| Agent instructions (system prompt) | the agent's `system_prompt` |
| Tool definitions | the agent's `tools` list (count, and the size of their descriptions) |
| Skills ("How I work") | `copilot/skill_library` (already returns `count`, `left_out`) |
| Business memory (goals, notes) | the context built in endpoint 643 / `run_for_business` |
| Screen and run context | the same |
| Conversation history | `$agent_msgs` |
| The new message | the owner's text |

Token estimate = characters ÷ 4 (a labelled estimate, never presented as exact).

---

## 2. Stories

### US-COP-15-01 — Record the size of every call

**As an** owner **I want** each chat and run to record how big it was **so that** I can see where the text goes.

```gherkin
Scenario: a chat turn
  When the copilot chat endpoint sends a message to the model
  Then one success event copilot.call.sized is written, with the characters and estimated tokens for each part above
  And the total, the agent name and the model
  And it never delays or fails the chat: a logging failure is caught and the chat carries on

Scenario: a scheduled run
  When run_for_business sends its message
  Then the same event is written, tagged as a scheduled run

Scenario: no private text
  Then the event holds only numbers and names, never the owner's words, notes, skills or goals
```

### US-COP-15-02 — Health shows where the tokens go

**As an** owner **I want** a panel on Health **so that** I can see the biggest part at a glance.

```gherkin
Scenario: the panel
  Then Health shows, for the last 7 days: calls, average and largest total, and the share each part takes
  And it flags the biggest part in plain words ("Skills are 38% of each call")
  And skills items left out by the word limit are counted (copilot.library.load_trimmed)

Scenario: empty
  Given no calls yet
  Then it says "No calls measured yet" and shows nothing made up
```

### US-COP-15-03 — Check the estimate against the real bill

**As an** owner **I want** to compare the estimate with Anthropic's usage **so that** I know how far to trust it.

```gherkin
Scenario: enter a day's usage
  When I type one day's input and output tokens from the Anthropic console
  Then Health shows the estimate next to it for the same day and the gap in percent
  # one small form, no API key stored; the owner copies the numbers across

Scenario: cost by model
  Given the calls are tagged with their model
  Then Health shows tokens and an estimated cost per model, using a price table in one place
  # price table = the one in COP-13 §1, kept in one file so it is changed once
```

---

## 3. Governance

- **Tables:** none. Events go in the existing `event_log` (extend, do not duplicate). The day-usage
  entries use the existing settings pattern; **ask before any push** if a table turns out to be needed.
- **Validation:** token numbers are whole numbers 0 to 1 billion; a bad value keeps what was typed and says why.
- **Error codes:** E-COP-097 — the call-size event could not be written (logged, the chat is unaffected).
- **Events:** `copilot.call.sized` (success, with numbers); failure only as E-COP-097.
- **Privacy:** numbers and names only (see story 01).

## 4. Counter-measures

| Risk | Counter-measure |
|---|---|
| Logging slows or breaks the chat | try/catch around it; a failure is logged and ignored; no extra model call |
| The estimate is mistaken for the bill | Always labelled "estimate"; story 03 shows the gap |
| Event volume grows | One event per call; the existing 7-day Health window; no per-part rows |
| Private text leaks into logs | Numbers only; a unit test fails if the event metadata holds any text field |

## 5. Test plan

| ID | Type | Checks |
|---|---|---|
| FT-COP-15-01 | Function | A chat turn writes one `copilot.call.sized` with all parts and a total that adds up |
| FT-COP-15-02 | Function | A forced logging failure does not fail the chat (E-COP-097 recorded) |
| FT-COP-15-03 | Function | The event holds numbers only (no text from skills, notes or the message) |
| UT-COP-15-* | Unit | Part sizes add to the total; the chars-to-tokens helper; share-of-call and the "biggest part" sentence; error code in catalog |
| UI-COP-15-* | Playwright | Health panel with data, and the empty state |

## 6. Test results

Not run.

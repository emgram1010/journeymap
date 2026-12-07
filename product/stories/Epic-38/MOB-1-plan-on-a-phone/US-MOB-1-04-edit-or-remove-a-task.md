# US-MOB-1-04 — Edit or remove a task on a phone

**Epic:** MOB-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 02. **Read with:** `components/EditModal.tsx`.

## Description

Tapping a task opens the existing edit dialog. On a phone it becomes a full-screen sheet: one column, 44px
fields, Save and Cancel in a sticky footer, Remove at the bottom. Same fields, same rules, same handler.

## User story

**As** someone on a phone, **I want** to open a task and change it comfortably, **so that** I can fix a name, time or person without a computer.

## Acceptance criteria

```gherkin
Scenario: open and edit
  When the person taps a task
  Then a full-screen sheet opens with every field the desktop dialog has, in one column
  And Save and Cancel are always visible at the bottom

Scenario: save
  When they change the minutes and tap Save
  Then the task shows the new minutes and the sheet closes

Scenario: remove
  When they tap Remove
  Then the same confirm as the desktop shows, and the task is removed after confirming

Scenario: a refused save keeps the typing
  Then the sheet stays open, every change kept, the server's message by the field

Scenario: unsaved changes
  When they tap Cancel with changes
  Then "Discard your changes?" asks first

Scenario: desktop unchanged
  Then at 1280 pixels the edit dialog looks and works as before (including Ctrl+Enter)
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Re-laying out `EditModal` changes the desktop | Only `md:`-guarded classes change; desktop screenshot compared in story 10 |
| Two-column rows squeeze on a phone | `grid-cols-1 md:grid-cols-2` |
| Keyboard hides the field being typed | Focused field scrolled into view; checked at 375x667 |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** existing edit / remove events gain `surface`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-04-1 | Playwright 375x812: edit minutes and save; remove with confirm |
| T-MOB-04-2 | Playwright: refused save keeps changes |
| T-MOB-04-3 | Playwright 1280x800: existing edit specs green |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.

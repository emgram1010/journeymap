# US-LINK-1-05 — The app shows every link on the cell

**Epic:** LINK-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** stories 01–03. **Read with:** `epic.md` §2 (the three app rows).

## Description

The app already has a small icon on a linked cell, a "called from" strip on a child map, and a list of links in
the cell panel. All three are thin: one link per cell, no label, only the newest parent, and no way to rename or
remove a link where you see it. This story upgrades them. It does not add a new screen.

## User story

**As** the owner looking at a map, **I want** a marker on any cell that has links, **so that** I can see the branches without opening another screen.

## Acceptance criteria

```gherkin
Scenario: a badge per link
  Given a cell with one link of type "exception" and the label "Customer ghosted"
  Then the cell shows a badge with the exception icon and the label
  And a link with no label shows the target map's title instead

Scenario: more than two links
  Given a cell with three links
  Then two badges show and "+1 more"
  And opening "+1 more" lists all three

Scenario: open the target
  When a badge is clicked
  Then the target map opens
  And clicking the badge does not start editing the cell

Scenario: a long label
  Then the badge cuts it with "…" and the full label is in the tooltip

Scenario: where a child is called from
  Given two maps link to this map
  Then the strip at the top shows the first parent and stage and "+1 more", each clickable

Scenario: change a link at the cell
  When the owner opens a link in the cell panel
  Then they can rename it, change its type, or remove it
  And remove asks for a confirm that names both maps and says neither map is deleted

Scenario: a rejected save keeps the typing
  When the server refuses a rename
  Then the typed label stays in the box with the server's message next to it

Scenario: a link an Items cell owns
  Then its badge shows, and in the panel it is read-only with "set by a method in the Items cell"

Scenario: a target that is archived or missing
  Then the badge is greyed with "archived" or "broken link" in its tooltip, and nothing errors
  And a broken link can still be removed

Scenario: a map with a published version
  When a link is changed
  Then the map shows unpublished changes exactly as it does for a cell edit (label-only renames follow decision L-2)

Scenario: read-only viewers
  Then a person who cannot edit the map sees the badges and no rename or remove
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The cell lookup is keyed by cell and keeps only one link | The lookup becomes cell → list of links. A unit test with three links on one cell |
| Badges crowd the cell text | Two at most, one line, fixed height; the rest behind "+N more". Checked at the narrowest column width |
| A label carries HTML into the cell | The cell is built as an HTML string: every label and title goes through `escapeHtml`. A test with `<img onerror>` as the label |
| A click on a badge opens the cell editor | The click is stopped on the badge; a Playwright check clicks a badge and expects navigation, no editor |
| The app reads links one way and the AI another | The app's list comes from the same `journey/map_links` function (a small GET endpoint over it) |
| A new endpoint lands in the wrong API group or behind a `/{id}` route that swallows it | Confirm the group with `listAPIGroups`; no static path next to a dynamic one (CLAUDE.md routing rule) |
| Remove by mistake | Confirm dialog naming both maps; the event keeps the old values |
| The strip loads each parent's whole map to get one stage label | It reads `linked_from` (story 02), one call |
| The frontend change never reaches users | The app is on Xano static hosting: rebuild and upload the zip, **ask first** |

## Governance

- **Tables:** none. **Endpoint (new, read):** a GET over `journey/map_links` for the app. **Reused:** endpoints 73 / 74 (story 03).
- **Errors:** the codes from story 03, shown with their friendly text. **Events:** client-side `link.badge_error` only if a badge fails to render.
- **Delete behaviour:** as story 03.

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-05-1 | Unit: badges for 0, 1, 2, 3 links; "+N more"; label fallback to title |
| T-LINK-05-2 | Unit: escaping of label and title |
| T-LINK-05-3 | Unit: called-from strip with 0, 1, 3 parents |
| T-LINK-05-4 | Unit: managed link is read-only; archived and missing are greyed |
| T-LINK-05-5 | UI (Playwright): click a badge opens the target; rename; remove with confirm |
| T-LINK-05-6 | UI: a refused rename keeps the typing |
| T-LINK-05-7 | Whole `npm test` and existing Playwright specs green |

## Test Results

*(empty until built)*

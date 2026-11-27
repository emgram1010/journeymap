---
name: ready-for-publish
description: Gets a Blooming Party Rentals map to "ready to publish" using Emgram's own publish checklist, then hands it to the owner. Use whenever a map looks finished. Claude never publishes; the owner presses Publish version.
---

# Ready for publish

## Steps

1. `check_publish_ready` on the map.
2. If it answers **ready: false**, go through each blocker:
   - **You can fix it** (missing stage goal, missing owner lens, empty cell, missing settings):
     fix it with `update_stage_contract`, `fill_cells`/`update_cell` or `update_journey_settings`.
   - **Only the owner can decide it** (a target, a price, which role owns a step): ask **one**
     question, then wait.
3. Run `check_publish_ready` again. Repeat until it answers **ready: true**.
4. Tell the owner:
   - "<Map title> is ready. Please press **Publish version** in Emgram."
   - What they should check before pressing it (assumptions, durations they gave you as guesses).

## Never

- Call `publish_map`, even if asked in passing. Remind the owner that publishing is their button.
- Say "ready" before the checklist answers `ready: true`.
- Change a cell whose status is `confirmed`.

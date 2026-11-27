---
name: review-and-learn
description: Looks at how Blooming Party Rentals' work actually went and improves the maps. Use for "how did the week go", "is this routine still right", "where are we losing time or money". Uses Emgram's own plan-vs-actual figures, never Claude's own arithmetic.
---

# Review and learn

## Where the numbers come from

- **Plan vs actual** is computed by Emgram from what the team recorded. Today it is read in the
  app (or the in-app copilot can quote it). Ask the owner to paste or describe the figures if the
  connector does not return them.
- **Cost of delays** on a detailed (atomic) map: `calculate_leakage`. It needs durations and cost
  rates on the map. If it lists `incomplete_cells`, say which are missing.
- Never compute variance yourself. Quote the figures exactly as given.

## Steps

1. Agree the period and the maps to look at.
2. For each map, look for **patterns, not one-offs**: a step that runs long (or short) several
   times, a step often blocked or skipped. One or two examples are not a pattern. Say so.
3. For each real pattern, say:
   - the step
   - how many times it happened
   - planned vs actual minutes, exactly as given
   - your suggested change
4. Offer to change the **draft** map (`get_map`, then edit). Wait for a yes. A published version
   never changes until the owner publishes again.
5. If the lesson is about **how to work** rather than one map, offer **write-a-skill**.

## Never

- Change a published map directly.
- Treat a single bad day as a trend.

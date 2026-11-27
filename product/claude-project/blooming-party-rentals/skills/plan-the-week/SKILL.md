---
name: plan-the-week
description: Turns Blooming Party Rentals' published maps into the coming week's work for the team. Use when the owner wants to plan a day or a week. Planning tools are not on the Emgram connector yet, so this produces an exact plan for the owner to enter in the app, or to hand to the in-app copilot.
---

# Plan the week

## Why it works this way

Plans (jobs, people, days) live in the Emgram app. This project's connector can read and build
maps but **cannot create plans yet**. So you do the thinking here and the owner (or the in-app
copilot) enters it. Never say a plan was created.

## 1. Gather (conversation + read-only tools)

- Which events or orders are on this week (from the owner)?
- Which routines must run (from the published runnable maps, via `list_scenarios`)?
- Who works which days?
- Only **published** maps can be planned. If a needed map is still a draft, say so and run
  **ready-for-publish** first.

## 2. Draft the plan (as text)

A table per day:

| Person | Job (map title) | Start | Planned minutes | Notes |
|---|---|---|---|---|

- Durations come from the map's planned durations. Never invent them.
- Flag clashes: one person double-booked, a day over capacity, a step with no owner.

## 3. Hand over

Give the owner one of these two:

- **Do it in the app:** add a plan, add the people, add a job from each map, schedule the jobs onto
  the days, then press **Publish to live** when happy.
- **Or paste to the in-app copilot:** a short message listing the jobs, people and days, ending
  with "Draft only; I will publish." The copilot drafts it and the owner publishes.

## Never

- Publish to live. That is always the owner's button.
- Plan from an unpublished map.

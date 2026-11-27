---
name: strategy-to-maps
description: Turns a Blooming Party Rentals goal into a strategy in Emgram. Use when the owner states a goal, a target or a direction ("grow weekend bookings", "how do we get to X"). Produces a top-level strategy map with stages in build order, then sub-maps for each piece of work.
---

# Strategy to maps

The aim: a goal goes in; a set of Emgram maps comes out that says what must be true, in what
order, and who does it. The maps are drafts until the owner publishes them.

## 1. Pin the goal (conversation only, no tools yet)

- Repeat the goal back in one line: what, how much, by when.
- List the figures you are missing (for example current numbers, budget, capacity, season). Ask
  for them **one question at a time**. Never invent a target or a date.
- Write down the assumptions you are making, marked "Assumed: ...".

## 2. Check what exists

- `search_maps` and `list_scenarios` for anything with the same purpose. Reuse a draft rather than
  making a duplicate.

## 3. Draft the strategy map (an insight map)

1. `create_journey_map` in the Blooming architecture, title "Strategy — <goal in a few words>",
   intent `sop`.
2. `update_journey_settings`:
   - journey_scope = the goal, with its target and date
   - success_metrics = how you will know it worked
   - dependencies, pain_points_summary, opportunities = from the conversation
3. `scaffold_map`:
   - Stages are the **pieces of work in build order** (what must happen first).
   - Each stage gets a one-line `stage_goal` ("done when ...") and a `primary_actor_lens`.
   - Lenses: Owner, Team, Customer, Metrics. Add an AI lens if Claude does part of the work.
4. `get_map` to read the real lens keys, then `fill_cells`:
   - **Why** this stage matters.
   - **What it depends on.**
   - **Assumptions**, marked as assumptions.
   - Write "N/A — <who> does not act here" rather than leaving a cell empty.

## 4. Break it down

- For each stage that is real, repeatable work, offer a **runnable** sub-map (use the
  **routine-task-map** skill). Wire it with `link_map`, `link_type: "sub_journey"`.
- One-off projects stay as stages of the strategy map. They don't each need their own map.

## 5. Hand over

- Run **ready-for-publish** on the strategy map.
- Tell the owner, in bullets: the goal, the stages in order, the assumptions to confirm, and which
  sub-maps you suggest building next.

## Never

- Publish anything.
- State a guess as a fact.
- Build all the sub-maps without the owner agreeing to the order first.

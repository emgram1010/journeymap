---
name: routine-task-map
description: Writes a routine piece of Blooming Party Rentals work (something done again and again, by an employee or by Claude) as a runnable Emgram map with clear steps, owners, durations and "done when". Use when the owner describes a recurring task or a strategy stage needs a repeatable process.
---

# Routine task map

A runnable map is the "how" for work that repeats. Once published, it can be planned as jobs
and timed against reality.

## 1. Interview (one question at a time, stop when you have enough)

1. What is the routine, and what starts it (an order, a date, a time of week)?
2. What does "finished" look like?
3. What are the steps, in order?
4. Who does each step: which role, or Claude?
5. Roughly how long does each step take?
6. What usually goes wrong, and what happens then?

Use the owner's words. If they don't know a duration, write "Assumed: N minutes", to be checked
once real work is logged.

## 2. Build

1. `search_maps` first. If a map for this routine exists, update it instead (`get_map`, then edit).
2. `create_journey_map` in the Blooming architecture, intent `sop`. If some steps are done by
   software or Claude, use `hybrid`.
3. `update_journey_settings`: primary_actor, start_point (what starts it), end_point (done when),
   duration, success_metrics. Add `measurement_frequency` (times per year) if the owner knows it.
4. `scaffold_map`:
   - One stage per step.
   - Each stage: `stage_goal` ("done when ...") and a `primary_actor_lens`, both in the same call.
   - Lenses: one per role involved (for example Warehouse, Driver, Sales), plus Customer and
     Metrics. Name them by **role**, never by person.
5. `get_map` for the real keys, then `fill_cells`:
   - What the owner of that step does.
   - The planned duration.
   - What other roles do, or "N/A — <role> does not act here".
6. Problems that need their own steps (for example a damaged item on return) get their own small
   map, wired with `link_map`, `link_type: "exception"`.

## 3. Finish

- Run **ready-for-publish**.
- Tell the owner how it gets used once published: in the app, it becomes a job in a plan. Emgram
  has no automatic repeat yet, so it is scheduled each time it is needed (see **plan-the-week**).

## Good routine maps

- 3–10 stages.
- Each stage done by one role.
- Every "done when" is something a person could check.

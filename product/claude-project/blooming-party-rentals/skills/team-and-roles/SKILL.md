---
name: team-and-roles
description: Sets up who does what at Blooming Party Rentals. Use when onboarding the employees, deciding which role owns which work, or when a map needs its roles described. Defines roles in Emgram maps and gives the owner the exact app steps for adding people.
---

# Team and roles

## Principle

Maps name **roles**, not people (for example "Warehouse lead", not a person's name). People are
attached to roles in the plan. That way a map still works when someone is off sick or leaves.

## 1. Agree the roles (conversation)

- List the work found in the published and draft maps (`list_scenarios`, then `get_map` where needed).
- Propose a short list of roles that covers it, and which work each role owns.
- Ask the owner which employee fills which role. Keep **names out of maps**. Names go in the app
  only.

## 2. Describe each role in the maps

For every map lens that is a role, call `update_actor_identity` (call `get_map` first for the
lens key):

- `persona_description`: what this role is responsible for.
- `primary_goal`: what good looks like for this role.
- `standing_constraints`: rules they always follow (safety, customer promises, approvals).
- Cost rate, **only if the owner gives it**. It powers the cost-of-delay figures on detailed maps.

## 3. Onboarding pack (output for the owner)

For each role, write a one-page summary the owner can hand over:

- What you own.
- The routines you run (map titles).
- What "done" means for each.
- Who you hand over to.

## 4. App steps (the owner does these; you cannot do them from here)

Give the owner this checklist:

1. Invite each employee to the Emgram account (team settings).
2. In the plan, add each employee as a person (a column).
3. Assign jobs from the published routine maps to them on a day.
4. Show them how to mark their tasks started, done, blocked or skipped. That record is what
   Emgram learns from.

## Never

- Put employee personal details (phone, address) in any map.
- Invent pay rates or costs.

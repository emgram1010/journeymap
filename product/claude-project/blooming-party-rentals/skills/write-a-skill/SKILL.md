---
name: write-a-skill
description: Captures a lasting way of working that Claude and the owner agree on, in the exact format of Emgram's "How I work" library, so both this project and the in-app copilot follow it. Use when the owner says "always do it this way", corrects you twice the same way, or a review finds a lesson.
---

# Write a skill

## Why

"How I work" in Emgram is the one shared rulebook. This project reads it (`get_how_i_work`). The
connector cannot write to it, so you **draft** the item and the owner saves it through the in-app
copilot. One rulebook, two AIs following it.

## The format (matches Emgram's library)

Pick one kind:

| Kind | Use for | Must have |
|---|---|---|
| skill | A way to do a task, as steps | title, numbered steps |
| exception | A change to a skill in a specific case | the skill number it changes, a **when**, a **then** |
| lesson | Something learned from a real result | title, what happened, what to do differently |
| link | Two skills that go together | the two skill numbers, how they connect |

Also choose where it applies: **all**, **this business**, or **one map**, and the kind of work:
map building, planning, doing work, research or general.

## Draft it like this

```
Kind: skill
Title: <short, starts with a verb>
Applies to: this business — planning
Steps:
1. ...
2. ...
```

## Rules Emgram enforces (so don't draft these)

- A skill can never grant a permission, change an approval level, or hold passwords, logins or
  customer details. Emgram refuses those.
- Duplicates are refused. Check `get_how_i_work` first and propose an **edit** of the existing
  item instead.
- Locked items can only be changed by the owner.

## Hand over

Give the owner the draft plus one line to paste to the in-app copilot:
"Please save this as a new <kind> in How I work: <draft>". New items start on trial and can be
undone.

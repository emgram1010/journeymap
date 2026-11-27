# Blooming Party Rentals — Claude Project setup

Claude is the owner's right-hand person. Emgram is its execution arm and memory.

## What's here

| File | What to do with it |
|---|---|
| `project-instructions.md` | Paste into the project's **custom instructions** |
| `inventory-and-numbers.md` | Add as project knowledge (Booqable snapshot: products, prices, orders, gap to the goal) |
| `skills/*/SKILL.md` | 9 Blooming skills. Upload each as a skill, or add them all as project knowledge |
| `zips/*.zip` | The same skills, zipped one per skill, ready for skill upload |
| `../../../emgram-skills/skills/*.md` | The general map-building skills. Add as project knowledge |

## Setup, in order

1. Create a Claude Project called "Blooming Party Rentals".
2. Paste `project-instructions.md` (everything below its line) into custom instructions.
3. Connect the Emgram connector (the `journey_map` MCP server) with your own sign-in.
   *Not finished yet: this is COP-14. Until it's done, the project can think and draft but can't
   save anything to Emgram.*
4. Upload the 9 skills from `zips/`. If skill upload isn't available, add the `SKILL.md` files as
   project knowledge.
5. Add these from `emgram-skills/skills/` as project knowledge: `create_map.md`, `update_map.md`,
   `query_map.md`, `link_map.md`, `scenarios.md` and `atomic_runtime_template.md`.

## First things to type

1. "Orient yourself in Emgram and tell me where Blooming stands."
2. "Here's my goal: <goal>. Let's build the strategy."
3. "Write down our <routine> as a routine map."
4. "Help me set up roles for my five employees."

## Known limits (today)

- **Owner only:** Publish version, Publish to live, adding employees, plans and recording work.
  The skills hand these to you as checklists.
- **No repeating tasks:** a routine is scheduled as a job each time it's needed.
- **"How I work" is read-only here:** new skills are drafted here and saved through the in-app
  copilot.
- **Conflict with the general skills:** the older files in `emgram-skills/` say to call
  `publish_map` "with user confirmation". The project instructions override that: Claude never
  publishes. Those files weren't edited.

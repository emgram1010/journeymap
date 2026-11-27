# Epic-25 — START HERE. Cheaper, faster AI calls: measure first, then cache, load less, fetch on demand

> ## 📋 WRITTEN, NOT BUILT (2026-11-18). Nothing in Xano or the app was changed.
>
> Wait for the founder's go before building. **Ask before every Xano push** (CLAUDE.md).

| File | What it is |
|---|---|
| `README.md` | This file. The idea, the order, what already exists. |
| `EPIC-COP-15-measure-what-each-run-loads.md` | Log how much each chat and run sends to the model; show it on Health. **Build first.** |
| `EPIC-COP-16-prompt-caching.md` | Cache the fixed part of every call (instructions, tools, skills) so repeats cost about a tenth. Starts with "can Xano's agent runner do it?" |
| `EPIC-COP-17-load-by-relevance.md` | A planning chat loads only planning skills. Uses the kinds switch COP-11 built. |
| `EPIC-COP-18-fetch-on-demand.md` | Keep a short index in context; the AI fetches a skill's full text only when it needs it. |
| `EPIC-COP-19-prompt-optimizer-screen.md` | **Prompt Optimizer**: one screen to see the numbers and switch each optimisation on, off or up, with presets, a preview and Undo. |

**Match the model to the job** is already specified: `Epic-24/EPIC-COP-13-right-model-for-the-job.md`
part B (cheap copy, strong copy, ask before stepping up). It is **not repeated here**; COP-15 adds
the cost-by-model view that tells us whether to build it, and this README is where it is ranked.

---

## 1. Why (from the founder, 2026-11-18)

- Every chat and scheduled run sends **everything** to the model in one go: the agent's long
  instructions, ~40 tool definitions, the owner's skills, goals, notes, the screen, the history.
- That looks wasteful, and the owner is paying Anthropic per token on their own key.
- **We do not know the real number.** Xano's agent runner does not return token usage to us.
  Decisions without it are guesses.
- The founder's call: manage as it is for now; plan the optimisation for later, measured.

## 2. What exists today (verified in the repo, 2026-11-18)

| Fact | Where |
|---|---|
| Each agent has a fixed `system_prompt` (the main copilot's is ~140 lines) plus a `tools` list of ~40 | `ai/agent/emgram_copilot.xs` |
| The changing context (business, goals, notes, screen, skills, ticket) is built per turn and sent as a **`system` message in `messages`**, separate from the agent's own prompt | `apis/journey_map/643_copilot_chat_POST.xs`, `functions/copilot/run_for_business.xs` |
| Skills come from ONE loader, already capped by words (`max_load_words`, default 4000) | `functions/copilot/skill_library.xs` |
| That loader already accepts a **list of kinds**; no caller passes one | COP-11 |
| `get_how_i_work` (read-only fetch of the library) exists as a tool | `ai/tool/get_how_i_work.xs` |
| The agent's `llm` block exposes only: type, system_prompt, max_steps, messages, api_key, model, reasoning, baseURL, headers | every `ai/agent/*.xs` |
| Xano does not return token usage; the Anthropic console does | COP-13 Test results |

## 3. The order and why

| # | Epic | Saves | Risk | Model |
|---|---|---|---|---|
| 1 | **COP-15** Measure | Nothing by itself. Tells us which of the rest is worth doing | Low: logging only, no behaviour change | Sonnet 5.5 |
| 2 | **COP-16** Prompt caching | Biggest: repeat calls read the fixed part at ~10% of the price | Medium: depends on what Xano allows; may need a different call path | Opus 5.5 for the design check (story 01); Sonnet 5.5 after |
| 3 | **COP-17** Load by relevance | Medium: fewer skill tokens per call | Low-medium: a skill left out is a skill not followed | Sonnet 5.5 |
| 4 | **COP-18** Fetch on demand | Medium, but adds a tool call (slower, and the AI may skip it) | Medium: the copilot already ignored skills once (COP-9 real chat 7/8) | Opus 5.5 review after |
| 5 | **COP-19** Prompt Optimizer screen | Nothing itself; it is how you manage the rest | Medium: it controls cost and behaviour, so bounded, admin-only, undoable | Sonnet 5.5; Opus 5.5 for the settings guards |
| — | COP-13 part B | Usually the largest saving of all (cheap model for easy work) | Medium: an approval type and a spend cap | Opus 5.5 |

- **Do COP-15 first, for a day or two of real use, then decide.** If the average call is small,
  stop. COP-16 is the most likely winner; COP-17/18 matter only once the library is big.
- **COP-19 can start as soon as COP-15 is live** (it shows the numbers), and each switch is added as its epic ships. A lever not built yet shows "Not available yet".
- COP-16 and COP-17 are independent and can run in parallel after COP-15.
- COP-18 should wait until COP-17 is measured: relevance may remove the need.

## 4. Rules for this epic

- **No change to what the AI is allowed to do.** These epics change how much text is sent and how it
  is billed, never permissions, approval levels or the hard limits (they stay on the server).
- **Same answers, fewer tokens.** Every change is proven against the same real-AI scenarios as
  before (COP-9: 8, COP-10: 5, COP-12: 3, COP-11: 2) and kept only if none get worse.
- **Reuse, do not duplicate.** Extend `event_log` and the Health page; no second log. One loader
  (`copilot/skill_library`), one place per rule (Epic-24 README §2).
- **Easy rollback.** Each epic is switchable (a flag per account or per agent) and git HEAD holds the old file.
- House rules from CLAUDE.md apply as written (additive only, smoke test after every push, hoist
  filters out of `where` clauses, wrap ternaries inside object literals, and so on).

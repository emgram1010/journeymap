# EPIC-COP-16 — Prompt caching: pay a tenth for the part that never changes

**Status:** 📋 Not started
**Model:** **Opus 5.5** for story 01 (the design check decides the whole approach); **Sonnet 5.5** for 02–04. Opus review pass at the end.
**Depends on:** COP-15 (so the saving can be measured). Independent of COP-17 and COP-18.
**Risk:** medium. It depends on what Xano's agent runner lets us send. It must not change any answer.

---

## 1. Goal

**Pain:**
- Every call re-sends the same large fixed text: the agent's instructions, ~40 tool definitions and
  (most of the time) the owner's skills. It is billed in full each time.

**Fix:**
- Anthropic can **cache** the start of a request. A repeat call reads the cached part at roughly a
  tenth of the normal input price (a cache write costs a little more, and the cache lives for minutes,
  so it pays off in a conversation or a run with several steps, less so for a lone message).
- The cached part must be **identical text, at the start**. The changing text (business, goals,
  screen, history, the new message) must come **after** it.

**Win:** a large drop in input cost on every multi-step chat and run, with the same answers.

### What we do not know yet (this is why story 01 comes first)

- The agent's `llm` block exposes: type, system_prompt, max_steps, messages, api_key, model,
  reasoning, baseURL, headers. **No cache setting is visible.** Caching is normally switched on by
  marking content blocks in the request body, which headers alone cannot do.
- Today the per-turn context is sent as a **`system` message inside `messages`** (endpoint 643),
  after the agent's own `system_prompt`. The stable text is therefore already first, but the
  skills sit in the changing part.
- Whether Xano caches for us, passes cache marks through, or ignores them is **unverified**.

---

## 2. Stories

### US-COP-16-01 — Find out what Xano allows (design check)

**As a** founder **I want** a plain answer on whether caching is possible **so that** we only build what works.

```gherkin
Scenario: test the agent runner
  Given a scratch copy of one agent (never a live one)
  When we try each way of asking for caching that the agent block allows, and read the Anthropic console usage
  Then we record for each way: accepted or rejected, and whether cached tokens were billed at the lower rate
  # real calls cost money: get the founder's yes on the budget first, and keep it to a handful of calls

Scenario: test the direct route
  When the same request is sent straight to Anthropic's Messages API from a Xano function (external API request), with the fixed part marked for caching
  Then we record whether it works, and what it loses (Xano's agent loop, tool calling, logging)

Scenario: the verdict
  Then Test results states one of: A) Xano caches, nothing to build  B) Xano passes cache marks, build story 02
  C) only the direct route works, build story 03 for ONE agent first  D) not possible, stop
  # if D, tell the founder and close the epic; do not route around it
```

### US-COP-16-02 — Put the stable text first, the changing text last

**As an** owner **I want** the fixed part identical every time **so that** it can be cached.

```gherkin
Scenario: stable order
  Then every call is built in this order: agent instructions, tool definitions, skills, then business memory, screen, history, the new message
  And nothing that changes per call (time, ids, run numbers, the ticket) appears in the fixed part

Scenario: skills move into the fixed part
  When the skills text has not changed since the last call
  Then it is sent in the fixed part, byte for byte the same
  And when a skill changes, only the next call pays to write the cache again

Scenario: the ticket
  Then the run ticket stays in the changing part and is never cached or logged in the cached text
  # CLAUDE.md: never repeat a ticket

Scenario: nothing else changes
  Then the same real-AI scenarios give the same results as before
```

### US-COP-16-03 — Mark the cached part (only if story 01 says B or C)

**As an** owner **I want** the fixed part marked for caching **so that** repeats are cheap.

```gherkin
Scenario: the mark
  When a call is sent
  Then the fixed part is marked for caching, using the way story 01 proved works

Scenario: one agent first
  Then it is switched on for the copilot only, behind a flag, and measured for a few days before any other agent

Scenario: rollback
  Then turning the flag off restores today's behaviour with no other change

Scenario: failure falls back
  When the caching request is refused or errors
  Then the call is retried once without caching, E-COP-098 is logged, and the owner sees no difference
```

### US-COP-16-04 — Prove the saving

**As a** founder **I want** the real saving shown **so that** I know it was worth it.

```gherkin
Scenario: before and after
  Given COP-15 is recording call sizes
  Then Health shows cached tokens read vs written (from the Anthropic usage the owner enters, COP-15-03) and the cost per call before and after
  And the epic is kept only if the average cost per call falls and no scenario gets worse
```

---

## 3. Governance

- **Tables:** none expected. A flag per agent (existing feature-flag pattern, `account_feature_flag`).
  **Ask before any push.**
- **Changed live items:** the copilot's call builder (endpoint 643, `copilot/run_for_business`); possibly a new function for the direct route. Fetch live, diff, push one at a time, smoke test.
- **Error codes:** E-COP-098 — caching refused, the call was retried without it.
- **Events:** `copilot.cache.fallback` (E-COP-098), plus cached-token counts from COP-15.
- **Security:** the API key never leaves `$env.ANTHROPIC_KEY`; the direct route reads it the same way the agents do and never logs it.

## 4. Counter-measures

| Risk | Counter-measure |
|---|---|
| Xano cannot cache, and we build for nothing | Story 01 first; a "D" verdict closes the epic |
| The cache never hits (text differs by a byte) | A unit test builds the fixed part twice and compares; nothing time-based inside it |
| A stale skill is served from the cache | The cache key is the text itself: change the text and it is a new cache entry; no manual invalidation |
| The direct route loses the agent loop or logging | Try it on one agent behind a flag; compare tool-call logs; keep the old path |
| A cache write costs more than it saves for one-off chats | Measure in COP-15/16-04; the flag can stay off for lone messages |
| Real-AI tests cost money | Founder approves the budget in story 01 |

## 5. Test plan

| ID | Type | Checks |
|---|---|---|
| AI-COP-16-01 | Real calls | Story 01's matrix: each way tried, usage read from the console |
| UT-COP-16-* | Unit | The fixed part is identical across two builds; nothing per-call in it; the ticket is never in it; order is fixed-then-changing |
| FT-COP-16-01 | Function | A forced refusal retries without caching and logs E-COP-098 |
| AI-COP-16-02 | Real AI chat | The same scenarios as before pass with caching on |
| UI-COP-16-* | Playwright | Health shows cached read/write and cost per call |

## 6. Test results

Not run.

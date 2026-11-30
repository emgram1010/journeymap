# SETUP-1 — Communication setup: a product home, a setup map, and an AI that sets it up with guardrails

**Epic ID:** SETUP-1
**Status:** 📝 Draft, not approved (written 2026-11-30). Decisions S-1 to S-5 wait for the founder.
**Size:** L (seven MVP stories plus a final review)
**Model:** Sonnet 5.5 by default · **Opus 5.5** for stories 03 (Add to Slack), 05 (AI drafts rules) and 06 (switch-on checklist), and a review after the epic.
**Depends on:** COMM-1 (rules, topics, routes, Slack pipe, `comm_channel_secret`), TEAM-1 (teams), AIM-1 (AI members), PUB-1 (Publish version).
**Read first:** this file, then `../../Epic-34/COMM-1-communication/epic.md` and `MAPS.md`, then `../../Epic-35/TEAM-1-teams/epic.md`.

---

## 1. Goal

**Pain (2026-11-30):**
- Setting up communication lives only in chat answers and scattered story files. No map says "here is how an
  account gets set up, step by step".
- The Communication knowledge maps (381–387) sit inside the founder's **business** account, next to that business's
  own maps. A second customer, or an AI helping them, has no clean place to read how the product works.
- Connecting Slack today means creating a Slack app by hand and pasting its key into Settings > Channels. A normal
  customer cannot do that alone.
- No AI tool can set any of it up. The only communication tool for AI is the read-only "Why not?" (`comm_trace`),
  and AI writes to a map's Communication row are refused on purpose (E-COMM-009).

**Win:** Emgram's own product knowledge lives in an **Emgram product account**, kept generic. One map there, "Set up
communication for an account", is the script that a person and an AI agent both follow. An AI agent can do every
step that is safe to delegate; a person still does the steps that matter (connecting Slack, approving rules,
Publish version, switching Communication on).

**Generic by rule (founder, 2026-11-30):** product maps never name one business, one person or one use case. They say
"a stage", "your channel", "a team". A business's own maps (for example item-turnaround, #193) stay in that
business's account as one customer using the feature. Turnaround may appear in a product map only as a labelled
example.

## 2. What already exists (checked 2026-11-30, reuse it)

| Thing | Where | What SETUP-1 does with it |
|---|---|---|
| Slack connect by pasted key, sealed | `communication/pipe/slack/connect`, endpoint 735, `comm_channel_secret` | Kept as the fallback. Story 03 adds "Add to Slack" in front of it, storing the key the same sealed way |
| Settings > Channels (switch, fallback, quiet hours, timezone, topic routes, addresses) | COMM-1 stories 04–07 | The AI tools in story 04 call the SAME functions the screens call, never a copy |
| Teams and team places | TEAM-1 (`team/*`) | Story 04's AI tools can create teams and add members through the same functions |
| Rules on a map's Communication row | owner-only `PUT journey_map/{id}/communication-cell/{cell}/rules` (714) | Unchanged. Story 05 adds a **proposal** the owner approves; the AI never saves rules directly |
| Publish check for rules | `communication/gate_findings`, `pub/evaluate_gate` | The AI runs it before proposing; Publish version stays a person's button |
| Communication maps 381–387 (drafts, account 2) | `product/stories/Epic-34/COMM-1-communication/MAPS.md` | Story 01 moves them into the product account |
| Platform admin flag | `user.is_platform_admin` | Who may write to the product account |
| Map MCP tools (create, scaffold, fill, check, link) | Emgram MCP server | Used to build the setup map in story 02; extended with the tools in stories 04–06 |

## 3. The shape

```
 EMGRAM PRODUCT ACCOUNT (one, owned by Emgram, generic)
   └─ Architecture: Communication (381)
        ├─ Set up communication for an account   (NEW, story 02, Action map: the setup script)
        ├─ How it works · Send and confirm · Escalate · Policies · Support · Handle a reply (381–387, moved)
   └─ later: one architecture per feature (Teams, Planning, ...), same pattern

 A BUSINESS ACCOUNT (e.g. the founder's)
   └─ its own maps (item-turnaround, Slack channels, ...) — one customer using the feature

 SETUP, step by step (the setup map's stages)
   1 Connect a pipe          PERSON  (Add to Slack, story 03)
   2 Channels per topic      AI may do it   (story 04)
   3 Fallback, timezone, quiet hours   AI may do it (story 04)
   4 Teams and their places  AI may do it   (story 04)
   5 Rules on each map       AI PROPOSES, owner approves (story 05)
   6 Publish version         PERSON
   7 Switch on               PERSON, after the readiness checklist (story 06)
```

## 4. Stories (MVP)

| # | Story | Model |
|---|---|---|
| 01 | **Emgram product account** — create one account owned by Emgram for product knowledge; only platform admins write to it; move maps 381–387 there from the founder's account; the founder's business maps (193, 298) stay where they are | Sonnet (Opus review of the tenancy part) |
| 02 | **The setup map** — "Communication · Set up for an account" (Action map, under 381): seven stages as in §3, each with who does it (person or AI), what must be true before and after, where in the app, and what can go wrong. Generic wording; turnaround only as a labelled example. MAPS.md and SUPPORT.md point to it | Sonnet |
| 03 | **Add to Slack** — a button that connects Slack by Slack's own sign-in (OAuth) instead of a hand-made app and a pasted key. The key is sealed exactly as today; the paste box stays as a fallback | **Opus** |
| 04 | **AI settings tools, guarded** — tools an AI agent may call: set a topic's channel, set the fallback person, timezone, quiet hours; create a team, add members, set a team's place. Admin only, own account only, each one logs who asked (person and AI). They call the same functions as the screens | Sonnet |
| 05 | **AI drafts rules, the owner approves** — the AI proposes rules for each stage of a map (what happened, who to tell, message, type). The proposal is checked by the publish check first, shown to the map's owner in the rule editor, and saved only when the owner presses Approve. Publish version stays a person's button | **Opus** |
| 06 | **Readiness checklist, a person switches it on** — one list: pipe connected, a channel per topic, fallback set, timezone set, at least one map with published rules, people with no address. An AI can read it and say what is missing; only an admin presses Switch on | **Opus** |
| 07 | **Proof on a test account** — an AI agent follows the setup map on a test account (3–7) from nothing to a first message, a person doing the person steps. Recorded step by step | Sonnet |
| 08 | **Final review by a higher model** — read-only report; fixes after the founder has read it | Fable / Opus |

**Deferred:** product maps for the other features (Teams, Planning, ...) — same pattern, one epic each, when the
founder wants them. Other pipes' "Add to ..." buttons (email, Telegram, WhatsApp) — one story per pipe.

## 5. Acceptance (the whole epic)

```gherkin
Scenario: product knowledge has its own home
  Then the Communication maps live in the Emgram product account
  And the founder's business account keeps only its own maps

Scenario: the setup map is generic
  When anyone reads "Communication · Set up for an account"
  Then it names no business, person or channel of a real customer
  And each stage says whether a person or an AI does it

Scenario: a customer connects Slack without building an app
  When an admin presses "Add to Slack" and approves in Slack
  Then Settings > Channels says "Connected to <workspace>"
  And the key is stored sealed, never shown, never logged

Scenario: an AI agent sets up the safe parts
  Given an admin asked an AI agent to set up communication
  When the agent sets channels, the fallback person, the timezone and the teams
  Then each change shows in Settings exactly as if the admin had made it
  And each change is logged with the AI as the one who did it, on behalf of the admin

Scenario: rules are proposed, never saved by an AI
  When the agent proposes rules for a map
  Then the owner sees them in the rule editor marked "proposed by AI"
  And nothing is saved until the owner presses Approve
  And nothing is published until a person presses Publish version

Scenario: an AI never switches it on
  When the agent is asked to switch Communication on
  Then it is refused, and it shows the readiness checklist instead

Scenario: one account only
  When an agent working for one account asks to change another account
  Then it is refused, the same way the screens refuse it
```

## 6. Counter-measures

| Risk | Prevention |
|---|---|
| A product map quietly describes one business | A check on product-account maps lists any real customer name, person or channel id found in a cell; the publish check warns |
| Other accounts can read or change the product account | Product account is written only by platform admins; reading it from another account is decided in S-3 and reviewed on Opus |
| An AI tool does something the screen would refuse | Every AI tool calls the same function as the screen, so the same checks run; a test lists each tool next to its screen function |
| An AI sends real messages | AI tools cannot switch Communication on, cannot publish, cannot save rules; they set settings and propose |
| An AI changes settings nobody asked for | Each tool call is logged with the person it acts for; the Health page shows "changed by AI" |
| The Slack key leaks during Add to Slack | Same sealing as today; the code from Slack is used once, never stored, never logged; Opus story and review |
| The setup map and the app drift apart | Story 07 follows the map on a real test account; any step that no longer matches fails the story |
| Moving maps 381–387 loses their links | They are unpublished drafts; links are checked before and after the move |

## 7. Governance

- **Tables:** story 01 may need nothing new (an account plus `user.is_platform_admin`). Story 03: no new table (`comm_channel_secret` reused); the OAuth "state" is short-lived and stored only if needed, decided in the story. Story 05: a proposal needs a home (a new table `comm_rule_proposal`, additive), decided in the story. No change to an existing table without the founder's yes.
- **Errors (new codes, catalogued in both places):** AI tool not allowed for this step; proposal is stale (the map changed); Add to Slack refused or expired; not a platform admin (product account).
- **Events:** `setup.ai_changed_setting`, `comm.rule_proposed`, `comm.rule_proposal_approved`, `comm.rule_proposal_rejected`, `comm.slack_connected_oauth`, `product_account.map_moved`. Ids only, never keys or messages.
- **Delete behaviour:** a proposal is kept after approve or reject (status), so support can see what the AI suggested.

## 8. Decisions for the founder (before story 01)

| # | Question | Recommendation |
|---|---|---|
| S-1 | Name of the product account? | **"Emgram"** — plain, and it says whose knowledge it is |
| S-2 | Move maps 381–387 into it, or copy them and leave the old ones? | **Move** — they are unpublished drafts; two copies would drift |
| S-3 | Who can read the product maps? | **Platform admins and the AI support tools only, for now.** Letting every customer read them is a tenancy change; do it later on its own |
| S-4 | "Add to Slack" means Emgram registers one public Slack app that customers install. OK? | **Yes** — it is the normal way; the paste box stays for anyone who prefers their own app |
| S-5 | Build order | **01 → 02 → 03 → 05 → 04 → 06 → 07 → 08.** The home and the map first; Slack next (blocks any new customer); rules before settings, because rules are the slow part (20–30 minutes per map by hand) |

# US-COMM-1-10 — The turnaround map uses it

**Epic:** COMM-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Map 193 published with the rules (v5, 2026-11-30). Communication still OFF on account 2. Exception and running-long rules untested on a real job
**Depends on:** stories 01–09 (07 optional: this story passes on the in-app notice alone)
**Touches a real, active map (#193).** Ask before each step that changes it.

## Description

The first real use. The item-turnaround map gets a Communication row with the rules in `MAPS.md` §2.
**This is a simple use case that proves the generic parts; nothing built for it may be specific to it.**
If a rule here needs something the catalog does not have, the answer is a generic catalog entry, or
it waits. Never a special case.

## User story

**As** the owner of a rental business, **I want** to hear about short counts, damage, stuck items and blocked steps on a return, **so that** stock problems are decided before the next booking, not found on delivery day.

## Acceptance criteria

```gherkin
Scenario: rehearse on a clone first
  Given a clone of map 193
  When the Communication row and its rules are added and a person publishes the clone
  And a test job on plan 146 runs through every stage with each trigger fired once
  Then each push rule opens exactly one notification for the right person
  And the FYI rule opens none and writes a report row
  And each notification closes or escalates as its rule says

Scenario: the real map
  Given the rehearsal passed and the founder said yes
  When the same row and rules are added to map 193 and a person presses Publish version
  Then jobs already running on older versions are unchanged and get no notifications (reason R-03)
  And the next new job gets them

Scenario: nothing else moved
  Then map 193's stages, actor rows, items and durations are the same as before
  And a plan built on the new version has the same tasks and the same estimate as one built on the old version

Scenario: the team is not buried
  Then one full return with no problems sends zero pushes
  And one return with one damaged item sends one push
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The real map is changed before the rules are proven | Clone first (`clone_scenario`); the real map is touched only after the rehearsal and a yes |
| Publishing 193 disturbs live plans | Story 00 item 12 lists which plans pin which version. Publishing makes a new version; nothing re-pins by itself. Check the list again after |
| The exception reason codes are not what `MAPS.md` assumed | Use the real codes from story 00 item 5. If "short count" or "damage" do not exist as reasons, stop and ask; do not invent |
| A turnaround-only trigger is wanted | Refused by this story's own rule. Write it up as a generic trigger for a later story |
| A real person gets test messages | The rehearsal uses plan 146 and its test members; outside pipes off or pointed at a private test channel |
| Test data left behind | List every job, notification and clone created; delete the test fixtures at the end (standing OK for own test data) |
| The founder's live day is changed by a test | Tests never write to a live day that is not on plan 146 |

## Governance

No new errors or events. Uses those of stories 01–09.

## Tests

| ID | Test |
|---|---|
| T-COMM-10-1 | Rehearsal: one notification per push rule, right person, right deadline |
| T-COMM-10-2 | FYI rule: report row only |
| T-COMM-10-3 | A clean return: zero pushes |
| T-COMM-10-4 | Old-version job: R-03, nothing sent |
| T-COMM-10-5 | Tasks and estimate identical between old and new version |
| T-COMM-10-6 | Seen in the browser as a team member: the notice, the step it opens, the Health panel |

## Decisions and the rule list (2026-11-30)

**Founder decision (2026-11-30):** the reasons "short count" and "damage" do not exist (the real exception reasons are `waiting_on_someone`, `missing_information`, `something_went_wrong`, `other`). The two stock rules use **`something_went_wrong` on the stage**, so the stage gives the meaning. No reason invented, nothing turnaround-specific.

Everything below uses only entries already in the rule catalog (`ruleCatalog.ts`).

| Stage | Rule | Kind | Trigger | Reason | Audience | Action | Urgency | Topic |
|---|---|---|---|---|---|---|---|---|
| s1 Receive at the dock | Problem at the dock | push | `exception.raised` | something_went_wrong | plan_admins | decide_exception | today | stock |
| s3 Triage Damages | Problem found at triage | push | `exception.raised` | something_went_wrong | plan_admins | decide_exception | today | stock |
| s4 Exception Lane | Item stuck without a decision | push | `step.running_long` | none | step_performer (then it escalates by the usual chain) | resolve_block | today | stock |
| every stage (s1 to s8) | Step blocked | push | `step.blocked` | none | plan_admins | resolve_block | now | schedule |
| s6 Rent-Ready | Batch is rent-ready | fyi | `step.completed` | none | none | none | none | stock |

Messages use only `{job}`, `{step}`, `{item_count}`, `{reason}` and `{link}`; no names, no web addresses.

## Rehearsal plan (not started)

1. Clone map 193 with `clone_scenario` (a new draft map; 193 is not touched). It lives in the founder's account, so it is named "Turnaround rehearsal - delete me".
2. Add the Communication row and the rules above to the CLONE only.
3. **A person presses Publish version on the clone** (an AI never publishes).
4. On plan 146 (test members), run a job through every stage firing each trigger once. Outside pipes off. Check: one notice per push rule, the right person, the right deadline; the FYI rule opens none; a clean return sends zero pushes; one problem raised sends one push; an older-version job gets R-03 and nothing.
5. Compare the clone's tasks and estimate with 193's (T-COMM-10-5).
6. Only after the rehearsal passes AND the founder says yes: the same row and rules on map 193, then the founder presses Publish version.
7. Delete the clone, jobs and notices created.

## Progress log

- **2026-11-30:** clone made: map **398** "Turnaround rehearsal - delete me" (architecture 31, account 2, draft). Communication row added and the rules above saved on all eight stages through the same validation the editor uses (all valid). Map 193 checked afterwards: unchanged (still 2 rows). Waiting: the founder presses **Publish version** on map 398.
- **2026-11-30 (later):** map 398 published by the founder (versions 76 and 77, 11 rules, gate ready). Founder agreed to the rehearsal on plan 146 (knowing Nick Castro, an admin, would also see in-app notices). Communication switched ON for account 2 (fallback = Jav) for the test only: **switch it OFF at the end**. Map 398 accepted on plan 146. Test job **695** "REHEARSAL - ignore" (tasks 3161-3168, all scheduled to Jav on new draft day **299**, 2026-12-01). Waiting: the founder presses **Publish to live** on day 299.
- Fixtures to delete at the end: job 695, day 299, map 398, plan 146's acceptance of map 398, notifications and traces for job 695, and switch Communication off for account 2.

## Rehearsal results (2026-11-30)

Run on clone 398 (published by the founder), test job 695 on plan 146, day 299 published to live by the founder, all eight steps assigned to Jav. Communication was switched on for account 2 for the test and is **off again**. Recipients: a plan admin other than the person acting (Nick Castro, user 30).

| Case | Expected | Result |
|---|---|---|
| Clean steps (s1, s7, s2, s3, s8, s4, s5 done) | zero pushes | **Pass.** Each wrote R-02 (no rule for "step done" there); no notice |
| One step blocked (s2) | one push to a plan admin who is not the actor | **Pass.** One notice, to Nick; Jav (the actor) was not told. Right deadline (now = 15 min) |
| Step unblocked | the notice closes as acted | **Pass.** State acted, closed by Jav, trace line "unblocked" |
| s6 done (FYI rule) | no notice, a report line | **Pass.** R-04, no notice |
| Whole run | one notice in total | **Pass.** 1 notice for 8 steps and 1 block |
| Exception on s1 or s3 | one push | **NOT TESTED.** An exception needs a link to a target map; links are not copied by `clone_scenario`, so the clone cannot raise one. Needs a rehearsal with a link set up |
| `step.running_long` on s4 | one push to the performer | **NOT TESTED** (timer rule; needs a step left running past its expected time) |
| Old-version job (R-03) | nothing sent | **Not run** (no event came from an older job during the window) |
| Tasks and estimate: clone vs 193 | identical | **Not compared.** The clone's published snapshot has the same eight stages and durations as 193's cells (60, 10, 120, 240, 10, 30, 180, 60 minutes) |
| Seen in the browser as a team member | notice, step, Health panel | **Not done** |

**Found during the rehearsal**
- One duplicate "R-02" trace line (same event written twice, 65 ms apart) when the scheduled worker and a manual run overlapped. Harmless (no double notice: the notification unique index held), but `write_trace` is check-then-insert, so two overlapping worker runs can double a trace line. This is the "two workers racing" gap from story 08, now seen once.
- One queue row failed once in the same overlap and was retried successfully by the next run.
- `clone_scenario` does not copy the map's settings (primary actor, scope, start/end, metrics) or links. Not needed here, but anyone cloning a map for a rehearsal should know.

**Cleaned up:** the test notification and all 11 trace lines for job 695; Communication off for account 2; the temporary rules function deleted.
**Left for the founder to delete in the app (history is append-only, so I did not hand-delete):** job 695 "REHEARSAL - ignore", day 299, map 398 (and its two versions), and map 398's acceptance on plan 146.
**Not done:** the real map 193. Waits for the founder's yes.

## Real map 193 (2026-11-30)

Founder said yes. Added to map 193's draft: the Communication row (lens 1634) and the same five rules on all eight stages, through the same checks the editor uses (all valid, 11 rules). **Not published:** the latest version is still v4 (no new version exists), so running jobs and plan 146 are unchanged and nothing is notified until a person presses **Publish version**. Stages, actor rows, items and durations were not touched (gap check identical: 8 stages, 2 rows each, 0 gaps).

Worth knowing: 193's published version 4 has an exception link from s3 to map 224, so the two "something went wrong" rules can be exercised on a real new job after publishing (the clone could not). Communication stays OFF on account 2 until the founder switches it on in Settings > Channels (with a fallback person); publishing alone sends nothing.

## Published and checked (2026-11-30)

Founder pressed Publish version on map 193: **version 5** (id 78, 11 rules, readiness ready, same 8 stages, same durations, same exception link s3 to map 224 as v4). Checked: no job is on v5 yet (running jobs stay on v4, so older jobs follow R-03 by design); Communication is still OFF for account 2 (policy `enabled: false`); no notification exists for account 2. Plan 146 and existing plans were not touched.

**Still to do (founder's call):** switch Communication on for account 2 (Settings > Channels, choose a fallback person); then the first new job on v5 exercises the two exception rules and the running-long rule for real. T-COMM-10-5 (tasks and estimate): v4 and v5 snapshots carry identical cells and durations.

## Real end-to-end test (2026-11-30, founder's yes)

On the founder's account: Slack connected (server key), Jav's Slack address set, topic "schedule" routed to #emgram-test, Communication switched ON (fallback Jav). Job 700 "E2E test - ignore (communication)" on map 193 v5, step s1 on a new day (300, 30 Nov) the founder published to live.
- I recorded start, then blocked (as Jav). The scheduled worker matched it within its minute to the "Step blocked" rule; the audience (plan admins minus the actor) was Nick: one in-app notice for him, and the routed Slack post to #emgram-test (no mention: Nick has no Slack address). Notice to Slack: under 10 seconds.
- The founder clicked the Slack message's Open link (APP_BASE_URL is set) and unblocked the step in the app; the worker closed the notice as **acted**.
- Afterwards: Communication switched OFF for the account, Slack disconnected (sealed key destroyed), the test route and address removed, the notice and its trace and delivery rows deleted. **Left for the founder to delete in the app:** job 700 and day 300 (with job 695, day 299 and map 398 from the rehearsal).

## Configured for real use (2026-11-30, founder's direction)

- Founder: the turnaround process goes to Slack channel **#item-turnaround** (C0CNXPAGPL0, public; the Emgram bot is already a member).
- Done on account 2: Slack connected (server key); topics **stock** and **schedule** created; both routed on Slack to #item-turnaround. Map 193's rules use only these two topics, so every turnaround notice that goes to Slack lands there, mentioning the person when they have a Slack address.
- Map 298 (Slack channels) corrected: its Dispatch and Inventory cells no longer claim these topics.
- **Not yet switched on:** Communication is still OFF on account 2, and no person has a Slack address yet. Until it is switched on (Settings > Channels, with a fallback person), nothing is sent.
- **Known limit:** routes are per topic, not per map. If another process later uses "stock" or "schedule", its notices would also land in #item-turnaround; give that process its own topic.
- **2026-12-06, s6 rule changed from FYI to push (founder's request):** job 712 (Order #114) finished with no Slack post. The trace showed R-04 on s6 (FYI never goes to a person) and R-02 on the other steps. Map 193's draft s6 cell (12639) rule `r-63539ac8…` is now push: step.completed → plan_admins, acknowledge, today, topic stock, "{job} is rent-ready. Open it: {link}". Saved through `validate_cell_rules` (ok) with the null-then-value patch. Takes effect only after a person presses **Publish version** on 193, and only for new jobs. Note: plan admins exclude the person who did the step.
- **2026-12-06 (later), founder: send it to #dispatch.** New topic `rent-ready` (id 5, account 2) routed on Slack to #dispatch (C0CFWE0LXB9); the s6 rule's topic changed from `stock` to `rent-ready` (validated ok). The other stock rules still go to #item-turnaround. Still needs Publish version on 193. Scratch functions 683/684 to delete (Xano stopped responding). Bot membership in #dispatch not checked.
- **Slack addresses set (founder gave the ids, 2026-11-30):** Jav (user 2), Rochelle "Ro" (33), Nick (30), Gladys (32), Paris (31), each linked to their own Slack id, logged as address changes. Posts in #item-turnaround now mention the person concerned. Communication is still OFF.

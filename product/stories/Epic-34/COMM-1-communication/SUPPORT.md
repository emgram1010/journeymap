# COMM-1 — Support playbook

**For:** whoever supports Emgram. That is a product manager or an AI. No code reading is needed.
**This file is the source for the knowledge map "Support — a message did not arrive"** (see `MAPS.md`).
If this file and that map ever disagree, fix both in the same change.

---

## 1. The one question support gets

> "Why didn't **[person]** get a message about **[job / step]**?"

There are only eleven possible answers. The system writes one of them down every time it decides
anything. Support's job is to look it up, not to work it out.

## 2. The flow (do these in order; stop at the first one that answers it)

| Step | Look at | Where | What it tells you |
|---|---|---|---|
| 1 | Is communication on for this account? | Settings → Channels, top of the page | If off, nothing is ever sent (reason R-01) |
| 2 | Run the trace | Health → Communication → **Why not?** Enter the person and the job or step | One line per decision, newest first, each with a reason from section 3 |
| 3 | Open the notification | Click the Reference on the trace line | Its life: opened, sent on which pipe, acted or escalated, with times |
| 4 | Check the pipe | Settings → Channels → the pipe → **Send test** | Whether the pipe works right now |
| 5 | Check the person | Settings → Channels → People | Whether this person has an address on that pipe |
| 6 | Check the rule | Open the map version the job is pinned to, Communication row, that stage | Whether a rule exists for that event at all |
| 6b | If the rule names a team | **Why not?** shows the person's teams; Settings → Teams shows who is in each | A person not in the team is not told (by design). An empty or archived team goes to the fallback person (R-05) |
| 7 | Still unexplained | Health → **Copy diagnostic bundle**, hand it to an engineer or the AI | A redacted bundle: ids, reasons, times. No names, no message text |

An AI doing support uses the read-only tool `comm_trace` (story 09), which returns the same lines as step 2.

## 3. The eleven reasons (fixed list; the trace always uses these exact words)

| Code | Plain words | Who fixes it | The fix |
|---|---|---|---|
| R-01 | Communication is switched off for this account | Admin | Settings → Channels → switch on |
| R-02 | No rule on this stage covers what happened | Map owner | Add a rule to the Communication row, then **Publish version** |
| R-03 | A rule exists, but this job is pinned to an older version that does not have it | Nobody (by design) | New jobs get the rule. Running jobs keep their version |
| R-04 | The rule is an FYI. FYI rules go to the report, never to a person | Map owner | Change it to a push rule with an expected action, if someone must act |
| R-05 | Nobody the rule names was available (nobody on the step, or the team it names is empty or archived), so it went to the fallback person | Planner or an admin | Assign the step, or add people to the team in Settings > Teams. Check the fallback person received it |
| R-06 | The person has no address on any connected pipe. They got the in-app notice only | Admin | Settings → Channels → People → add their address |
| R-07 | It was held for quiet hours and will send at [time] | Nobody, or admin | Wait, or change quiet hours. `now` urgency is never held |
| R-08 | The same event was already notified. This repeat was dropped on purpose | Nobody | Open the first notification |
| R-09 | The pipe refused or failed. Tried [n] times. The in-app notice was still delivered | Admin | Reconnect the pipe; press **Try again** on the Health page |
| R-10 | It was delivered. The person did not act or acknowledge, and it escalated to [person] at [time] | The person, their manager | A people matter, not a system fault |
| R-11 | The person's hourly cap was reached. It is waiting in their in-app list | Admin | Raise the cap, or cut noisy rules |
| R-12 | The only person the rule names is the one who caused the event. Nobody is told about their own action | Nobody (by design) | Nothing to fix. Use a different audience if someone else must know |
| R-13 | The job was never published to a live day, so nothing about it is matched | Planner | Publish the plan to live |
| R-14 | The rule names the next or previous step, and this job has none there (it is the last or first stage) | Map owner | Point the rule at another person, or move it to a stage that has a next / previous step |

If the trace shows **no line at all** for the event, the event itself was never recorded. That is not
a communication problem: check Execution for the step, then the Health page for a failed event.

### Teams (TEAM-1)

A rule may name a team ("tell the Inventory team") instead of a step. Then:

- Who is told = the team's members **at the moment of the event**, minus whoever caused it. Adding someone later does not resend.
- **Not in the team** = not told. That is not a fault: add them in Settings → Teams if they should hear about it.
- **Team empty, archived or gone** = the fallback person is told (R-05). Publish version refuses a rule naming an archived or unknown team (E-TEAM-005).
- **Where it lands**: the team's own place on a pipe (Settings → Teams), else the topic route, else the person's own address.

## 4. Where every record lives

| Thing | Table | Kept | See it on |
|---|---|---|---|
| The rule | inside the map version (`journey_map_version`) | for ever | The map, Communication row |
| The step event that started it | `activity_log` | for ever | Execution, the job's history |
| Each decision the matcher made | `notification_trace` | 90 days | Health → Communication → Why not? |
| The notification and its state | `notification` | 90 days | Health → Communication → Open / Escalated lists |
| Each send attempt | `notification_delivery` | 90 days | The notification's detail |
| Setting and pipe changes | `event_log` (`feature = comm`) | per the prune task | Health → Timeline |
| The worker's heartbeat | `event_log` (`comm.worker.heartbeat`) | per the prune task | Health → Communication, "last run" |

## 5. Signs the system itself is unhealthy (shown on Health → Communication)

| Sign | Meaning | First thing to do |
|---|---|---|
| "Last run" is more than 10 minutes old | The worker stopped | Tell an engineer; nothing is lost, it will catch up |
| Failed sends climbing on one pipe | That pipe's key was revoked or the service is down | Send test; reconnect |
| Many R-05 lines | Steps are going live with nobody on them | A planning habit to fix, not a bug |
| Many R-11 lines for one person | Rules are too noisy for that role | Review that stage's rules |
| Escalations reaching the fallback person every day | Deadlines are too tight, or people are not acting | Review urgency time limits |

## 6. What support must never do

- Never paste a pipe's key anywhere. It is shown once when saved and never again.
- Never edit a notification row to "fix" it. Corrections are new events.
- Never re-send by hand in Slack and call it done. Press **Try again** so the record shows it.

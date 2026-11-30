# US-COMM-1-14 — More pipes, personal preferences, digests (DEFERRED: designed, not in the MVP)

**Epic:** COMM-1 · **Size:** M each · **Model:** Sonnet 5.5 · **Status:** ⏸ Deferred
**Depends on:** stories 06, 07 in real use

## Description

Three additions that the MVP's shape already allows. Each is its own small build.

### A. Another pipe (SMS, email, another chat tool)

One adapter (`comm/pipe/<kind>/connect`, `/test`, `/send`), one `channel_kind`, one panel on the
Channels page. Nothing else changes. Email is still ruled out by Epic-27 D-8 until the founder says otherwise.

```gherkin
Scenario: a new pipe
  Given an adapter that meets the contract and passes the shared pipe test suite
  Then notifications reach people on it with no change to rules, matcher, trace or support playbook
```

### B. Personal preferences

A person chooses which connected pipe they want for each urgency. A new side table keyed by person.
`now` urgency can be forced by the admin so nobody can mute what matters.

```gherkin
Scenario: my choice
  When I choose "in-app only for this week urgency"
  Then those notifications skip outside pipes for me, and the trace says why
```

### C. Digests and pull reports

FYI rules already write report rows (story 05). This adds a daily or weekly summary a person opens,
and optionally one posted summary per topic. A posted summary is still a pull report: it asks nobody to act.

```gherkin
Scenario: the daily summary
  Then one summary per topic lists yesterday's FYI rows and closed notifications, grouped by job
  And it is sent at most once a day and never during quiet hours
```

Maps 299–301 (Bookings posts: new booking, daily look-ahead, Thursday lineup) belong here.

## Counter-measures (to carry into the build)

| Risk | Prevention |
|---|---|
| A new pipe quietly behaves differently | A shared test suite every adapter must pass: connect, test, send, fail, retry, no key in logs, no customer detail |
| Someone mutes everything and misses an urgent block | Admin can force `now`; in-app is never mutable |
| Summaries become the noise this epic set out to remove | One per topic per day at most; off by default; each shows its unsubscribe |
| A new reason appears ("muted by the person") | Add it to the catalog, `SUPPORT.md` and M-6 in the same change (T-COMM-09-6 enforces) |

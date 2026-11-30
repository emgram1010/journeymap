// COMM-1 story 09 - THE reason catalog: for every code the trace can hold, the plain words, who fixes it and the
// fix. Twin of webapp/protype-2/src/communication/supportRules.ts and the table in SUPPORT.md section 3; the
// test supportRules.test.ts fails if the three lists ever disagree (T-COMM-09-6). Read by communication/explain
// (the Why not? screen and the AI tool), so the words are said in exactly one place on the server.
function "communication/reason_catalog" {
  input {
  }

  stack {
    var $catalog {
      value = {}
        |set:"R-01":{plain: "Communication is switched off for this account.", who: "Admin", fix: "Settings > Channels > switch on."}
        |set:"R-02":{plain: "No rule on this stage covers what happened.", who: "Map owner", fix: "Add a rule to the Communication row, then Publish version."}
        |set:"R-03":{plain: "A rule exists, but this job is pinned to an older version that does not have it.", who: "Nobody (by design)", fix: "New jobs get the rule. Running jobs keep their version."}
        |set:"R-04":{plain: "The rule is an FYI. FYI rules go to the report, never to a person.", who: "Map owner", fix: "Change it to a push rule with an expected action, if someone must act."}
        |set:"R-05":{plain: "Nobody the rule names was available (nobody on the step, or the team it names is empty or archived), so it went to the fallback person.", who: "Planner or an admin", fix: "Assign the step, or add people to the team in Settings > Teams. Check the fallback person received it."}
        |set:"R-06":{plain: "The person has no address on any connected pipe. They got the in-app notice only.", who: "Admin", fix: "Settings > Channels > People > add their address."}
        |set:"R-07":{plain: "It was held for quiet hours.", who: "Nobody, or admin", fix: "Wait, or change quiet hours. Now-urgency is never held."}
        |set:"R-08":{plain: "The same event was already notified. This repeat was dropped on purpose.", who: "Nobody", fix: "Open the first notification."}
        |set:"R-09":{plain: "The pipe refused or failed. The in-app notice was still delivered.", who: "Admin", fix: "Reconnect the pipe; press Try again on the Health page."}
        |set:"R-10":{plain: "It was delivered. The person did not act or acknowledge, and it escalated.", who: "The person, their manager", fix: "A people matter, not a system fault."}
        |set:"R-11":{plain: "The person's hourly cap was reached. It is waiting in their in-app list.", who: "Admin", fix: "Raise the cap, or cut noisy rules."}
        |set:"R-12":{plain: "The only person the rule names is the one who caused the event. Nobody is told about their own action.", who: "Nobody (by design)", fix: "Nothing to fix. Use a different audience if someone else must know."}
        |set:"R-13":{plain: "The job was never published to a live day, so nothing about it is matched.", who: "Planner", fix: "Publish the plan to live."}
        |set:"R-14":{plain: "The rule names the next or previous step, and this job has none there.", who: "Map owner", fix: "Point the rule at another person, or move it to a stage that has a next / previous step."}
        |set:"matched":{plain: "A notice was opened for this person.", who: "", fix: ""}
        |set:"acted":{plain: "Someone did what the notice asked for. It is closed.", who: "", fix: ""}
        |set:"acknowledged":{plain: "The person pressed Got it. It is closed.", who: "", fix: ""}
        |set:"extended":{plain: "The person pressed Got it on an action notice: seen, not done yet. The deadline moved once.", who: "", fix: ""}
        |set:"escalated":{plain: "Nobody acted before the deadline, so the next person was told.", who: "", fix: ""}
        |set:"nobody_acted":{plain: "Nobody acted, all the way to the top of the chain.", who: "", fix: ""}
        |set:"cancelled":{plain: "The event behind it was undone, so the notice was cancelled.", who: "", fix: ""}
        |set:"expired":{plain: "The job closed, so the notice expired.", who: "", fix: ""}
    }
  }

  response = {catalog: $catalog}
}

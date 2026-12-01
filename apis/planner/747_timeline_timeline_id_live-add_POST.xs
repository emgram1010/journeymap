// DEMAND-1 story 05 (founder, 2026-11-30) — a planner adds a backlog job to the END of a person's live day, started or not. This endpoint only says who is asking (a person with the Planner grant, never an AI login: copilot/assert_person_only), checks the day is in their account and its plan is not archived, then hands everything to planner_ops/add_job_to_live_day — the one door the order inbox also uses. That function holds every rule: the day must be live (E-DEMAND-001), not past (E-DEMAND-008), the job not cancelled (E-SCHED-008), at most 50 adds a day (E-DEMAND-005), the person allowed to hold the work (planner_ops/schedule_card → assert_agent_assignable), and the add-only proof that nothing already on the day moved (E-DEMAND-006); a lost race is tried again up to three times (E-DEMAND-007). It never publishes, never creates a day and never touches the publish endpoint or its seal (E-LIVE-007). origin is "planner" so the record and the events say a person did it. Every input is passed explicitly.
query "timeline/{timeline_id}/live-add" verb=POST {
  api_group = "planner"
  auth = "user"

  input {
    int timeline_id filters=min:1
    int work_item_id filters=min:1
    text correlation_id? filters=trim
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    function.run "copilot/assert_person_only" {
      input = {user_id: $actor.user_id, account_id: $actor.account_id, step: "live_day_add", entity_type: "planner_timeline", entity_id: $input.timeline_id}
    } as $_person_only

    function.run "planner/assert_timeline" {
      input = {account_id: $actor.account_id, timeline_id: $input.timeline_id}
    } as $guard

    function.run "guards/assert_not_archived" {
      input = {
        is_archived   : $guard.workspace.is_archived
        feature       : "DEMAND-1"
        step          : "live_day_add"
        entity_type   : "planner_timeline"
        entity_id     : $input.timeline_id
        user_id       : $actor.user_id
        account_id    : $actor.account_id
        correlation_id: $input.correlation_id
      }
    }

    function.run "planner_ops/add_job_to_live_day" {
      input = {actor: $actor, work_item_id: $input.work_item_id, timeline_id: $input.timeline_id, origin: "planner", correlation_id: $input.correlation_id}
    } as $res
  }

  response = $res
}

// REQ-1 story 04 / AIREQ-1 story 01 — "Apply to every step in this row". The whole rule (planned-work row check, one set_need per step, the counts re-read from the database, the event) lives in the function req/apply_row_need, which the AI tool row_need_set calls too; this endpoint proves the map belongs to the caller's account and calls it.
query "journey_map/{journey_map_id}/row-requirement" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id filters=min:1
    int journey_lens_id filters=min:1
    int requirement_id filters=min:1
    text strength filters=trim
    text correlation_id? filters=trim
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    function.run "journey/assert_map_owner" {
      input = {journey_map_id: $input.journey_map_id, caller_account_id: $actor.account_id, user_id: $auth.id, step: "row_need_set"}
    } as $_owner

    function.run "req/apply_row_need" {
      input = {account_id: $actor.account_id, user_id: $actor.user_id, journey_map_id: $input.journey_map_id, journey_lens_id: $input.journey_lens_id, requirement_id: $input.requirement_id, strength: $input.strength, correlation_id: $input.correlation_id}
    } as $applied
  }

  response = $applied
}

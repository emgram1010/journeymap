// MAPKIND-1 story 01 — a person sets a map's kind: "action" (steps someone does; can go in a plan) or "knowledge" (something to read; publishing it is your sign-off). A thin door: every rule is in map/set_kind (one writer). Always a person here (is_ai false); the AI goes through its own tool. Routing: a two-segment path next to PATCH journey_map/{journey_map_id} (endpoint 21), so the static "kind" segment is never swallowed by the id (CLAUDE.md, PLN-9). NOT PUSHED until the founder says yes.
query "journey_map/{journey_map_id}/kind" verb=PATCH {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id filters=min:1
    text kind? filters=trim
    text correlation_id? filters=trim
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    function.run "map/set_kind" {
      input = {
        actor         : $actor
        journey_map_id: $input.journey_map_id
        kind          : $input.kind
        is_ai         : false
        correlation_id: $input.correlation_id
      }
    } as $result
  }

  response = $result
}

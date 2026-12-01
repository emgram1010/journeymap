// DEMAND-1 story 05 (2026-11-30) — which jobs on this plan were added to a day AFTER it went live, so Planning can mark them "Added after live". Reads live_day_addition (append-only) for the plan's days only; one row per add, with the day, the job, the version it made, who asked (origin: order or planner) and when. The board endpoint does not join this table, so it gets its own small read (the STAGE-1 lesson: a side table no screen reads is invisible). The day-id list is seeded with -1 so it is never empty.
query "workspace/{workspace_id}/live-additions" verb=GET {
  api_group = "planner"
  auth = "user"

  input {
    int workspace_id filters=min:1
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    function.run "planner/assert_workspace" {
      input = {account_id: $actor.account_id, workspace_id: $input.workspace_id}
    } as $_ws

    db.query planner_timeline {
      where = $db.planner_timeline.workspace_id == $input.workspace_id
      return = {type: "list"}
      output = ["id"]
    } as $days

    var $day_ids {
      value = [-1]
    }

    foreach ($days) {
      each as $d {
        array.push $day_ids {
          value = $d.id
        }
      }
    }

    db.query live_day_addition {
      where = $db.live_day_addition.timeline_id in $day_ids && $db.live_day_addition.account_id == $actor.account_id
      return = {type: "list"}
      output = ["id", "created_at", "timeline_id", "work_item_id", "to_version", "item_count", "added_minutes", "origin"]
    } as $rows
  }

  response = {additions: $rows}
}

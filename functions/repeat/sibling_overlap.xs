// AIREQ-1 story 04b - THE one rule for "would this repeat land on top of a copy of the same plan that already exists". Read-only. repeat/build_plan (the preview and the copy) and repeat/list_periods (several periods) both ask it, so the screen, the copilot and an outside assistant get the same answer. A copy counts when it was made from the SAME source, still exists, is not archived, and its window (as it is now, not as it was made) shares a day with the new window. The copy made for the exact same start date is NOT a clash here: that stays the "already repeated" answer (E-REPEAT-005, mode exists). A read cannot stop two requests that overlap in time; the exact-date race is settled by the unique index on plan_repeat, and two different overlapping dates sent at the same instant can both pass - accepted and written down, not hidden behind a transaction. Returns reject_code / reject_msg, never throws.
function "repeat/sibling_overlap" {
  input {
    int account_id
    int workspace_id
    text new_start filters=trim
    text new_end filters=trim
  }

  stack {
    // Copies of this source, other than the one for this exact start date.
    db.query plan_repeat {
      where = $db.plan_repeat.source_workspace_id == $input.workspace_id && $db.plan_repeat.account_id == $input.account_id && $db.plan_repeat.new_start_date != $input.new_start
      return = {type: "list"}
      output = ["new_workspace_id"]
    } as $rows

    // Seeded so the list is never empty.
    var $copy_ids {
      value = [-1]
    }

    foreach ($rows) {
      each as $r {
        array.push $copy_ids {
          value = $r.new_workspace_id ?? 0
        }
      }
    }

    // Of those, the ones that still exist, are in use, and share a day with the new window. A deleted copy has no row; an archived one is filtered out.
    db.query planner_workspace {
      where = $db.planner_workspace.id in $copy_ids && $db.planner_workspace.account_id == $input.account_id && $db.planner_workspace.is_archived == false && $db.planner_workspace.planning_window_start <= $input.new_end && $db.planner_workspace.planning_window_end >= $input.new_start
      return = {type: "list"}
      output = ["id", "name", "planning_window_start", "planning_window_end"]
    } as $clashes

    var $clash_count {
      value = $clashes|count
    }

    var $clash_id {
      value = 0
    }

    var $clash_name {
      value = ""
    }

    var $clash_start {
      value = ""
    }

    var $clash_end {
      value = ""
    }

    // Name one of them (the last seen): enough for a person to find it.
    foreach ($clashes) {
      each as $c {
        var.update $clash_id {
          value = $c.id
        }

        var.update $clash_name {
          value = $c.name
        }

        var.update $clash_start {
          value = $c.planning_window_start
        }

        var.update $clash_end {
          value = $c.planning_window_end
        }
      }
    }

    var $blocked {
      value = ($clash_count > 0)
    }

    var $reject_code {
      value = (($blocked == true) ? "E-REPEAT-011" : "")
    }

    var $clash_msg {
      value = "This plan was already repeated to dates that overlap these: " ~ $clash_name ~ " (" ~ $clash_start ~ " to " ~ $clash_end ~ "). Pick a start date after that copy ends, or archive it first. (E-REPEAT-011)"
    }

    var $reject_msg {
      value = (($blocked == true) ? $clash_msg : "")
    }
  }

  response = {
    reject_code       : $reject_code
    reject_msg        : $reject_msg
    clash_workspace_id: $clash_id
    clash_name        : $clash_name
  }
}

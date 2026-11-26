// AIREQ-1 stories 04b + 04c - THE one rule for "would this repeat land on top of another copy in the same chain of repeats". Read-only. repeat/build_plan (the preview and the copy) and repeat/list_periods (several periods) both ask it, so the screen, the copilot and an outside assistant get the same answer. THE CHAIN is every plan linked by plan_repeat: it walks UP from the plan being repeated to the plan the chain started from, then DOWN to every copy, and every copy of a copy (04c: before, only direct copies were seen, so a copy of a copy could land on the same days). A plan in the chain counts when it still exists, is not archived, and its window (as it is now, not as it was made) shares a day with the new window. Two plans never count: the plan being repeated itself (that is the overlap rule of its own, E-REPEAT-003, in repeat/period_dates) and the copy already made for this exact start date (that stays the "already repeated" answer, E-REPEAT-005, mode exists). Both walks are bounded at 20 steps, so a broken link can never loop for ever. No conditional inside a loop: every step is a query, a lookup or arithmetic on the current item (CLAUDE.md). A read cannot stop two requests that overlap in time; the exact-date race is settled by the unique index on plan_repeat, and two different overlapping dates sent at the same instant can both pass - accepted and written down, not hidden behind a transaction. Returns reject_code / reject_msg, never throws.
function "repeat/sibling_overlap" {
  input {
    int account_id
    int workspace_id
    text new_start filters=trim
    text new_end filters=trim
  }

  stack {
    // UP: from the plan being repeated to the plan the chain started from.
    var $cur {
      value = $input.workspace_id
    }

    var $root {
      value = $input.workspace_id
    }

    var $parent {
      value = 0
    }

    var $go {
      value = 1
    }

    var $hops {
      value = 0
    }

    while ($go == 1 && $hops < 20) {
      each {
        db.query plan_repeat {
          where = $db.plan_repeat.new_workspace_id == $cur && $db.plan_repeat.account_id == $input.account_id
          return = {type: "single"}
        } as $up

        var.update $parent {
          value = $up|get:"source_workspace_id":0
        }

        var.update $go {
          value = ($parent != 0)|to_int
        }

        var.update $root {
          value = (($parent != 0) ? $parent : $root)
        }

        var.update $cur {
          value = (($parent != 0) ? $parent : $cur)
        }

        var.update $hops {
          value = $hops + 1
        }
      }
    }

    // DOWN: every copy of the root, and every copy of a copy. Seeded so no list is ever empty.
    var $family {
      value = [-1]
    }

    array.push $family {
      value = $root
    }

    var $frontier {
      value = [-1]
    }

    array.push $frontier {
      value = $root
    }

    var $next {
      value = [-1]
    }

    var $found {
      value = 1
    }

    var $depth {
      value = 0
    }

    while ($found > 0 && $depth < 20) {
      each {
        db.query plan_repeat {
          where = $db.plan_repeat.source_workspace_id in $frontier && $db.plan_repeat.account_id == $input.account_id
          return = {type: "list"}
          output = ["new_workspace_id"]
        } as $kids

        var.update $next {
          value = [-1]
        }

        foreach ($kids) {
          each as $kid {
            array.push $next {
              value = $kid.new_workspace_id ?? 0
            }

            array.push $family {
              value = $kid.new_workspace_id ?? 0
            }
          }
        }

        var.update $found {
          value = $kids|count
        }

        var.update $frontier {
          value = $next
        }

        var.update $depth {
          value = $depth + 1
        }
      }
    }

    // The copy already made for this exact start date is not a clash here (E-REPEAT-005 answers it).
    db.query plan_repeat {
      where = $db.plan_repeat.source_workspace_id == $input.workspace_id && $db.plan_repeat.new_start_date == $input.new_start
      return = {type: "single"}
    } as $same

    var $same_id {
      value = $same|get:"new_workspace_id":0
    }

    // Of the chain, the plans that still exist, are in use, and share a day with the new window. A deleted plan has no row; an archived one is filtered out.
    db.query planner_workspace {
      where = $db.planner_workspace.id in $family && $db.planner_workspace.id != $input.workspace_id && $db.planner_workspace.id != $same_id && $db.planner_workspace.account_id == $input.account_id && $db.planner_workspace.is_archived == false && $db.planner_workspace.planning_window_start <= $input.new_end && $db.planner_workspace.planning_window_end >= $input.new_start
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
      value = "Another copy of this plan already covers dates that overlap these: " ~ $clash_name ~ " (" ~ $clash_start ~ " to " ~ $clash_end ~ "). Pick a start date after that copy ends, or archive it first. (E-REPEAT-011)"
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

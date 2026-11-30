// COMM-1 story 05 - THE ONLY PLACE an audience becomes people. Returns login user ids (the lasting identity,
// story 00 item 6; AI members have a login too). Everyone returned is a user of the JOB's own account, so a
// rule can never reach someone in another account (T-COMM-05-10). Never drops the actor: that is
// communication/pick_recipients' job, so the rule is in one place.
//
//   step_performer          the person on this step: the agent of the timeline its scheduled slot sits on,
//                           exactly as log/record_task_event reads it
//   next_step_performer     the people on the steps of the NEXT stage of the same job
//   previous_step_performer the people on the steps of the PREVIOUS stage
//   plan_admins             the account owner and every user whose role is admin (founder decision,
//                           2026-11-29: there is no per-plan admin role; usr/account_rank's rule)
//
// Stage order is the job's task order (log/stage_progress: tasks are created in version stage order, so
// task id order IS stage order). An unknown audience returns nobody; the caller then uses the fallback.
// target_missing: the audience is next/previous and this job has no such stage (first / last): R-14.
//
// TEAM-1 story 03:
//   team:<key>              the members of that team in the JOB's account, as they are at this moment. A team
//                           that does not exist or is archived gives nobody (team_usable false), so the caller
//                           uses the fallback person (R-05), exactly like an empty team.
function "communication/resolve_audience" {
  input {
    int work_task_id filters=min:1
    text audience
  }

  stack {
    db.get work_task {
      field_name = "id"
      field_value = $input.work_task_id
    } as $task

    precondition ($task != null) {
      error_type = "notfound"
      error = "Step not found"
    }

    db.get work_item {
      field_name = "id"
      field_value = $task.work_item_id
    } as $job

    precondition ($job != null) {
      error_type = "notfound"
      error = "Job not found"
    }

    // ── which steps' people are wanted ───────────────────────────────────────
    db.query work_task {
      where = $db.work_task.work_item_id == $job.id
      sort = {id: "asc"}
      return = {type: "list"}
      output = ["id", "stage_key"]
    } as $job_tasks

    var $stage_seen {
      value = {}
    }

    var $stage_order {
      value = []
    }

    foreach ($job_tasks) {
      each as $jt {
        var $sk {
          value = "k:" ~ $jt.stage_key
        }

        var $sk_seen {
          value = ($stage_seen|get:$sk:null) ?? false
        }

        var $sk_new {
          value = ($sk_seen == false)
        }

        conditional {
          if ($sk_new) {
            array.push $stage_order {
              value = $jt.stage_key
            }

            var.update $stage_seen {
              value = $stage_seen|set:$sk:true
            }
          }
        }
      }
    }

    // Position of this step's stage, folded into arithmetic (no branch on a var updated in the loop).
    var $pos {
      value = -1
    }

    var $i {
      value = 0
    }

    foreach ($stage_order) {
      each as $so {
        var $is_here {
          value = ($so == $task.stage_key)
        }

        var.update $pos {
          value = $pos + (($is_here|to_int) * ($i + 1))
        }

        var.update $i {
          value = $i + 1
        }
      }
    }

    var $stage_count {
      value = $stage_order|count
    }

    var $want_stage {
      value = ""
    }

    var $j {
      value = 0
    }

    var $next_pos {
      value = $pos + 1
    }

    var $prev_pos {
      value = $pos - 1
    }

    foreach ($stage_order) {
      each as $so2 {
        var $take_next {
          value = ($input.audience == "next_step_performer") && ($pos >= 0) && ($j == $next_pos)
        }

        var $take_prev {
          value = ($input.audience == "previous_step_performer") && ($pos >= 0) && ($j == $prev_pos)
        }

        conditional {
          if ($take_next || $take_prev) {
            var.update $want_stage {
              value = $so2
            }
          }
        }

        var.update $j {
          value = $j + 1
        }
      }
    }

    var $target_missing {
      value = ($input.audience == "next_step_performer" || $input.audience == "previous_step_performer") && ($want_stage == "")
    }

    var $step_ids {
      value = [-1]
    }

    conditional {
      if ($input.audience == "step_performer") {
        array.push $step_ids {
          value = $task.id
        }
      }
    }

    foreach ($job_tasks) {
      each as $jt2 {
        conditional {
          if ($want_stage != "" && $jt2.stage_key == $want_stage) {
            array.push $step_ids {
              value = $jt2.id
            }
          }
        }
      }
    }

    // ── the people on those steps (same lookup as log/record_task_event) ─────
    db.query planner_task_work_task {
      where = $db.planner_task_work_task.work_task_id in $step_ids
      sort = {id: "asc"}
      return = {type: "list"}
    } as $links

    // ONE slot per step, the first link, exactly as log/record_task_event reads "whose work is this"
    // (review fix: collecting every link could tell an old or draft assignee too).
    var $slot_ids {
      value = [-1]
    }

    var $task_seen {
      value = {}
    }

    foreach ($links) {
      each as $l {
        var $lk {
          value = "t:" ~ ($l.work_task_id|to_text)
        }

        var $lk_seen {
          value = ($task_seen|get:$lk:null) ?? false
        }

        var $lk_first {
          value = ($lk_seen == false)
        }

        conditional {
          if ($lk_first) {
            array.push $slot_ids {
              value = $l.planner_task_id
            }

            var.update $task_seen {
              value = $task_seen|set:$lk:true
            }
          }
        }
      }
    }

    db.query planner_task {
      where = $db.planner_task.id in $slot_ids
      return = {type: "list"}
      output = ["id", "timeline_id"]
    } as $slots

    var $timeline_ids {
      value = [-1]
    }

    foreach ($slots) {
      each as $s {
        array.push $timeline_ids {
          value = $s.timeline_id
        }
      }
    }

    db.query planner_timeline {
      where = $db.planner_timeline.id in $timeline_ids
      return = {type: "list"}
      output = ["id", "agent_id"]
    } as $timelines

    var $agent_ids {
      value = [-1]
    }

    foreach ($timelines) {
      each as $t {
        array.push $agent_ids {
          value = $t.agent_id
        }
      }
    }

    db.query planner_agent {
      where = $db.planner_agent.id in $agent_ids
      return = {type: "list"}
      output = ["id", "user_id"]
    } as $agents

    var $candidate_ids {
      value = [-1]
    }

    foreach ($agents) {
      each as $a {
        var $a_user {
          value = $a.user_id ?? 0
        }

        conditional {
          if ($a_user > 0) {
            array.push $candidate_ids {
              value = $a_user
            }
          }
        }
      }
    }

    // ── plan admins: the account owner and every admin of the JOB's account ──
    conditional {
      if ($input.audience == "plan_admins") {
        db.query user {
          where = $db.user.account_id == $job.account_id && $db.user.role == "admin"
          return = {type: "list"}
          output = ["id"]
        } as $admins

        foreach ($admins) {
          each as $ad {
            array.push $candidate_ids {
              value = $ad.id
            }
          }
        }

        db.query account_owner {
          where = $db.account_owner.account_id == $job.account_id
          return = {type: "single"}
          output = ["user_id"]
        } as $owner

        var $owner_uid {
          value = $owner|get:"user_id":0
        }

        conditional {
          if ($owner_uid > 0) {
            array.push $candidate_ids {
              value = $owner_uid
            }
          }
        }
      }
    }

    // ── a team: its members at this moment (TEAM-1 story 03) ─────────────────
    var $is_team {
      value = ("/^team:/"|regex_matches:$input.audience)
    }

    var $team_key {
      value = $input.audience|replace:"team:":""
    }

    var $team_id {
      value = 0
    }

    var $team_usable {
      value = false
    }

    var $team_member_count {
      value = 0
    }

    conditional {
      if ($is_team) {
        db.query team {
          where = $db.team.account_id == $job.account_id && $db.team.key == $team_key
          return = {type: "single"}
        } as $team_row

        var $found_team_id {
          value = (($team_row|get:"id":0) ?? 0)
        }

        var $found_archived {
          value = (($team_row|get:"archived":false) ?? false)
        }

        var $usable_here {
          value = ($found_team_id > 0) && ($found_archived != true)
        }

        var.update $team_usable {
          value = $usable_here
        }

        conditional {
          if ($usable_here) {
            var.update $team_id {
              value = $found_team_id
            }

            db.query team_member {
              where = $db.team_member.team_id == $found_team_id && $db.team_member.account_id == $job.account_id
              sort = {team_member.id: "asc"}
              return = {type: "list"}
              output = ["user_id"]
            } as $team_members

            foreach ($team_members) {
              each as $tm {
                array.push $candidate_ids {
                  value = $tm.user_id
                }
              }
            }

            var.update $team_member_count {
              value = $team_members|count
            }
          }
        }
      }
    }

    // Tenancy: only users of the job's own account survive, whatever a link points at.
    db.query user {
      where = $db.user.id in $candidate_ids && $db.user.account_id == $job.account_id
      sort = {id: "asc"}
      return = {type: "list"}
      output = ["id"]
    } as $allowed

    var $people {
      value = []
    }

    foreach ($allowed) {
      each as $u {
        array.push $people {
          value = $u.id
        }
      }
    }
  }

  // target_missing: the audience is the next/previous step and this job has none (first / last stage).
  // team_id / team_usable / team_member_count: set only for a team audience (story 03), for the trace and support.
  response = {target_missing: $target_missing, people: $people, stage_key: $task.stage_key, target_stage_key: $want_stage, account_id: $job.account_id, is_team: $is_team, team_key: $team_key, team_id: $team_id, team_usable: $team_usable, team_member_count: $team_member_count}
}

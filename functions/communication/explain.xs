// COMM-1 story 09 - "Why didn't [person] get a message about [job / step]?" The ONE lookup, used by the Why not?
// screen (Health) and by the read-only AI tool comm_trace. It reads notification_trace (every decision the matcher
// and the worker made, including the decision to do nothing) and puts each line in plain words from the reason
// catalog: the reason code, who can fix it, and the fix. Newest first, at most 200 lines. Read-only.
// Every query is scoped by the account on the SERVER: the caller says which account, never the browser's data.
// Carries ids and reason codes only: no message text, no address, no name (T-COMM-09-7).
// A person or a job (or a step) must be given; from_ms / to_ms (epoch ms) optionally narrow the time range.
// Nothing at all recorded -> empty: true with the "no event was recorded" answer.
// PERSON + JOB (Opus review): the decisive "nobody was told" lines (R-01, R-02, R-03, R-04, R-12, R-13, R-14) are
// written with NO recipient (0), because nobody was picked. So when a person is given together with a job or a
// step, those recipient-0 lines of that job / step are included too; otherwise "why didn't Pat hear about job 12?"
// would miss the real reason and wrongly say nothing was recorded. A person alone (no job or step) shows only
// that person's own lines, and its empty answer says so instead of pointing at a step.
function "communication/explain" {
  input {
    int account_id filters=min:1
    int user_id?
    int work_item_id?
    int work_task_id?
    text stage_key?
    int from_ms?
    int to_ms?
    int viewer_user_id?
    text correlation_id?
  }

  stack {
    var $has_user {
      value = ($input.user_id > 0)
    }

    var $has_job {
      value = ($input.work_item_id > 0)
    }

    var $has_task {
      value = ($input.work_task_id > 0)
    }

    var $has_stage {
      value = ($input.stage_key != "")
    }

    var $has_scope {
      value = $has_job || $has_task
    }

    var $has_range {
      value = ($input.from_ms > 0) || ($input.to_ms > 0)
    }

    var $need_msg {
      value = "Enter a person, or a job or step, to look up."
    }

    precondition ($has_user || $has_job || $has_task) {
      error_type = "inputerror"
      error = $need_msg
    }

    var $from_ms {
      value = $input.from_ms
    }

    var $to_open {
      value = ($input.to_ms == 0)|to_int
    }

    var $to_ms {
      value = $input.to_ms + ($to_open * 9999999999999)
    }

    var $cap {
      value = 200
    }

    db.query notification_trace {
      where = $db.notification_trace.account_id == $input.account_id && ($has_user == false || $db.notification_trace.recipient_user_id == $input.user_id || ($has_scope && $db.notification_trace.recipient_user_id == 0)) && ($has_job == false || $db.notification_trace.work_item_id == $input.work_item_id) && ($has_task == false || $db.notification_trace.work_task_id == $input.work_task_id) && ($has_stage == false || $db.notification_trace.stage_key == $input.stage_key) && $db.notification_trace.created_at >= $from_ms && $db.notification_trace.created_at <= $to_ms
      sort = {notification_trace.id: "desc"}
      return = {type: "list"}
    } as $rows

    function.run "communication/reason_catalog" {
      input = {}
    } as $cat

    var $unknown {
      value = {plain: "Unknown reason.", who: "", fix: ""}
    }

    var $lines {
      value = []
    }

    foreach ($rows) {
      each as $r {
        var $reason_key {
          value = $r.reason ?? ""
        }

        var $entry {
          value = (($cat.catalog|get:$reason_key:null) ?? $unknown)
        }

        var $detail {
          value = $r.detail ?? ""
        }

        var $has_detail {
          value = ($detail != "")
        }

        var $plain {
          value = $has_detail ? ($entry.plain ~ " (" ~ $detail ~ ")") : $entry.plain
        }

        conditional {
          if (($lines|count) < $cap) {
            array.push $lines {
              value = {}|set:"id":$r.id|set:"at":$r.created_at|set:"reason":$reason_key|set:"plain":$plain|set:"who":$entry.who|set:"fix":$entry.fix|set:"notification_id":$r.notification_id|set:"work_item_id":$r.work_item_id|set:"work_task_id":$r.work_task_id|set:"stage_key":$r.stage_key|set:"rule_key":$r.rule_key|set:"trigger":$r.trigger|set:"recipient_user_id":$r.recipient_user_id
            }
          }
        }
      }
    }

    var $total {
      value = $rows|count
    }

    var $shown {
      value = $lines|count
    }

    var $empty {
      value = ($shown == 0)
    }

    var $none_msg {
      value = "No event was recorded for this step. Check Execution, then Health for a failed event."
    }

    var $none_person_msg {
      value = "Nothing was recorded for this person in that time. Add the job or step to see decisions where nobody was picked."
    }

    // Two plain ternaries, never a nested one (a nested ternary comes back null, CLAUDE.md).
    var $msg_pick {
      value = $has_scope ? $none_msg : $none_person_msg
    }

    var $empty_text {
      value = $empty ? $msg_pick : ""
    }

    var $was_truncated {
      value = ($total > $shown)
    }

    // TEAM-1 story 04: when a person is given, the active teams they are in now, so support can see at once whether
    // a rule naming a team should have reached them. Labels only, scoped by account.
    var $person_teams {
      value = []
    }

    conditional {
      if ($has_user) {
        db.query team_member {
          where = $db.team_member.account_id == $input.account_id && $db.team_member.user_id == $input.user_id
          return = {type: "list"}
          output = ["team_id"]
        } as $memberships

        var $team_ids {
          value = [-1]
        }

        foreach ($memberships) {
          each as $ms {
            array.push $team_ids {
              value = $ms.team_id
            }
          }
        }

        db.query team {
          where = $db.team.account_id == $input.account_id && $db.team.id in $team_ids
          sort = {team.id: "asc"}
          return = {type: "list"}
          output = ["label", "archived"]
        } as $person_team_rows

        foreach ($person_team_rows) {
          each as $pt {
            conditional {
              if ($pt.archived != true) {
                array.push $person_teams {
                  value = $pt.label
                }
              }
            }
          }
        }
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "explain.run"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.viewer_user_id
        account_id    : $input.account_id
        entity_type   : "account"
        entity_id     : $input.account_id
        correlation_id: $input.correlation_id
        message       : "A support lookup was run."
        metadata      : {has_person: $has_user, has_job: $has_job, has_step: $has_task, has_range: $has_range, lines: $shown}
      }
    } as $_logged
  }

  response = {count: $shown, total: $total, truncated: $was_truncated, empty: $empty, empty_text: $empty_text, lines: $lines, has_person: $has_user, person_teams: $person_teams}
}

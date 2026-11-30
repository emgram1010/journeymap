// COMM-1 story 05 - THE ONLY MATCHER. One event in; zero or more notifications out; a trace line for every
// decision, including the decision to do nothing (that line is what answers "why didn't I get told?").
// It SENDS nothing: pipes do (stories 06, 07). Inputs are ids only.
//
//   source_kind "log"       source_id = activity_log id     (from log/record_task_event, after commit)
//   source_kind "exception" source_id = work_item_exception (from endpoint 610, after commit)
//   source_kind "timer"     source_id = work_task id, timer_trigger = step.not_started_by_due or
//                           step.running_long (the worker finds these, story 08). trigger_event_id is
//                           "due:<task>" / "long:<task>", so the unique index stops repeats across runs.
//
// Order of decisions (first that applies ends it, with its trace line):
//   not a trigger event (started, unblocked, note)  -> nothing, no trace (it is not a decision)
//   communication off for the account               -> R-01
//   job not on a live day                           -> R-13
//   no push rule in the PINNED version              -> R-02 / R-03 / R-04 (an FYI rule is traced R-04 per rule)
//   per push rule: audience -> people -> minus the actor; nobody -> fallback (R-05); only the actor -> R-12;
//                  no next/previous step on this job -> R-14
//   per recipient: communication/open_notification (matched, or R-08 when already notified)
// Every "nothing sent" line goes through communication/write_trace, so running again never duplicates it.
// Rules come ONLY from communication/rules_for_version (the frozen version), never the draft.
function "communication/match_event" {
  input {
    text source_kind
    int source_id filters=min:1
    text timer_trigger?
    text correlation_id?
  }

  stack {
    // A bare number inside a multi-line object literal turns into null (CLAUDE.md), so every 0 written to a
    // row comes from this variable.
    var $zero {
      value = 0
    }

    var $trigger {
      value = ""
    }

    var $task_id {
      value = 0
    }

    var $actor_id {
      value = 0
    }

    var $reason_code {
      value = ""
    }

    var $event_ref {
      value = ""
    }

    var $live_from_log {
      value = -1
    }

    conditional {
      if ($input.source_kind == "log") {
        db.get activity_log {
          field_name = "id"
          field_value = $input.source_id
        } as $log_row

        precondition ($log_row != null) {
          error_type = "notfound"
          error = "Event not found"
        }

        var $log_event_type {
          value = $log_row.event_type ?? ""
        }

        // A map lookup, not a nested ternary (CLAUDE.md: a nested ternary can come back null). A variable key
        // ignores |get's default, so the strict ?? turns a miss into "".
        var $trigger_map {
          value = {}|set:"k:blocked":"step.blocked"|set:"k:completed":"step.completed"|set:"k:skipped":"step.skipped"|set:"k:reopened":"step.reopened"
        }

        var $trigger_key {
          value = "k:" ~ $log_event_type
        }

        var.update $trigger {
          value = ($trigger_map|get:$trigger_key:null) ?? ""
        }

        var.update $task_id {
          value = $log_row.work_task_id
        }

        var.update $actor_id {
          value = $log_row.performer_user_id ?? 0
        }

        var.update $reason_code {
          value = $log_row.reason_code ?? ""
        }

        var.update $event_ref {
          value = "log:" ~ ($input.source_id|to_text)
        }

        var $log_pub {
          value = $log_row.plan_publication_id ?? 0
        }

        var.update $live_from_log {
          value = ($log_pub > 0)|to_int
        }
      }

      elseif ($input.source_kind == "exception") {
        db.get work_item_exception {
          field_name = "id"
          field_value = $input.source_id
        } as $exc_row

        precondition ($exc_row != null) {
          error_type = "notfound"
          error = "Exception not found"
        }

        var.update $trigger {
          value = "exception.raised"
        }

        var.update $task_id {
          value = $exc_row.parent_work_task_id
        }

        var.update $actor_id {
          value = $exc_row.created_by ?? 0
        }

        var.update $reason_code {
          value = $exc_row.reason_code ?? ""
        }

        var.update $event_ref {
          value = "exc:" ~ ($input.source_id|to_text)
        }
      }

      elseif ($input.source_kind == "timer") {
        var $timer_ok {
          value = ($input.timer_trigger == "step.not_started_by_due" || $input.timer_trigger == "step.running_long")
        }

        precondition ($timer_ok) {
          error_type = "inputerror"
          error = "Unknown timer trigger"
        }

        var.update $trigger {
          value = $input.timer_trigger
        }

        var.update $task_id {
          value = $input.source_id
        }

        var $timer_prefix {
          value = ($input.timer_trigger == "step.not_started_by_due") ? "due:" : "long:"
        }

        var.update $event_ref {
          value = $timer_prefix ~ ($input.source_id|to_text)
        }
      }
    }

    var $is_trigger {
      value = ($trigger != "")
    }

    var $outcome {
      value = $is_trigger ? "" : "not_a_trigger"
    }

    var $opened_count {
      value = 0
    }

    var $account_id {
      value = 0
    }

    // Everything below only runs for a real trigger. Each stage sets $outcome when it ends the decision.
    conditional {
      if ($is_trigger) {
        db.get work_task {
          field_name = "id"
          field_value = $task_id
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

        var.update $account_id {
          value = $job.account_id
        }

        function.run "communication/policy_for" {
          input = {account_id: $job.account_id}
        } as $policy

        // R-01: off. Decided before anything else is read.
        conditional {
          if ($policy.enabled == false) {
            var.update $outcome {
              value = "R-01"
            }

            function.run "communication/write_trace" {
              input = {
                account_id       : $job.account_id
                trigger_event_id : $event_ref
                trigger          : $trigger
                work_item_id     : $job.id
                work_task_id     : $task.id
                stage_key        : $task.stage_key
                rule_key         : ""
                recipient_user_id: $zero
                reason           : "R-01"
                notification_id  : $zero
                detail           : ""
              }
            } as $_t_off
          }
        }

        // R-13: never published to live. A step event says so itself; otherwise the step must sit on a
        // scheduled slot of a timeline that has a publication.
        var $live {
          value = ($live_from_log == 1)
        }

        conditional {
          if ($outcome == "" && $live_from_log == -1) {
            db.query planner_task_work_task {
              where = $db.planner_task_work_task.work_task_id == $task.id
              return = {type: "list"}
            } as $live_links

            var $live_slot_ids {
              value = [-1]
            }

            foreach ($live_links) {
              each as $ll {
                array.push $live_slot_ids {
                  value = $ll.planner_task_id
                }
              }
            }

            db.query planner_task {
              where = $db.planner_task.id in $live_slot_ids
              return = {type: "list"}
              output = ["id", "timeline_id"]
            } as $live_slots

            var $live_tl_ids {
              value = [-1]
            }

            foreach ($live_slots) {
              each as $ls {
                array.push $live_tl_ids {
                  value = $ls.timeline_id
                }
              }
            }

            db.query plan_publication {
              where = $db.plan_publication.timeline_id in $live_tl_ids
              return = {type: "count"}
            } as $pub_count

            var.update $live {
              value = ($pub_count > 0)
            }
          }
        }

        conditional {
          if ($outcome == "" && $live == false) {
            var.update $outcome {
              value = "R-13"
            }

            function.run "communication/write_trace" {
              input = {
                account_id       : $job.account_id
                trigger_event_id : $event_ref
                trigger          : $trigger
                work_item_id     : $job.id
                work_task_id     : $task.id
                stage_key        : $task.stage_key
                rule_key         : ""
                recipient_user_id: $zero
                reason           : "R-13"
                notification_id  : $zero
                detail           : ""
              }
            } as $_t_notlive
          }
        }

        // The rules: the pinned version's, and (only to tell R-02 from R-03) the map's newest version's.
        var $pinned_rules {
          value = []
        }

        var $newer_rules {
          value = []
        }

        var $version_id {
          value = $job.journey_map_version_id ?? 0
        }

        conditional {
          if ($outcome == "" && $version_id > 0) {
            function.run "communication/rules_for_version" {
              input = {journey_map_version_id: $version_id}
            } as $pinned

            var.update $pinned_rules {
              value = $pinned.rules
            }

            db.query journey_map_version {
              where = $db.journey_map_version.journey_map_id == $pinned.journey_map_id
              sort = {id: "desc"}
              return = {type: "list"}
              output = ["id"]
            } as $map_versions

            var $first_version {
              value = $map_versions|first
            }

            var $newest_id {
              value = $first_version|get:"id":0
            }

            conditional {
              if ($newest_id > 0 && $newest_id != $version_id) {
                function.run "communication/rules_for_version" {
                  input = {journey_map_version_id: $newest_id}
                } as $newest

                var.update $newer_rules {
                  value = $newest.rules
                }
              }
            }
          }
        }

        var $selected {
          value = {push: [], fyi: [], reason: ""}
        }

        conditional {
          if ($outcome == "") {
            function.run "communication/select_rules" {
              input = {
                rules      : $pinned_rules
                newer_rules: $newer_rules
                stage_key  : $task.stage_key
                trigger    : $trigger
                reason_code: $reason_code
              }
            } as $sel

            var.update $selected {
              value = $sel
            }
          }
        }

        // FYI rules: one R-04 trace line each (the report row). Never a notification.
        foreach ($selected.fyi) {
          each as $fr {
            function.run "communication/write_trace" {
              input = {
                account_id       : $job.account_id
                trigger_event_id : $event_ref
                trigger          : $trigger
                work_item_id     : $job.id
                work_task_id     : $task.id
                stage_key        : $task.stage_key
                rule_key         : $fr.rule_key
                recipient_user_id: $zero
                reason           : "R-04"
                notification_id  : $zero
                detail           : "fyi"
              }
            } as $_t_fyi
          }
        }

        var $push_count {
          value = $selected.push|count
        }

        var $no_push_reason {
          value = $selected.reason ?? ""
        }

        // R-02 / R-03 when nothing at all covered it (R-04 already traced per FYI rule above).
        conditional {
          if ($outcome == "" && $push_count == 0 && $no_push_reason != "" && $no_push_reason != "R-04") {
            function.run "communication/write_trace" {
              input = {
                account_id       : $job.account_id
                trigger_event_id : $event_ref
                trigger          : $trigger
                work_item_id     : $job.id
                work_task_id     : $task.id
                stage_key        : $task.stage_key
                rule_key         : ""
                recipient_user_id: $zero
                reason           : $no_push_reason
                notification_id  : $zero
                detail           : ""
              }
            } as $_t_none
          }
        }

        conditional {
          if ($outcome == "" && $push_count == 0) {
            var.update $outcome {
              value = $no_push_reason
            }
          }
        }

        conditional {
          if ($outcome == "" && $push_count > 0) {
            var.update $outcome {
              value = "matched"
            }
          }
        }

        var $opened_at {
          value = now|to_int
        }

        // Per push rule: who, then one notification each.
        foreach ($selected.push) {
          each as $pr {
            function.run "communication/resolve_audience" {
              input = {work_task_id: $task.id, audience: $pr.audience}
            } as $aud

            function.run "communication/pick_recipients" {
              input = {people: $aud.people, actor_user_id: $actor_id, fallback_user_id: $policy.fallback_user_id, no_target: $aud.target_missing}
            } as $picked

            // Folded into arithmetic, not a nested ternary (review fix): today unless now / this_week.
            var $pr_is_now {
              value = ($pr.urgency == "now")|to_int
            }

            var $pr_is_week {
              value = ($pr.urgency == "this_week")|to_int
            }

            var $pr_minutes {
              value = $policy.limit_today_minutes + ($pr_is_now * ($policy.limit_now_minutes - $policy.limit_today_minutes)) + ($pr_is_week * ($policy.limit_week_minutes - $policy.limit_today_minutes))
            }

            var $pr_deadline {
              value = $opened_at + ($pr_minutes * 60000)
            }

            var $pr_trace_reason {
              value = ($picked.reason == "R-05") ? "R-05" : "matched"
            }

            // Decisions with nobody told, one trace line each: R-12 (only the actor), R-14 (no next/previous
            // step on this job), R-05 with no fallback person set.
            foreach ($picked.notes) {
              each as $note {
                function.run "communication/write_trace" {
                  input = {
                    account_id       : $job.account_id
                    trigger_event_id : $event_ref
                    trigger          : $trigger
                    work_item_id     : $job.id
                    work_task_id     : $task.id
                    stage_key        : $task.stage_key
                    rule_key         : $pr.rule_key
                    recipient_user_id: $zero
                    reason           : $note.reason
                    notification_id  : $zero
                    detail           : $note.detail
                  }
                } as $_t_self
              }
            }

            foreach ($picked.recipients) {
              each as $rc {
                function.run "communication/open_notification" {
                  input = {
                    account_id            : $job.account_id
                    work_item_id          : $job.id
                    work_task_id          : $task.id
                    stage_key             : $task.stage_key
                    journey_map_version_id: $version_id
                    rule_key              : $pr.rule_key
                    trigger               : $trigger
                    trigger_event_id      : $event_ref
                    recipient_user_id     : $rc.user_id
                    no_owner              : $rc.no_owner
                    actor_user_id         : $actor_id
                    expected_action       : $pr.expected_action
                    urgency               : $pr.urgency
                    topic                 : $pr.topic
                    message               : $pr.message
                    deadline_at           : $pr_deadline
                    trace_reason          : $pr_trace_reason
                    correlation_id        : $input.correlation_id
                  }
                } as $opened

                var.update $opened_count {
                  value = $opened_count + ($opened.opened|to_int)
                }
              }
            }
          }
        }

        var $made {
          value = ($opened_count > 0)
        }

        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : ($made ? "match.made" : "match.none")
            outcome       : "success"
            severity      : "info"
            user_id       : $actor_id
            account_id    : $job.account_id
            entity_type   : "work_task"
            entity_id     : $task.id
            correlation_id: $input.correlation_id
            message       : "Event matched."
            metadata      : {trigger: $trigger, trigger_event_id: $event_ref, outcome: $outcome, opened: $opened_count}
          }
        } as $_match_logged
      }
    }
  }

  response = {trigger: $trigger, trigger_event_id: $event_ref, outcome: $outcome, opened: $opened_count, account_id: $account_id}
}

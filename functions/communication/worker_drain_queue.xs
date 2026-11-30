// COMM-1 story 08 (D-10) - worker part: every recorded step event waits in comm_match_queue (written in the
// same transaction as the event). For each row, oldest first: close the notices that event answers
// (close_for_event), THEN match it to rules (match_event), then delete the row. A failure leaves the row with
// attempts + 1 for the next run (E-COMM-040); at 5 attempts it stops being retried and one gave_up event is
// written for the Health page. Matching and closing are both safe to repeat (unique index, write_trace, closed
// notices are not open), so a row processed twice by overlapping runs does no harm.
// ORDER PER STEP: when one event of a step fails, the later events of the SAME step wait for the next run, so an
// "unblocked" is never processed before the "blocked" it answers (Opus review). At most 200 rows per run, so a
// run after an outage stays short; the rest wait a minute.
// Exceptions get the same safety: an exception from the last HOUR with no trace line (the matcher always writes
// one) is matched again; after an hour it is no longer retried, so a broken one cannot log forever.
function "communication/worker_drain_queue" {
  input {
    text correlation_id?
  }

  stack {
    var $max_attempts {
      value = 5
    }

    var $zero {
      value = 0
    }

    db.query comm_match_queue {
      where = $db.comm_match_queue.attempts < $max_attempts
      sort = {id: "asc"}
      return = {type: "list"}
    } as $rows

    var $matched {
      value = 0
    }

    var $per_run {
      value = 200
    }

    var $seen {
      value = 0
    }

    var $held_tasks {
      value = {}
    }

    var $failed {
      value = 0
    }

    foreach ($rows) {
      each as $q {
        var $ok {
          value = false
        }

        var $task_key {
          value = "t:" ~ ($q.work_task_id|to_text)
        }

        var $task_held {
          value = ($held_tasks|get:$task_key:null) ?? false
        }

        var $take {
          value = ($seen < $per_run) && ($task_held == false)
        }

        var.update $seen {
          value = $seen + 1
        }

        conditional {
          if ($take) {
        try_catch {
          try {
            group {
              stack {
                function.run "communication/close_for_event" {
                  input = {activity_log_id: $q.activity_log_id, correlation_id: $input.correlation_id}
                } as $_closed

                function.run "communication/match_event" {
                  input = {source_kind: "log", source_id: $q.activity_log_id, timer_trigger: "", correlation_id: $input.correlation_id}
                } as $_matched

                db.del comm_match_queue {
                  field_name = "id"
                  field_value = $q.id
                }

                var.update $ok {
                  value = true
                }
              }
            }
          }

          catch {
            var.update $ok {
              value = false
            }
          }
        }
          }
        }

        var $row_failed {
          value = $take && ($ok == false)
        }

        conditional {
          if ($row_failed) {
            var.update $held_tasks {
              value = $held_tasks|set:$task_key:true
            }
          }
        }

        var.update $matched {
          value = $matched + ($ok|to_int)
        }

        var.update $failed {
          value = $failed + ($row_failed|to_int)
        }

        var $next_attempts {
          value = ($q.attempts ?? 0) + 1
        }

        var $gave_up {
          value = $row_failed && ($next_attempts >= $max_attempts)
        }

        conditional {
          if ($row_failed) {
            // Another run may have removed this row already: never let that fail the whole part.
            try_catch {
              try {
                group {
                  stack {
                    db.patch comm_match_queue {
                      field_name = "id"
                      field_value = $q.id
                      data = {attempts: $next_attempts}
                    } as $_bumped
                  }
                }
              }

              catch {
                var.update $ok {
                  value = false
                }
              }
            }

            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : "match.failed"
                outcome       : "failure"
                severity      : "error"
                user_id       : $zero
                account_id    : $q.account_id
                entity_type   : "work_task"
                entity_id     : $q.work_task_id
                correlation_id: $input.correlation_id
                error_code    : "E-COMM-040"
                message       : "Matching a queued event failed; it stays queued for the next run."
                metadata      : {activity_log_id: $q.activity_log_id, attempts: $next_attempts}
              }
            } as $_failed_logged
          }
        }

        conditional {
          if ($gave_up) {
            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : "match.gave_up"
                outcome       : "failure"
                severity      : "error"
                user_id       : $zero
                account_id    : $q.account_id
                entity_type   : "work_task"
                entity_id     : $q.work_task_id
                correlation_id: $input.correlation_id
                error_code    : "E-COMM-040"
                message       : "A queued event failed to match 5 times and is no longer retried."
                metadata      : {activity_log_id: $q.activity_log_id}
              }
            } as $_gave_up_logged
          }
        }
      }
    }

    // ── exceptions with no decision recorded: match again ────────────────────
    var $now_ms {
      value = now|to_int
    }

    var $exc_cutoff {
      value = $now_ms - 3600000
    }

    db.query work_item_exception {
      where = $db.work_item_exception.created_at >= $exc_cutoff
      sort = {id: "asc"}
      return = {type: "list"}
      output = ["id"]
    } as $recent_exceptions

    var $exceptions_rematched {
      value = 0
    }

    foreach ($recent_exceptions) {
      each as $e {
        var $exc_ref {
          value = "exc:" ~ ($e.id|to_text)
        }

        db.query notification_trace {
          where = $db.notification_trace.trigger_event_id == $exc_ref
          return = {type: "count"}
        } as $trace_count

        var $never_matched {
          value = ($trace_count == 0)
        }

        conditional {
          if ($never_matched) {
            try_catch {
              try {
                group {
                  stack {
                    function.run "communication/match_event" {
                      input = {source_kind: "exception", source_id: $e.id, timer_trigger: "", correlation_id: $input.correlation_id}
                    } as $_exc_matched
                  }
                }
              }

              catch {
                function.run "ops/log_event" {
                  input = {
                    feature       : "comm"
                    step          : "match.failed"
                    outcome       : "failure"
                    severity      : "error"
                    entity_type   : "work_item_exception"
                    entity_id     : $e.id
                    correlation_id: $input.correlation_id
                    error_code    : "E-COMM-040"
                    message       : "Matching an exception failed; the next run tries again."
                  }
                } as $_exc_failed
              }
            }
          }
        }

        var.update $exceptions_rematched {
          value = $exceptions_rematched + ($never_matched|to_int)
        }
      }
    }
  }

  response = {matched: $matched, failed: $failed, exceptions_rematched: $exceptions_rematched}
}

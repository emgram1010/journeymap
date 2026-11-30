// COMM-1 story 08 - THE communication worker, run by the scheduled task comm_worker. Each part runs inside its
// own try_catch, so one failing part never stops the others (E-COMM-041 names the part that failed):
//   1. drain the match queue (close old notices, match new ones) and re-match unmatched exceptions
//   2. escalate notices past their deadline
//   3. expire notices whose job closed
// Every run writes ONE heartbeat event with the counts and the parts that failed; the Health page (story 09)
// says "Communication worker stopped" when no heartbeat has been seen for 10 minutes.
// Outside-pipe retries and quiet-hours release join here with the first outside pipe (story 07).
function "communication/worker_run" {
  input {
  }

  stack {
    // `now` inside a larger expression is the magic "now" token, not a number (CLAUDE.md): take it into a var first.
    var $start_ms {
      value = now|to_int
    }

    var $run_id {
      value = "worker-" ~ ($start_ms|to_text)
    }

    var $failed_parts {
      value = []
    }

    var $drain {
      value = {matched: 0, failed: 0, exceptions_rematched: 0}
    }

    var $esc {
      value = {escalated: 0, nobody_acted: 0}
    }

    var $exp {
      value = {expired: 0}
    }

    var $retry {
      value = {retried: 0, gave_up: 0}
    }

    try_catch {
      try {
        group {
          stack {
            function.run "communication/worker_drain_queue" {
              input = {correlation_id: $run_id}
            } as $drain_out

            var.update $drain {
              value = $drain_out
            }
          }
        }
      }

      catch {
        array.push $failed_parts {
          value = "drain_queue"
        }
      }
    }

    try_catch {
      try {
        group {
          stack {
            function.run "communication/worker_escalate" {
              input = {correlation_id: $run_id}
            } as $esc_out

            var.update $esc {
              value = $esc_out
            }
          }
        }
      }

      catch {
        array.push $failed_parts {
          value = "escalate"
        }
      }
    }

    try_catch {
      try {
        group {
          stack {
            function.run "communication/worker_expire" {
              input = {correlation_id: $run_id}
            } as $exp_out

            var.update $exp {
              value = $exp_out
            }
          }
        }
      }

      catch {
        array.push $failed_parts {
          value = "expire"
        }
      }
    }

    // Story 07: outside sends that failed are tried again after 1, 5 and 15 minutes, then marked gave up.
    try_catch {
      try {
        group {
          stack {
            function.run "communication/worker_retry_sends" {
              input = {correlation_id: $run_id}
            } as $retry_out

            var.update $retry {
              value = $retry_out
            }
          }
        }
      }

      catch {
        array.push $failed_parts {
          value = "retry_sends"
        }
      }
    }

    var $failed_count {
      value = $failed_parts|count
    }

    var $any_failed {
      value = ($failed_count > 0)
    }

    conditional {
      if ($any_failed) {
        var $parts_text {
          value = $failed_parts|join:", "
        }

        var $part_msg {
          value = "A communication worker part failed: " ~ $parts_text ~ "."
        }

        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "worker.part_failed"
            outcome       : "failure"
            severity      : "error"
            correlation_id: $run_id
            error_code    : "E-COMM-041"
            message       : $part_msg
            metadata      : {parts: $failed_parts}
          }
        } as $_part_logged
      }
    }

    var $heartbeat_outcome {
      value = $any_failed ? "failure" : "success"
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "worker.heartbeat"
        outcome       : $heartbeat_outcome
        severity      : "info"
        correlation_id: $run_id
        message       : "Communication worker ran."
        metadata      : {matched: $drain.matched, match_failed: $drain.failed, exceptions_rematched: $drain.exceptions_rematched, escalated: $esc.escalated, nobody_acted: $esc.nobody_acted, expired: $exp.expired, retried: $retry.retried, gave_up: $retry.gave_up, failed_parts: $failed_parts}
      }
    } as $_heartbeat
  }

  response = {run_id: $run_id, drain: $drain, escalate: $esc, expire: $exp, retry: $retry, failed_parts: $failed_parts}
}

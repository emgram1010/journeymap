// DASH-1 (US-DASH-1-03) — Everything the Dashboard page needs, in one
// read: every step and every published card of the account's jobs, plus
// the names to show beside them.
//
// READ-ONLY. Nothing is written except this endpoint's own events.
//
// IT RETURNS ROWS, NOT TOTALS. The adding-up (status counts, the process
// and plan gaps, per-stage rows, the two goals, the tweak signal) is done
// once, in `webapp/protype-2/src/dashboard/dashboardModel.ts`, which is
// unit-tested. A second copy of that arithmetic here would be a twin that
// could drift, so there is none. What only the server can do is done
// here: tenancy, the filters, the date range, and each step's own numbers
// through `variance/steps_for_jobs`, the same rule the per-job report
// uses.
//
// DATES ARE TEXT, NOT `date`: an omitted optional date input does not
// exist at all on a GET (CLAUDE.md). The range is whole UTC days, the
// same clock the per-job report uses for planned starts. No dates given
// means the last 30 days.
//
// WHICH JOBS: the account's jobs that are not cancelled and sit in a plan
// that is not archived, narrowed by the optional plan and work-type
// filters. `status_now` counts EVERY step of those jobs by its status
// right now. `steps` and `cards` cover only jobs with at least one
// touched step (anything other than not started); an untouched job has
// nothing to compare yet. A step counts "in range" by when it was
// finished (`in_range` on the row).
//
// TENANCY: a plan id from another account is refused (E-DASH-003). A
// work-type id is never looked up on its own: it only narrows this
// account's own jobs, so an unknown or foreign id simply matches nothing.
query "dashboard/summary" verb=GET {
  api_group = "planner"
  auth = "user"

  input {
    text date_from? filters=trim
    text date_to? filters=trim
    int workspace_id?
    int journey_map_id?
    text correlation_id? filters=trim
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    var $now_ms {
      value = now|to_int
    }

    // Multi-line object literals take numbers from variables only (CLAUDE.md).
    var $zero {
      value = 0
    }

    var $day_ms {
      value = 86400000
    }

    var $thirty_days_ms {
      value = 2592000000
    }

    // 366 days.
    var $max_span_ms {
      value = 31622400000
    }

    // ── The date range ───────────────────────────────────────────────────
    var $has_from {
      value = ($input.date_from != "")
    }

    var $has_to {
      value = ($input.date_to != "")
    }

    var $date_re {
      value = "/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/"
    }

    var $from_shape {
      value = $date_re|regex_matches:$input.date_from
    }

    var $to_shape {
      value = $date_re|regex_matches:$input.date_to
    }

    var $shape_ok {
      value = (($has_from == false || $from_shape == true) && ($has_to == false || $to_shape == true))
    }

    // A placeholder keeps the parse below from ever seeing junk; the
    // request is refused further down when the shape was wrong.
    var $from_text {
      value = (($has_from == true && $from_shape == true) ? $input.date_from : "2000-01-01")
    }

    var $to_text {
      value = (($has_to == true && $to_shape == true) ? $input.date_to : "2000-01-01")
    }

    var $from_parsed {
      value = (($from_text ~ " 00:00:00")|parse_timestamp:"Y-m-d H:i:s":"UTC")|to_int
    }

    var $to_parsed {
      value = (($to_text ~ " 00:00:00")|parse_timestamp:"Y-m-d H:i:s":"UTC")|to_int
    }

    // The end date is inclusive: up to its last millisecond.
    var $to_day_end {
      value = $to_parsed + $day_ms - 1
    }

    var $to_ms {
      value = ($has_to ? $to_day_end : $now_ms)
    }

    var $default_from {
      value = $to_ms - $thirty_days_ms
    }

    var $from_ms {
      value = ($has_from ? $from_parsed : $default_from)
    }

    var $span_ms {
      value = $to_ms - $from_ms
    }

    // ── The filters ──────────────────────────────────────────────────────
    var $has_ws {
      value = ($input.workspace_id != 0)
    }

    var $has_map {
      value = ($input.journey_map_id != 0)
    }

    db.get planner_workspace {
      field_name = "id"
      field_value = $input.workspace_id
    } as $ws

    var $ws_ok {
      value = (($has_ws == false) || ($ws != null && $ws.account_id == $actor.account_id))
    }

    // ── Refuse a bad request with a friendly message ─────────────────────
    var $reject_code {
      value = ""
    }

    var $reject_msg {
      value = ""
    }

    conditional {
      if ($shape_ok == false) {
        var.update $reject_code {
          value = "E-DASH-004"
        }

        var.update $reject_msg {
          value = "That date doesn't look right. Pick it again. (E-DASH-004)"
        }
      }
    }

    conditional {
      if ($reject_code == "" && $from_ms > $to_ms) {
        var.update $reject_code {
          value = "E-DASH-002"
        }

        var.update $reject_msg {
          value = "The start date must be before the end date. (E-DASH-002)"
        }
      }
    }

    conditional {
      if ($reject_code == "" && $span_ms > $max_span_ms) {
        var.update $reject_code {
          value = "E-DASH-001"
        }

        var.update $reject_msg {
          value = "Choose a range of up to one year. (E-DASH-001)"
        }
      }
    }

    conditional {
      if ($reject_code == "" && $ws_ok == false) {
        var.update $reject_code {
          value = "E-DASH-003"
        }

        var.update $reject_msg {
          value = "We couldn't find that filter option. (E-DASH-003)"
        }
      }
    }

    conditional {
      if ($reject_code != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "DASH-1"
            step          : "rejected_filter"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $actor.user_id
            account_id    : $actor.account_id
            entity_type   : ""
            entity_id     : $zero
            correlation_id: $input.correlation_id
            error_code    : $reject_code
            message       : "Dashboard request refused."
            duration_ms   : $zero
            metadata      : {has_from: $has_from, has_to: $has_to, has_plan: $has_ws, has_work_type: $has_map}
          }
        }
      }
    }

    precondition ($reject_code == "") {
      error_type = "inputerror"
      error = $reject_msg
    }

    // ── Which jobs ───────────────────────────────────────────────────────
    db.query planner_workspace {
      where = $db.planner_workspace.account_id == $actor.account_id && $db.planner_workspace.is_archived == false
      sort = {planner_workspace.id: "asc"}
      return = {type: "list"}
    } as $plans

    var $plan_ids {
      value = [-1]
    }

    var $plans_out {
      value = []
    }

    foreach ($plans) {
      each as $pl {
        array.push $plan_ids {
          value = $pl.id
        }

        array.push $plans_out {
          value = {id: $pl.id, name: $pl.name}
        }
      }
    }

    // The work-type filter is turned into "which versions belong to that
    // map", so it only ever narrows this account's own jobs.
    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id == $input.journey_map_id
      return = {type: "list"}
    } as $map_versions

    var $map_version_ids {
      value = [-1]
    }

    foreach ($map_versions) {
      each as $mv {
        array.push $map_version_ids {
          value = $mv.id
        }
      }
    }

    db.query work_item {
      where = $db.work_item.account_id == $actor.account_id && $db.work_item.status != "cancelled" && ($db.work_item.workspace_id in $plan_ids) && (($has_ws == false) || ($db.work_item.workspace_id == $input.workspace_id)) && (($has_map == false) || ($db.work_item.journey_map_version_id in $map_version_ids))
      sort = {work_item.id: "asc"}
      return = {type: "list"}
    } as $jobs

    var $jobs_out {
      value = []
    }

    foreach ($jobs) {
      each as $j {
        array.push $jobs_out {
          value = {id: $j.id, title: $j.title, status: $j.status, workspace_id: $j.workspace_id}
        }
      }
    }

    // ── Status counts for ALL these jobs' steps, counted in SQL ──────────
    // Measured live (2026-11-26): resolving a step row costs roughly 20 to
    // 40 ms in this engine, so 218 untouched steps took about 9 seconds.
    // Steps nobody has touched are therefore only COUNTED here; the per-step
    // rule below runs just for jobs that have at least one touched step.
    var $job_ids_q {
      value = [-1]
    }

    foreach ($jobs) {
      each as $jq {
        array.push $job_ids_q {
          value = $jq.id
        }
      }
    }

    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids_q && $db.work_task.status == "not_started"
      return = {type: "count"}
    } as $n_not_started

    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids_q && $db.work_task.status == "in_progress"
      return = {type: "count"}
    } as $n_in_progress

    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids_q && $db.work_task.status == "blocked"
      return = {type: "count"}
    } as $n_blocked

    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids_q && $db.work_task.status == "done"
      return = {type: "count"}
    } as $n_done

    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids_q && $db.work_task.status == "skipped"
      return = {type: "count"}
    } as $n_skipped

    var $status_now {
      value = {not_started: $n_not_started, in_progress: $n_in_progress, blocked: $n_blocked, done: $n_done, skipped: $n_skipped}
    }

    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids_q && $db.work_task.status != "not_started"
      return = {type: "list"}
    } as $touched

    // Repeats are harmless: the ids are only used in an `in` clause.
    var $touched_job_ids {
      value = []
    }

    foreach ($touched) {
      each as $tt {
        array.push $touched_job_ids {
          value = $tt.work_item_id
        }
      }
    }

    // ── Each touched job's steps, through the shared rule ────────────────
    var $report {
      value = {steps: [], cards: [], step_count: 0, card_count: 0, outlier_count: 0, warning_count: 0, estimate_failures: 0}
    }

    var $failed {
      value = false
    }

    var $start_ms {
      value = now|to_int
    }

    try_catch {
      try {
        group {
          stack {
            function.run "variance/steps_for_jobs" {
              input = {work_item_ids: $touched_job_ids, range_from_ms: $from_ms, range_to_ms: $to_ms, all_events: false}
            } as $computed

            var.update $report {
              value = $computed
            }
          }
        }
      }

      catch {
        var.update $failed {
          value = true
        }
      }
    }

    var $end_ms {
      value = now|to_int
    }

    var $duration_ms {
      value = $end_ms - $start_ms
    }

    var $job_count {
      value = $jobs|count
    }

    conditional {
      if ($failed == true) {
        function.run "ops/log_event" {
          input = {
            feature       : "DASH-1"
            step          : "compute_dashboard"
            outcome       : "failure"
            severity      : "error"
            user_id       : $actor.user_id
            account_id    : $actor.account_id
            entity_type   : ""
            entity_id     : $zero
            correlation_id: $input.correlation_id
            error_code    : "E-DASH-005"
            message       : "Dashboard could not be computed."
            duration_ms   : $duration_ms
            metadata      : {job_count: $job_count, from_ms: $from_ms, to_ms: $to_ms, workspace_id: $input.workspace_id, journey_map_id: $input.journey_map_id}
          }
        }
      }
    }

    precondition ($failed == false) {
      error_type = "standard"
      error = "We couldn't load the dashboard. Try again. (E-DASH-005)"
    }

    // ── Names for the work types that appear ─────────────────────────────
    var $map_ids {
      value = [-1]
    }

    // Data-quality warnings, counted by code. Every code is seeded so a
    // lookup with a variable key never falls back to a default.
    var $warning_tally {
      value = {}|set:"W-VAR-001":0|set:"W-VAR-002":0|set:"W-VAR-003":0|set:"W-VAR-004":0
    }

    var $existing {
      value = 0
    }

    var $next {
      value = 0
    }

    foreach ($report.steps) {
      each as $st {
        array.push $map_ids {
          value = $st.journey_map_id
        }

        foreach ($st.warnings) {
          each as $w {
            var.update $existing {
              value = ($warning_tally|get:$w:null) ?? 0
            }

            var.update $next {
              value = $existing + 1
            }

            var.update $warning_tally {
              value = $warning_tally|set:$w:$next
            }
          }
        }
      }
    }

    db.query journey_map {
      where = $db.journey_map.id in $map_ids
      sort = {journey_map.id: "asc"}
      return = {type: "list"}
    } as $maps

    var $maps_out {
      value = []
    }

    foreach ($maps) {
      each as $m {
        array.push $maps_out {
          value = {id: $m.id, title: $m.title}
        }
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "DASH-1"
        step          : "compute_dashboard"
        outcome       : "success"
        severity      : "info"
        user_id       : $actor.user_id
        account_id    : $actor.account_id
        entity_type   : ""
        entity_id     : $zero
        correlation_id: $input.correlation_id
        error_code    : ""
        message       : "Dashboard computed."
        duration_ms   : $duration_ms
        metadata      : {job_count: $job_count, step_count: $report.step_count, card_count: $report.card_count, outlier_count: $report.outlier_count, warning_count: $report.warning_count, estimate_failures: $report.estimate_failures, warnings_by_code: $warning_tally}
      }
    }

    var $range_out {
      value = {from_ms: $from_ms, to_ms: $to_ms, now_ms: $now_ms}
    }

    var $filters_out {
      value = {workspace_id: $input.workspace_id, journey_map_id: $input.journey_map_id}
    }
  }

  response = {
    range            : $range_out
    filters          : $filters_out
    status_now       : $status_now
    steps            : $report.steps
    cards            : $report.cards
    jobs             : $jobs_out
    maps             : $maps_out
    plans            : $plans_out
    estimate_failures: $report.estimate_failures
  }
}

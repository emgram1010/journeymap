// DASH-1 (US-DASH-1-03) — THE ONE RULE for a step's numbers, for one job
// or many. `variance/task_report` (the per-job report, endpoint 568 and
// the AI tools) and `dashboard/summary` both read steps through this
// function, so the two can never disagree about a step.
//
// READ-ONLY. Nothing here writes anything.
//
// WHAT A STEP GETS
//   expected   from the job's PINNED version: the cell's minutes, or on a
//              map with an Items row the stage estimate for the stage
//              OWNER (EST-1; baseline when the estimate is incomplete).
//              Same rule the per-job report always had.
//   scheduled  ONLY when the step sits ALONE on a published card. A card's
//              minutes belong to the card (BLK-1): on a card holding
//              several steps they are never copied onto each step. Before
//              this function every step on a 165-minute card was compared
//              against 165 minutes, so "ran unusually long" under-flagged.
//              With no scheduled value the outlier rule falls back to the
//              step's own expected minutes.
//   planned start  same condition as scheduled, and only when `all_events`
//              is true (the per-job report). A step inside a multi-step
//              card has no planned start of its own.
//   actual, gaps, outlier, warnings  from variance/compute_task_variance,
//              unchanged.
//
// WHAT A CARD GETS (`cards`): one row per PUBLISHED card that holds at
// least one of these jobs' steps: the minutes committed at Publish to
// live and the frozen list of step ids. The plan gap is worked out from
// these by the caller, per card.
//
// QUERY COUNT. Everything is loaded in bulk (`in $ids`), except:
//   - one estimate/estimate_job per job that needs an expected time
//     (every job when `all_events` is true; otherwise only jobs with a
//     step finished inside the range). Other jobs' steps come back with
//     `expected_minutes: null` and `expected_known: false`, never a guess.
//   - one activity_log query per step that needs its events (every step
//     when `all_events` is true; otherwise steps that have been touched,
//     minus done steps finished outside the range).
// So the cost follows the work finished in the range, not the size of the
// account.
//
// ENGINE RULES FOLLOWED (CLAUDE.md): every lookup key is prefixed so it is
// never empty; a missing lookup falls back to a default OBJECT through
// `??`, so no field is ever read off a null; values are resolved into a
// row in a first pass and the only branches read the LOOP ITEM or an
// input; multi-line object literals hold variables only.
function "variance/steps_for_jobs" {
  input {
    int[] work_item_ids
    int range_from_ms?
    int range_to_ms?
    bool all_events?
  }

  stack {
    var $nil {
      value = null
    }

    var $zero {
      value = 0
    }

    var $no {
      value = false
    }

    var $empty_text {
      value = ""
    }

    var $empty_list {
      value = []
    }

    var $key {
      value = ""
    }

    var $job_ids {
      value = [-1]
    }

    foreach ($input.work_item_ids) {
      each as $wid {
        array.push $job_ids {
          value = $wid
        }
      }
    }

    db.query work_item {
      where = $db.work_item.id in $job_ids
      sort = {work_item.id: "asc"}
      return = {type: "list"}
    } as $jobs

    var $version_ids {
      value = [-1]
    }

    var $job_by_id {
      value = {}
    }

    foreach ($jobs) {
      each as $j {
        array.push $version_ids {
          value = $j.journey_map_version_id
        }

        var.update $key {
          value = "k:" ~ ($j.id|to_text)
        }

        var.update $job_by_id {
          value = $job_by_id|set:$key:{id: $j.id, journey_map_version_id: $j.journey_map_version_id}
        }
      }
    }

    // ── Pinned versions: cell minutes and stage labels ───────────────────
    db.query journey_map_version {
      where = $db.journey_map_version.id in $version_ids
      return = {type: "list"}
    } as $versions

    var $ver_by_id {
      value = {}
    }

    var $cell_map {
      value = {}
    }

    var $label_map {
      value = {}
    }

    var $vprefix {
      value = ""
    }

    var $v_cells {
      value = []
    }

    var $v_stages {
      value = []
    }

    var $label {
      value = ""
    }

    foreach ($versions) {
      each as $ver {
        var.update $vprefix {
          value = "v" ~ ($ver.id|to_text) ~ "::"
        }

        var.update $key {
          value = "k:" ~ ($ver.id|to_text)
        }

        var.update $ver_by_id {
          value = $ver_by_id|set:$key:{journey_map_id: $ver.journey_map_id, version_no: $ver.version_no}
        }

        var.update $v_cells {
          value = $ver.snapshot.cells ?? []
        }

        var.update $v_stages {
          value = $ver.snapshot.stages ?? []
        }

        foreach ($v_cells) {
          each as $c {
            var.update $key {
              value = $vprefix ~ $c.stage_key ~ "::" ~ $c.lens_key
            }

            var.update $cell_map {
              value = $cell_map|set:$key:$c
            }
          }
        }

        foreach ($v_stages) {
          each as $sg {
            var.update $key {
              value = $vprefix ~ $sg.key
            }

            var.update $label {
              value = $sg.label ?? ""
            }

            var.update $label_map {
              value = $label_map|set:$key:$label
            }
          }
        }
      }
    }

    // ── Steps, and which jobs need an expected time ──────────────────────
    db.query work_task {
      where = $db.work_task.work_item_id in $job_ids
      sort = {work_task.id: "asc"}
      return = {type: "list"}
    } as $tasks

    var $task_ids {
      value = [-1]
    }

    var $active_job {
      value = {}
    }

    foreach ($tasks) {
      each as $t {
        array.push $task_ids {
          value = $t.id
        }

        // A done step with no finish time on its row is treated as inside
        // the range: unknown is loaded, never skipped.
        conditional {
          if ($t.status == "done" && ($t.completed_at == 0 || ($t.completed_at >= $input.range_from_ms && $t.completed_at <= $input.range_to_ms))) {
            var.update $key {
              value = "k:" ~ ($t.work_item_id|to_text)
            }

            var.update $active_job {
              value = $active_job|set:$key:true
            }
          }
        }
      }
    }

    // Tag each job first, then branch on the tag (a field of the loop item).
    var $job_tags {
      value = []
    }

    var $is_active {
      value = false
    }

    foreach ($jobs) {
      each as $j {
        var.update $key {
          value = "k:" ~ ($j.id|to_text)
        }

        var.update $is_active {
          value = ($active_job|get:$key:null) ?? false
        }

        array.push $job_tags {
          value = {id: $j.id, key: $key, active: $is_active}
        }
      }
    }

    var $est_by_job {
      value = {}
    }

    var $stage_est_by_key {
      value = {}
    }

    var $estimate_failures {
      value = 0
    }

    var $est {
      value = null
    }

    var $est_ok {
      value = false
    }

    var $est_stages {
      value = []
    }

    var $no_est {
      value = {known: false, has_items_row: false, complete: true}
    }

    var $est_safe {
      value = null
    }

    var $e_items {
      value = false
    }

    var $e_complete {
      value = true
    }

    foreach ($job_tags) {
      each as $jt {
        conditional {
          if ($jt.active == true || $input.all_events == true) {
            var.update $est_ok {
              value = false
            }

            // A job whose version is gone must not take the whole report
            // down with it: its steps come back with no expected time.
            try_catch {
              try {
                group {
                  stack {
                    function.run "estimate/estimate_job" {
                      input = {work_item_id: $jt.id}
                    } as $je

                    var.update $est {
                      value = $je
                    }

                    var.update $est_ok {
                      value = true
                    }
                  }
                }
              }

              catch {
                var.update $est_ok {
                  value = false
                }
              }
            }

            var.update $estimate_failures {
              value = $estimate_failures + (($est_ok == false)|to_int)
            }

            // Stored only on success. `$est_ok` was set in this iteration,
            // so it is not branched on: a failed job is stored as a marker
            // object the step pass reads through `known`.
            var.update $est_safe {
              value = ($est_ok ? $est : $no_est)
            }

            var.update $est_stages {
              value = $est_safe.stages ?? []
            }

            var.update $e_items {
              value = $est_safe.has_items_row ?? false
            }

            var.update $e_complete {
              value = $est_safe.complete ?? true
            }

            var.update $est_by_job {
              value = $est_by_job|set:$jt.key:{known: $est_ok, has_items_row: $e_items, complete: $e_complete}
            }

            foreach ($est_stages) {
              each as $jes {
                var.update $key {
                  value = $jt.key ~ "::" ~ $jes.stage_key
                }

                var.update $stage_est_by_key {
                  value = $stage_est_by_key|set:$key:$jes
                }
              }
            }
          }
        }
      }
    }

    // ── Which card (if any) each step sits on ────────────────────────────
    db.query planner_task_work_task {
      where = $db.planner_task_work_task.work_task_id in $task_ids
      return = {type: "list"}
    } as $links

    var $slot_by_wt {
      value = {}
    }

    var $count_by_slot {
      value = {}
    }

    var $slot_ids {
      value = [-1]
    }

    var $n {
      value = 0
    }

    foreach ($links) {
      each as $l {
        var.update $key {
          value = "k:" ~ ($l.work_task_id|to_text)
        }

        var.update $slot_by_wt {
          value = $slot_by_wt|set:$key:$l.planner_task_id
        }

        var.update $key {
          value = "k:" ~ ($l.planner_task_id|to_text)
        }

        var.update $n {
          value = (($count_by_slot|get:$key:null) ?? 0) + 1
        }

        var.update $count_by_slot {
          value = $count_by_slot|set:$key:$n
        }

        array.push $slot_ids {
          value = $l.planner_task_id
        }
      }
    }

    db.query planner_task {
      where = $db.planner_task.id in $slot_ids
      sort = {planner_task.id: "asc"}
      return = {type: "list"}
    } as $slots

    var $timeline_by_slot {
      value = {}
    }

    var $timeline_ids_q {
      value = [-1]
    }

    var $timeline_ids {
      value = []
    }

    foreach ($slots) {
      each as $s {
        var.update $key {
          value = "k:" ~ ($s.id|to_text)
        }

        var.update $timeline_by_slot {
          value = $timeline_by_slot|set:$key:$s.timeline_id
        }

        array.push $timeline_ids_q {
          value = $s.timeline_id
        }

        array.push $timeline_ids {
          value = $s.timeline_id
        }
      }
    }

    db.query planner_timeline {
      where = $db.planner_timeline.id in $timeline_ids_q
      return = {type: "list"}
    } as $timelines

    var $timeline_meta {
      value = {}
    }

    foreach ($timelines) {
      each as $tl {
        var.update $key {
          value = "k:" ~ ($tl.id|to_text)
        }

        var.update $timeline_meta {
          value = $timeline_meta|set:$key:{planned_date: $tl.planned_date, start_time: $tl.start_time}
        }
      }
    }

    // REPUB-1: the CURRENT publication per timeline (the shared rule).
    function.run "live/latest_publications" {
      input = {timeline_ids: $timeline_ids}
    } as $latest

    // Published items, keyed by "timeline::card" so a card is only ever
    // read from the publication of the day it sits on now (the per-job
    // report's original rule).
    var $item_by_slot {
      value = {}
    }

    var $no_meta {
      value = {planned_date: "1970-01-01", start_time: "00:00"}
    }

    var $meta {
      value = null
    }

    var $p_items {
      value = []
    }

    var $starts {
      value = {}
    }

    var $tr_items {
      value = []
    }

    var $base_start_ms {
      value = 0
    }

    var $skey {
      value = ""
    }

    var $ikey {
      value = ""
    }

    var $cum {
      value = 0
    }

    var $pstart {
      value = 0
    }

    var $wt_ids {
      value = []
    }

    var $wt_n {
      value = 0
    }

    var $tlkey {
      value = ""
    }

    foreach ($latest.publications) {
      each as $p {
        var.update $tlkey {
          value = "k:" ~ ($p.timeline_id|to_text)
        }

        var.update $meta {
          value = ($timeline_meta|get:$tlkey:null) ?? $no_meta
        }

        var.update $p_items {
          value = $p.snapshot.items ?? []
        }

        var.update $starts {
          value = {}
        }

        // SCHED-2: the shared "pin + flow" rule over the FROZEN items, once
        // per day instead of once per step. Only the per-job report needs
        // planned starts.
        conditional {
          if ($input.all_events == true) {
            var.update $tr_items {
              value = []
            }

            foreach ($p_items) {
              each as $i2 {
                array.push $tr_items {
                  value = {key: ("k:" ~ ($i2.planner_task_id|to_text)), minutes: $i2.scheduled_minutes, override: ($i2.start_override ?? "")}
                }
              }
            }

            function.run "planner/start_minutes" {
              input = {day_start: $meta.start_time, items: $tr_items}
            } as $tr_rule

            var.update $starts {
              value = $tr_rule.starts
            }
          }
        }

        var.update $base_start_ms {
          value = (($meta.planned_date ~ " 00:00:00")|parse_timestamp:"Y-m-d H:i:s":"UTC")|to_int
        }

        foreach ($p_items) {
          each as $i {
            var.update $skey {
              value = "k:" ~ ($i.planner_task_id|to_text)
            }

            var.update $ikey {
              value = $tlkey ~ "::" ~ ($i.planner_task_id|to_text)
            }

            var.update $cum {
              value = ($starts|get:$skey:null) ?? 0
            }

            var.update $pstart {
              value = $base_start_ms|add_secs_to_timestamp:($cum * 60)
            }

            var.update $wt_ids {
              value = $i.work_task_ids ?? []
            }

            var.update $wt_n {
              value = $wt_ids|count
            }

            var.update $item_by_slot {
              value = $item_by_slot|set:$ikey:{found: true, planner_task_id: $i.planner_task_id, timeline_id: $p.timeline_id, scheduled_minutes: $i.scheduled_minutes, work_task_ids: $wt_ids, step_count: $wt_n, planned_start_at: $pstart}
            }
          }
        }
      }
    }

    var $no_item {
      value = {found: false, step_count: 0}
    }

    // ── Cards: one row per published card holding one of these steps ─────
    var $card_tags {
      value = []
    }

    var $item {
      value = null
    }

    var $tl_id {
      value = 0
    }

    var $card_ref {
      value = ""
    }

    var $c_found {
      value = false
    }

    var $c_minutes {
      value = null
    }

    var $c_steps {
      value = []
    }

    foreach ($slots) {
      each as $s {
        var.update $ikey {
          value = "k:" ~ ($s.timeline_id|to_text) ~ "::" ~ ($s.id|to_text)
        }

        var.update $item {
          value = ($item_by_slot|get:$ikey:null) ?? $no_item
        }

        var.update $card_ref {
          value = "pt-" ~ ($s.id|to_text)
        }

        var.update $c_found {
          value = $item.found ?? false
        }

        var.update $c_minutes {
          value = $item.scheduled_minutes ?? null
        }

        var.update $c_steps {
          value = $item.work_task_ids ?? []
        }

        array.push $card_tags {
          value = {
            found            : $c_found
            card_ref         : $card_ref
            planner_task_id  : $s.id
            timeline_id      : $s.timeline_id
            committed_minutes: $c_minutes
            work_task_ids    : $c_steps
          }
        }
      }
    }

    var $cards {
      value = []
    }

    foreach ($card_tags) {
      each as $ct {
        conditional {
          if ($ct.found == true) {
            array.push $cards {
              value = {
                card_ref         : $ct.card_ref
                planner_task_id  : $ct.planner_task_id
                timeline_id      : $ct.timeline_id
                committed_minutes: $ct.committed_minutes
                work_task_ids    : $ct.work_task_ids
              }
            }
          }
        }
      }
    }

    // ── Pass 1: resolve every step into a plain row (no branches) ────────
    var $no_job {
      value = {id: 0, journey_map_version_id: 0}
    }

    var $no_ver {
      value = {journey_map_id: 0, version_no: 0}
    }

    var $no_cell {
      value = {found: false}
    }

    var $no_stage_est {
      value = {found: false, owner_lens_key: "", scales_with: "", missing: []}
    }

    var $rows {
      value = []
    }

    var $jkey {
      value = ""
    }

    var $job {
      value = null
    }

    var $vid {
      value = 0
    }

    var $ver {
      value = null
    }

    var $cell {
      value = null
    }

    var $cell_dur {
      value = null
    }

    var $stage_label {
      value = ""
    }

    var $t_est {
      value = null
    }

    var $est_known {
      value = false
    }

    var $has_items {
      value = false
    }

    var $job_complete {
      value = true
    }

    var $stage_est {
      value = null
    }

    var $stage_found {
      value = false
    }

    var $owner_key {
      value = ""
    }

    var $is_owner {
      value = false
    }

    var $missing_list {
      value = []
    }

    var $missing_n {
      value = 0
    }

    var $scales {
      value = ""
    }

    var $incomplete {
      value = false
    }

    var $baseline {
      value = null
    }

    var $total {
      value = null
    }

    var $est_minutes {
      value = null
    }

    var $expected_calc {
      value = null
    }

    var $expected {
      value = null
    }

    var $slot_id {
      value = 0
    }

    var $published {
      value = false
    }

    var $link_n {
      value = 0
    }

    var $frozen_n {
      value = 0
    }

    var $steps_on_card {
      value = 0
    }

    var $single {
      value = false
    }

    var $item_minutes {
      value = null
    }

    var $item_start {
      value = null
    }

    var $scheduled {
      value = null
    }

    var $planned_start {
      value = null
    }

    var $ref_text {
      value = ""
    }

    var $step_card_ref {
      value = ""
    }

    var $out_of_range {
      value = false
    }

    var $needs {
      value = false
    }

    var $map_id {
      value = 0
    }

    var $version_no {
      value = 0
    }

    foreach ($tasks) {
      each as $t {
        var.update $jkey {
          value = "k:" ~ ($t.work_item_id|to_text)
        }

        var.update $job {
          value = ($job_by_id|get:$jkey:null) ?? $no_job
        }

        var.update $vid {
          value = $job.journey_map_version_id ?? 0
        }

        var.update $key {
          value = "k:" ~ ($vid|to_text)
        }

        var.update $ver {
          value = ($ver_by_id|get:$key:null) ?? $no_ver
        }

        var.update $map_id {
          value = $ver.journey_map_id ?? 0
        }

        var.update $version_no {
          value = $ver.version_no ?? 0
        }

        var.update $vprefix {
          value = "v" ~ ($vid|to_text) ~ "::"
        }

        // Expected, from the pinned version.
        var.update $key {
          value = $vprefix ~ $t.stage_key ~ "::" ~ $t.lens_key
        }

        var.update $cell {
          value = ($cell_map|get:$key:null) ?? $no_cell
        }

        var.update $cell_dur {
          value = $cell.duration_minutes ?? null
        }

        var.update $key {
          value = $vprefix ~ $t.stage_key
        }

        var.update $stage_label {
          value = ($label_map|get:$key:null) ?? ""
        }

        var.update $t_est {
          value = ($est_by_job|get:$jkey:null) ?? $no_est
        }

        var.update $est_known {
          value = $t_est.known ?? false
        }

        var.update $has_items {
          value = $t_est.has_items_row ?? false
        }

        var.update $job_complete {
          value = $t_est.complete ?? true
        }

        // EST-1 (Opus review fixes, 2026-10-25), unchanged: the stage
        // estimate applies only to the stage's OWNER; a second actor at the
        // stage keeps its own cell minutes. A stage is incomplete when its
        // own rates are missing, or when the whole job is incomplete and
        // the stage does not scale per order.
        var.update $key {
          value = $jkey ~ "::" ~ $t.stage_key
        }

        var.update $stage_est {
          value = ($stage_est_by_key|get:$key:null) ?? $no_stage_est
        }

        var.update $stage_found {
          value = $stage_est.found ?? true
        }

        var.update $owner_key {
          value = $stage_est.owner_lens_key ?? ""
        }

        var.update $is_owner {
          value = ($has_items == true && $stage_found == true && $owner_key == $t.lens_key)
        }

        var.update $missing_list {
          value = $stage_est.missing ?? []
        }

        var.update $missing_n {
          value = $missing_list|count
        }

        var.update $scales {
          value = $stage_est.scales_with ?? ""
        }

        var.update $incomplete {
          value = (($missing_n > 0) || ($scales != "per_order" && $job_complete == false))
        }

        var.update $baseline {
          value = $stage_est.baseline_minutes ?? null
        }

        var.update $total {
          value = $stage_est.total_minutes ?? null
        }

        var.update $est_minutes {
          value = ($incomplete ? $baseline : $total)
        }

        var.update $expected_calc {
          value = ($is_owner ? $est_minutes : $cell_dur)
        }

        var.update $expected {
          value = ($est_known ? $expected_calc : $nil)
        }

        // The card this step sits on, read from the publication of the day
        // the card is on now.
        var.update $key {
          value = "k:" ~ ($t.id|to_text)
        }

        var.update $slot_id {
          value = ($slot_by_wt|get:$key:null) ?? 0
        }

        var.update $skey {
          value = "k:" ~ ($slot_id|to_text)
        }

        var.update $tl_id {
          value = ($timeline_by_slot|get:$skey:null) ?? 0
        }

        var.update $ikey {
          value = "k:" ~ ($tl_id|to_text) ~ "::" ~ ($slot_id|to_text)
        }

        var.update $item {
          value = ($item_by_slot|get:$ikey:null) ?? $no_item
        }

        var.update $published {
          value = $item.found ?? false
        }

        var.update $link_n {
          value = ($count_by_slot|get:$skey:null) ?? 0
        }

        var.update $frozen_n {
          value = $item.step_count ?? 0
        }

        // The frozen list says how many steps the card held when it went
        // live. An old snapshot without that list falls back to the links.
        var.update $steps_on_card {
          value = (($frozen_n > 0) ? $frozen_n : $link_n)
        }

        var.update $single {
          value = ($published == true && $steps_on_card <= 1)
        }

        var.update $item_minutes {
          value = $item.scheduled_minutes ?? null
        }

        var.update $item_start {
          value = $item.planned_start_at ?? null
        }

        var.update $scheduled {
          value = ($single ? $item_minutes : $nil)
        }

        var.update $planned_start {
          value = (($single == true && $input.all_events == true) ? $item_start : $nil)
        }

        var.update $ref_text {
          value = "pt-" ~ ($slot_id|to_text)
        }

        var.update $step_card_ref {
          value = ($published ? $ref_text : $empty_text)
        }

        // The whole boolean is wrapped in its own parentheses: inside a loop,
        // `value = (A) || (B)` without them was right on the first pass and
        // wrong on every later one (confirmed live, DASH-1, 2026-11-26).
        // Events are loaded for every step the per-job report shows; for a
        // range, only for steps that have been touched, minus done steps
        // finished outside the range.
        var.update $out_of_range {
          value = ($t.status == "done" && $t.completed_at != 0 && ($t.completed_at < $input.range_from_ms || $t.completed_at > $input.range_to_ms))
        }

        var.update $needs {
          value = (($input.all_events == true) || ($t.status != "not_started" && $out_of_range == false))
        }

        array.push $rows {
          value = {
            work_task_id     : $t.id
            work_item_id     : $t.work_item_id
            journey_map_id   : $map_id
            version_id       : $vid
            version_no       : $version_no
            stage_key        : $t.stage_key
            stage_label      : $stage_label
            lens_key         : $t.lens_key
            status           : $t.status
            completed_at     : $t.completed_at
            expected_minutes : $expected
            expected_known   : $est_known
            scheduled_minutes: $scheduled
            planned_start_at : $planned_start
            card_ref         : $step_card_ref
            steps_on_card    : $steps_on_card
            needs_events     : $needs
          }
        }
      }
    }

    // ── Pass 2: replay the log for the rows that need it ─────────────────
    var $results {
      value = []
    }

    var $outlier_count {
      value = 0
    }

    var $warning_count {
      value = 0
    }

    var $plain_events {
      value = []
    }

    var $last_end {
      value = 0
    }

    var $blocked_reason {
      value = ""
    }

    var $in_range {
      value = false
    }

    foreach ($rows) {
      each as $r {
        conditional {
          if ($r.needs_events == true) {
            db.query activity_log {
              where = $db.activity_log.work_task_id == $r.work_task_id
              sort = {occurred_at: "asc", id: "asc"}
              return = {type: "list"}
            } as $events

            var.update $plain_events {
              value = []
            }

            var.update $last_end {
              value = 0
            }

            var.update $blocked_reason {
              value = ""
            }

            foreach ($events) {
              each as $ev {
                array.push $plain_events {
                  value = {event_type: $ev.event_type, occurred_at: $ev.occurred_at}
                }

                // When the step last ended (finished or skipped); a reopen
                // clears it. Epoch-ms timestamps, never legitimately 0.
                conditional {
                  if ($ev.event_type == "completed" || $ev.event_type == "skipped") {
                    var.update $last_end {
                      value = $ev.occurred_at
                    }
                  }
                }

                conditional {
                  if ($ev.event_type == "reopened") {
                    var.update $last_end {
                      value = $zero
                    }
                  }
                }

                // The reason on the LATEST blocked event.
                conditional {
                  if ($ev.event_type == "blocked") {
                    var.update $blocked_reason {
                      value = $ev.reason_code ?? ""
                    }
                  }
                }
              }
            }

            function.run "variance/compute_task_variance" {
              input = {
                events           : $plain_events
                expected_minutes : $r.expected_minutes
                scheduled_minutes: $r.scheduled_minutes
                planned_start_at : $r.planned_start_at
              }
            } as $v

            var.update $outlier_count {
              value = $outlier_count + (($v.is_outlier == true)|to_int)
            }

            var.update $warning_count {
              value = $warning_count + ($v.warnings|count)
            }

            var.update $in_range {
              value = ($last_end != 0 && $last_end >= $input.range_from_ms && $last_end <= $input.range_to_ms)
            }

            array.push $results {
              value = {
                work_task_id          : $r.work_task_id
                stage_key             : $r.stage_key
                lens_key              : $r.lens_key
                status                : $r.status
                expected_minutes      : $r.expected_minutes
                scheduled_minutes     : $r.scheduled_minutes
                actual_minutes        : $v.actual_minutes
                blocked_minutes       : $v.blocked_minutes
                expected_gap_minutes  : $v.expected_gap_minutes
                expected_gap_pct      : $v.expected_gap_pct
                scheduled_gap_minutes : $v.scheduled_gap_minutes
                scheduled_gap_pct     : $v.scheduled_gap_pct
                start_lateness_minutes: $v.start_lateness_minutes
                is_outlier            : $v.is_outlier
                warnings              : $v.warnings
                work_item_id          : $r.work_item_id
                journey_map_id        : $r.journey_map_id
                version_id            : $r.version_id
                version_no            : $r.version_no
                stage_label           : $r.stage_label
                expected_known        : $r.expected_known
                card_ref              : $r.card_ref
                steps_on_card         : $r.steps_on_card
                events_loaded         : $r.needs_events
                ended_at              : $last_end
                in_range              : $in_range
                blocked_reason        : $blocked_reason
              }
            }
          }

          else {
            array.push $results {
              value = {
                work_task_id          : $r.work_task_id
                stage_key             : $r.stage_key
                lens_key              : $r.lens_key
                status                : $r.status
                expected_minutes      : $r.expected_minutes
                scheduled_minutes     : $r.scheduled_minutes
                actual_minutes        : $nil
                blocked_minutes       : $zero
                expected_gap_minutes  : $nil
                expected_gap_pct      : $nil
                scheduled_gap_minutes : $nil
                scheduled_gap_pct     : $nil
                start_lateness_minutes: $nil
                is_outlier            : $no
                warnings              : $empty_list
                work_item_id          : $r.work_item_id
                journey_map_id        : $r.journey_map_id
                version_id            : $r.version_id
                version_no            : $r.version_no
                stage_label           : $r.stage_label
                expected_known        : $r.expected_known
                card_ref              : $r.card_ref
                steps_on_card         : $r.steps_on_card
                events_loaded         : $r.needs_events
                ended_at              : $r.completed_at
                in_range              : $no
                blocked_reason        : $empty_text
              }
            }
          }
        }
      }
    }

    var $step_count {
      value = $results|count
    }

    var $card_count {
      value = $cards|count
    }
  }

  response = {
    steps            : $results
    cards            : $cards
    step_count       : $step_count
    card_count       : $card_count
    outlier_count    : $outlier_count
    warning_count    : $warning_count
    estimate_failures: $estimate_failures
  }
}

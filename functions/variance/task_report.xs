// VAR-1 (US-VAR-1-03, MVP slice) — Per-job variance report. For every
// step in the job: its own activity log replayed through
// `variance/compute_task_variance`, with expected minutes from the
// PINNED version, and scheduled minutes + planned start from the
// PUBLISHED snapshot.
//
// READ-ONLY. Nothing here writes anything — not the log, not the
// version, not the publication.
//
// DASH-1 (US-DASH-1-03, 2026-11-26) — THE RULE NOW LIVES IN
// `variance/steps_for_jobs`, shared with the Dashboard, so the two
// reports cannot disagree about a step. This function only asks it for
// one job, with every step's events loaded.
//
// ONE NUMBER CHANGED ON PURPOSE. A card's committed minutes belong to
// the CARD (BLK-1). Until now a step on a card holding several steps was
// given the whole card's minutes, so its scheduled gap was wrong and the
// outlier check ("ran unusually long") compared it against the card
// (confirmed live: every step on a 165-minute card was compared against
// 165). Now such a step has `scheduled_minutes: null`, its outlier check
// uses its own expected minutes, and it has no planned start of its own.
// A step alone on its card is exactly as before. The card-level numbers
// are in the new `cards` list.
//
// Expected minutes (EST-1) and planned starts (SCHED-2) follow the same
// rules as before; see `variance/steps_for_jobs`.
function "variance/task_report" {
  input {
    int work_item_id filters=min:1
  }

  stack {
    var $ids {
      value = []
    }

    array.push $ids {
      value = $input.work_item_id
    }

    function.run "variance/steps_for_jobs" {
      input = {work_item_ids: $ids, range_from_ms: 0, range_to_ms: 0, all_events: true}
    } as $report
  }

  response = {
    work_item_id : $input.work_item_id
    task_count   : $report.step_count
    outlier_count: $report.outlier_count
    warning_count: $report.warning_count
    tasks        : $report.steps
    cards        : $report.cards
  }
}

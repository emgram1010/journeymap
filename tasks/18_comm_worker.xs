// COMM-1 story 08 - the communication worker. Takes the slot of task 18 (formerly ops_heartbeat, inactive since
// 2026-10-15; the Xano plan allows 10 tasks and all were used: decision D-9). Runs every minute (D-10: matching
// moved out of the performer's request, so a notice can arrive up to about a minute after the step event).
// Everything lives in communication/worker_run; each part there has its own try_catch and every run writes a
// heartbeat event.
task comm_worker {
  active = true

  stack {
    function.run "communication/worker_run" {
      input = {}
    } as $run
  }

  schedule = [{starts_on: 2026-11-30 00:00:00+0000, freq: 60}]
}

// COP-5 story 03 — the copilot's own work for a day, in THIS business: the published items whose
// effective assignee is a plan person linked to the caller, read from the frozen publication (the
// same shared functions the performer app uses: perform/today_for, perform/resolve_agents,
// perform/collect_published_items). Nobody else's tasks, no draft days, no other business.
// The business filter is done by constraining the queries (maps of the pinned business -> their
// versions -> their jobs -> the tasks), never by an `if` inside a loop (CLAUDE.md).
//
// LINK-1 story 07 — each task also carries its stage's links, from the job's PINNED version (never the live map:
// a link removed after the job started is still listed). Every link type is listed for reading; only an
// exception link can start a job (can_start_job, decided once below). One snapshot read per distinct version,
// then a lookup keyed "v:<version>::<stage>". The target's title is read live for display only; a target that
// no longer exists comes back with missing = true, never an error. missing means "the map row was not found in
// this account", decided by a separate keyed set of found ids (a map with an empty title is NOT missing).
// Each stage lists a (link_type, target_map_id) pair once: the entry keeps the LAST non-empty label (and lens_key)
// in snapshot order. Built as an object keyed "<type>::<target>" whose |values is the list (no branch in the loop).
tool list_my_tasks {
  instructions = "List the tasks assigned to you on published days, for one date (default: today), in this business: work_task_id, the job, the stage, the status (not_started, in_progress, blocked, done, skipped), and the step's links (exceptions, sub-journeys, anti-journeys) from the job's published version — only exception links (can_start_job true) can take work, and only once their map has a published version. Use record_my_task_event to start, finish, block or skip one. You never see or touch another person's tasks. From an outside assistant, pass journey_architecture_id."

  input {
    text date? filters=trim {
      description = "YYYY-MM-DD. Leave empty for today."
    }

    int journey_architecture_id? {
      description = "Only for an outside assistant (no ticket): the business (architecture id) to work in. Leave 0 in a copilot chat: the chat's business is used."
    }

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    function.run "journey/tool_gate" {
      input = {journey_map_id: 0, journey_architecture_id: $input.journey_architecture_id, ticket: $input.ticket, tool: "list_my_tasks", kind: "read"}
    } as $cop1_gate

    var $gate_pin {
      value = $cop1_gate.pin_architecture_id ?? 0
    }

    var $gate_via {
      value = $cop1_gate.via ?? ""
    }

    var $gate_context {
      value = $cop1_gate.context ?? ""
    }

    var $caller_account {
      value = $cop1_gate.account_id ?? 0
    }

    function.run "copilot/work_business" {
      input = {pin: $gate_pin, via: $gate_via, context: $gate_context, named: $input.journey_architecture_id, account_id: $caller_account}
    } as $work_biz

    var $pin {
      value = $work_biz.business ?? 0
    }

    precondition ($pin != 0 && $cop1_gate.user_id != 0 && $cop1_gate.account_id != 0) {
      error_type = "inputerror"
      error = "This needs one business: use it in a copilot chat about a business or, from an outside assistant, pass journey_architecture_id. (E-COP-045)"
    }

    var $date_ok {
      value = ($input.date == "") || ("/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/"|regex_matches:$input.date)
    }

    precondition ($date_ok) {
      error_type = "inputerror"
      error = "Give the date as YYYY-MM-DD, or leave it empty for today."
    }

    function.run "perform/today_for" {
      input = {user_id: $cop1_gate.user_id, tz: ""}
    } as $today

    var $date {
      value = $today.date
    }

    conditional {
      if ($input.date != "") {
        var.update $date {
          value = $input.date
        }
      }
    }

    function.run "perform/resolve_agents" {
      input = {account_id: $cop1_gate.account_id, user_id: $cop1_gate.user_id}
    } as $resolved

    function.run "perform/collect_published_items" {
      input = {account_id: $cop1_gate.account_id, date: $date, agent_ids: $resolved.agent_ids}
    } as $collected

    var $wt_ids {
      value = [-1]
    }

    foreach ($collected.items) {
      each as $i {
        foreach ($i.work_task_ids) {
          each as $wid {
            array.push $wt_ids {
              value = $wid
            }
          }
        }
      }
    }

    // This business only: its maps -> their versions -> their jobs.
    db.query journey_map {
      where = $db.journey_map.journey_architecture == $pin && $db.journey_map.account_id == $cop1_gate.account_id
      return = {type: "list"}
      output = ["id"]
    } as $maps

    var $map_ids {
      value = [-1]
    }

    foreach ($maps) {
      each as $m {
        array.push $map_ids {
          value = $m.id
        }
      }
    }

    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id in $map_ids
      return = {type: "list"}
      output = ["id"]
    } as $versions

    var $version_ids {
      value = [-1]
    }

    foreach ($versions) {
      each as $v {
        array.push $version_ids {
          value = $v.id
        }
      }
    }

    db.query work_item {
      where = $db.work_item.journey_map_version_id in $version_ids && $db.work_item.account_id == $cop1_gate.account_id
      return = {type: "list"}
      output = ["id", "title", "journey_map_version_id"]
    } as $jobs

    var $job_ids {
      value = [-1]
    }

    var $job_titles {
      value = {}
    }

    var $job_versions {
      value = {}
    }

    foreach ($jobs) {
      each as $j {
        array.push $job_ids {
          value = $j.id
        }

        var $jkey {
          value = "j" ~ ($j.id|to_text)
        }

        var.update $job_titles {
          value = $job_titles|set:$jkey:$j.title
        }

        var.update $job_versions {
          value = $job_versions|set:$jkey:$j.journey_map_version_id
        }
      }
    }

    db.query work_task {
      where = $db.work_task.id in $wt_ids && $db.work_task.work_item_id in $job_ids
      sort = {work_task.id: "asc"}
      return = {type: "list"}
      output = ["id", "work_item_id", "stage_key", "lens_key", "status"]
    } as $mine

    // ── LINK-1 story 07: the links of each task's stage, from its job's pinned version ──
    var $pinned_ids {
      value = [-1]
    }

    foreach ($mine) {
      each as $pm {
        var $pm_key {
          value = "j" ~ ($pm.work_item_id|to_text)
        }

        var $pm_version {
          value = ($job_versions|get:$pm_key:null) ?? 0
        }

        array.push $pinned_ids {
          value = $pm_version
        }
      }
    }

    db.query journey_map_version {
      where = $db.journey_map_version.id in $pinned_ids
      return = {type: "list"}
      output = ["id", "snapshot"]
    } as $pinned_versions

    var $target_ids {
      value = [-1]
    }

    foreach ($pinned_versions) {
      each as $pv {
        var $pv_snapshot {
          value = $pv.snapshot ?? {}
        }

        foreach (($pv_snapshot|get:"links":null) ?? []) {
          each as $pl {
            var $pl_target {
              value = $pl.target_map_id ?? 0
            }

            array.push $target_ids {
              value = $pl_target
            }
          }
        }
      }
    }

    // Own account only (review hardening): links never cross accounts today, but a title is never read from another.
    db.query journey_map {
      where = $db.journey_map.id in $target_ids && $db.journey_map.account_id == $cop1_gate.account_id
      return = {type: "list"}
      output = ["id", "title"]
    } as $targets

    var $target_titles {
      value = {}
    }

    var $target_found {
      value = {}
    }

    foreach ($targets) {
      each as $tm {
        var $tm_key {
          value = "m:" ~ ($tm.id|to_text)
        }

        var $tm_title {
          value = $tm.title ?? ""
        }

        var.update $target_titles {
          value = $target_titles|set:$tm_key:$tm_title
        }

        var $tm_one {
          value = 1
        }

        var.update $target_found {
          value = $target_found|set:$tm_key:$tm_one
        }
      }
    }

    var $links_by_stage {
      value = {}
    }

    foreach ($pinned_versions) {
      each as $lv {
        var $lv_snapshot {
          value = $lv.snapshot ?? {}
        }

        var $lv_id_text {
          value = $lv.id|to_text
        }

        foreach (($lv_snapshot|get:"links":null) ?? []) {
          each as $sl {
            var $sl_stage {
              value = $sl.stage_key ?? ""
            }

            var $sl_type {
              value = $sl.link_type ?? ""
            }

            var $sl_target {
              value = $sl.target_map_id ?? 0
            }

            var $sl_lens {
              value = $sl.lens_key ?? ""
            }

            var $sl_label {
              value = $sl.label ?? ""
            }

            var $sl_title_key {
              value = "m:" ~ ($sl_target|to_text)
            }

            var $sl_title_raw {
              value = $target_titles|get:$sl_title_key:null
            }

            var $sl_found {
              value = ($target_found|get:$sl_title_key:null) ?? 0
            }

            var $sl_missing {
              value = $sl_found == 0
            }

            var $sl_title {
              value = $sl_title_raw ?? ""
            }

            var $sl_can_start {
              value = $sl_type == "exception"
            }

            var $sl_key {
              value = "v:" ~ $lv_id_text ~ "::" ~ $sl_stage
            }

            var $sl_entry_key {
              value = $sl_type ~ "::" ~ ($sl_target|to_text)
            }

            var $sl_cur {
              value = ($links_by_stage|get:$sl_key:null) ?? {}
            }

            var $sl_prev {
              value = ($sl_cur|get:$sl_entry_key:null) ?? {}
            }

            var $sl_prev_label {
              value = $sl_prev|get:"label":""
            }

            var $sl_prev_lens {
              value = $sl_prev|get:"lens_key":""
            }

            var $sl_keep_label {
              value = (($sl_label != "") ? $sl_label : $sl_prev_label)
            }

            var $sl_keep_lens {
              value = (($sl_lens != "") ? $sl_lens : $sl_prev_lens)
            }

            var $sl_entry {
              value = {link_type: $sl_type, label: $sl_keep_label, lens_key: $sl_keep_lens, target_map_id: $sl_target, target_map_title: $sl_title, missing: $sl_missing, can_start_job: $sl_can_start}
            }

            var $sl_next {
              value = $sl_cur|set:$sl_entry_key:$sl_entry
            }

            var.update $links_by_stage {
              value = $links_by_stage|set:$sl_key:$sl_next
            }
          }
        }
      }
    }

    var $rows {
      value = []
    }

    foreach ($mine) {
      each as $t {
        var $tk {
          value = "j" ~ ($t.work_item_id|to_text)
        }

        var $t_version {
          value = ($job_versions|get:$tk:null) ?? 0
        }

        var $t_links_key {
          value = "v:" ~ ($t_version|to_text) ~ "::" ~ ($t.stage_key ?? "")
        }

        var $t_links_obj {
          value = ($links_by_stage|get:$t_links_key:null) ?? {}
        }

        var $t_links {
          value = $t_links_obj|values
        }

        array.push $rows {
          value = {
            work_task_id: $t.id
            job_id      : $t.work_item_id
            job_title   : (($job_titles|get:$tk:null) ?? "")
            stage_key   : $t.stage_key
            lens_key    : $t.lens_key
            status      : $t.status
            links       : $t_links
          }
        }
      }
    }
  }

  response = {date: $date, journey_architecture_id: $pin, count: ($rows|count), tasks: $rows}
}

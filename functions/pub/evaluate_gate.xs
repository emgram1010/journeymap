// PUB-1 (US-PUB-1-02) — The publish gate: AUTH-1's readiness rules plus
// the one extra rule publishing adds, a real map title (D-39).
//
// Kept separate from pub/evaluate_readiness so that function stays a pure
// mirror of AUTH-1 and can be diffed against its golden fixtures. The
// title rule lives here because it is about publishing, not authoring: a
// map called "Untitled Journey Map" is fine to keep working on, and only
// becomes a problem the moment someone tries to freeze it as a version
// other work will pin to.
//
// Output shape is the gate_failures[] contract from the earlier
// publishing initiative (code, stage_key, lens_key, message).
function "pub/evaluate_gate" {
  description = "Publish gate over a map snapshot: AUTH-1 readiness blockers plus the real-title rule."

  input {
    json snapshot {
      description = "From pub/build_map_snapshot."
    }

    // ITEM-1 (US-ITEM-1-05) — additive passthrough to evaluate_readiness.
    json items_cells? {
      description = "Optional. See pub/evaluate_readiness's own input for the shape."
    }

    // RATE-1 (US-RATE-1-04) — the map's account, for the inactive-item
    // rule. 0 (omitted) skips that rule, so older callers are unchanged.
    int account_id? {
      description = "Optional. The map's account_id; enables the E-RATE-001 inactive-item check."
    }

    // EXC-1 (US-EXC-1-01) — optional passthrough to evaluate_readiness
    // (from exceptions/exception_targets). Warnings only; never a gate failure.
    json exception_targets?

    // MAPKIND-1 (US-MAPKIND-1-02) — the map, so the gate can ask its kind.
    // 0 (omitted) = action = exactly the old check, so older callers are
    // unchanged. A KNOWLEDGE map (an idea, a playbook, a how-to) is read and
    // signed off, never planned: its check keeps only the name and stage
    // rules (an allow-list below), adds "every stage has written text"
    // (STAGE_HAS_NO_TEXT: the stage goal or any cell), and drops the
    // done-when warning. Twin: readiness.ts::computeKnowledgeReadiness,
    // golden file src/fixtures/knowledge-readiness-golden.json.
    int journey_map_id? {
      description = "Optional. The map's id; enables the knowledge-map check (MAPKIND-1)."
    }
  }

  stack {
    function.run "pub/evaluate_readiness" {
      input = {snapshot: $input.snapshot, items_cells: $input.items_cells, exception_targets: $input.exception_targets}
    } as $readiness

    // ── MAPKIND-1: which check runs ──────────────────────────────────────
    var $kind {
      value = "action"
    }

    var $kind_key {
      value = $input.journey_map_id|to_text
    }

    conditional {
      if ($input.journey_map_id != 0) {
        function.run "map/kind_of" {
          input = {map_ids: [$input.journey_map_id]}
        } as $kind_answer

        var.update $kind {
          value = (($kind_answer.kinds|get:$kind_key:null) ?? "action")
        }
      }
    }

    // Knowledge: keep only the name and stage rules from readiness (an
    // allow-list, so no work rule can slip through under a new code).
    var $kept_blockers {
      value = []
    }

    var $rd_blockers {
      value = $readiness.blockers ?? []
    }

    foreach ($rd_blockers) {
      each as $rb {
        conditional {
          if ($rb.code == "NO_WORK_TYPE_NAME" || $rb.code == "NO_STAGES" || $rb.code == "NO_STAGE_NAME") {
            array.push $kept_blockers {
              value = $rb
            }
          }
        }
      }
    }

    var $kept_warnings {
      value = []
    }

    var $rd_warnings {
      value = $readiness.warnings ?? []
    }

    foreach ($rd_warnings) {
      each as $rw {
        conditional {
          if ($rw.code != "NO_DONE_WHEN") {
            array.push $kept_warnings {
              value = $rw
            }
          }
        }
      }
    }

    // Knowledge: every stage needs written text, its goal or any cell. Two
    // passes (CLAUDE.md): sum each stage's text length into a pre-seeded
    // map with no conditional in the loop, then branch on the loop item.
    var $stage_rows {
      value = []
    }

    var $knowledge_ready_count {
      value = 0
    }

    conditional {
      if ($kind == "knowledge") {
        db.query journey_stage {
          where = $db.journey_stage.journey_map == $input.journey_map_id
          sort = {display_order: "asc"}
          return = {type: "list"}
        } as $k_stages

        db.query journey_cell {
          where = $db.journey_cell.journey_map == $input.journey_map_id
          return = {type: "list"}
        } as $k_cells

        var $text_len {
          value = {}
        }

        var $tk {
          value = ""
        }

        var $tl {
          value = 0
        }

        var $prev_len {
          value = 0
        }

        var $sum_len {
          value = 0
        }

        foreach ($k_stages) {
          each as $ks {
            var.update $tk {
              value = $ks.id|to_text
            }

            var.update $tl {
              value = ($ks.stage_goal ?? "")|trim|strlen
            }

            var.update $text_len {
              value = $text_len|set:$tk:$tl
            }
          }
        }

        foreach ($k_cells) {
          each as $kc {
            var.update $tk {
              value = $kc.stage|to_text
            }

            var.update $tl {
              value = ($kc.content ?? "")|trim|strlen
            }

            var.update $prev_len {
              value = (($text_len|get:$tk:null) ?? 0)
            }

            var.update $sum_len {
              value = $prev_len + $tl
            }

            var.update $text_len {
              value = $text_len|set:$tk:$sum_len
            }
          }
        }

        var $label_len {
          value = 0
        }

        foreach ($k_stages) {
          each as $ks2 {
            var.update $tk {
              value = $ks2.id|to_text
            }

            var.update $tl {
              value = (($text_len|get:$tk:null) ?? 0)
            }

            var.update $label_len {
              value = ($ks2.label ?? "")|trim|strlen
            }

            array.push $stage_rows {
              value = {stage_key: $ks2.key, text_len: $tl, label_len: $label_len}
            }
          }
        }

        foreach ($stage_rows) {
          each as $r {
            conditional {
              if ($r.text_len == 0) {
                array.push $kept_blockers {
                  value = {
                    code     : "STAGE_HAS_NO_TEXT"
                    stage_key: $r.stage_key
                    lens_key : null
                    message  : "Write what this stage says."
                  }
                }
              }
            }

            var.update $knowledge_ready_count {
              value = $knowledge_ready_count + (($r.text_len > 0 && $r.label_len > 0)|to_int)
            }
          }
        }
      }
    }

    var $gate_failures {
      value = (($kind == "knowledge") ? $kept_blockers : $readiness.blockers)
    }

    var $gate_warnings {
      value = (($kind == "knowledge") ? $kept_warnings : $readiness.warnings)
    }

    var $gate_ready_count {
      value = (($kind == "knowledge") ? $knowledge_ready_count : $readiness.ready_count)
    }

    // ── COMM-1 story 03 - communication rules ─────────────────────────────────
    // One check, communication/gate_findings, run on the rules this publish would FREEZE (the snapshot's
    // communication block), so the gate and the version can never disagree. Its blockers join the gate
    // failures for BOTH kinds of map (they are added after the knowledge allow-list above, on purpose: a
    // knowledge map holding a Communication row must be refused). Its warnings never block. The one
    // database fact it needs, how many Communication rows the map has, is read here; 0 when the caller
    // passes no map id (older callers), which only skips the two row checks.
    var $comm_row_count {
      value = 0
    }

    conditional {
      if ($input.journey_map_id != 0) {
        db.query journey_lens {
          where = $db.journey_lens.journey_map == $input.journey_map_id && $db.journey_lens.template_key == "communication-v1"
          return = {type: "count"}
        } as $comm_rows_found

        var.update $comm_row_count {
          value = $comm_rows_found
        }
      }
    }

    var $comm_rules_in {
      value = $input.snapshot.communication ?? []
    }

    var $comm_stages_in {
      value = $input.snapshot.stages ?? []
    }

    // TEAM-1 story 03: the account's active team keys, so a rule naming an unknown or archived team is refused.
    // Only checked when the caller passes the account (every real caller does: 201, 520, check_map_ready).
    var $comm_team_keys {
      value = []
    }

    var $comm_check_teams {
      value = ($input.account_id != 0)
    }

    conditional {
      if ($input.account_id != 0) {
        db.query team {
          where = $db.team.account_id == $input.account_id
          return = {type: "list"}
          output = ["key", "archived"]
        } as $comm_teams

        foreach ($comm_teams) {
          each as $ct {
            conditional {
              if ($ct.archived != true) {
                array.push $comm_team_keys {
                  value = $ct.key
                }
              }
            }
          }
        }
      }
    }

    function.run "communication/gate_findings" {
      input = {
        stages                 : $comm_stages_in
        rules                  : $comm_rules_in
        communication_row_count: $comm_row_count
        kind                   : $kind
        team_keys              : $comm_team_keys
        check_teams            : $comm_check_teams
      }
    } as $comm_findings

    foreach ($comm_findings.blockers) {
      each as $comm_blocker {
        array.push $gate_failures {
          value = $comm_blocker
        }
      }
    }

    foreach ($comm_findings.warnings) {
      each as $comm_warning {
        array.push $gate_warnings {
          value = $comm_warning
        }
      }
    }

    // A placeholder title is not a real name. Compared lower-cased and
    // trimmed so "  Untitled Journey Map " is caught too. An empty title
    // is already a NO_WORK_TYPE_NAME blocker from readiness, so it is not
    // repeated here.
    var $title_normalised {
      value = ($input.snapshot.title ?? "")|trim|lower
    }

    var $is_placeholder {
      value = ($title_normalised == "untitled" || $title_normalised == "untitled map" || $title_normalised == "untitled journey map" || $title_normalised == "new map" || $title_normalised == "new journey map")
    }

    conditional {
      if ($is_placeholder == true) {
        array.push $gate_failures {
          value = {
            code     : "PLACEHOLDER_TITLE"
            stage_key: null
            lens_key : null
            message  : "Give this map a real name before publishing it."
          }
        }
      }
    }

    // RATE-1 (US-RATE-1-04, PRD EC-3) — a NEW version may not pin a rate
    // for an item that has since been deactivated. Old versions keep
    // theirs. Checks snapshot.rates (what would actually be frozen); a
    // line with an empty minutes box pins nothing and stays ITEM-1's
    // warning. One query with `in`, no conditional inside a loop.
    var $rate_item_keys {
      value = ["__none__"]
    }

    var $gate_rates {
      value = $input.snapshot.rates ?? []
    }

    foreach ($gate_rates) {
      each as $gate_rate {
        array.push $rate_item_keys {
          value = $gate_rate.quantity_key
        }
      }
    }

    conditional {
      if ($input.account_id != 0 && ($gate_rates|count) > 0) {
        db.query item_type {
          where = $db.item_type.account_id == $input.account_id && $db.item_type.key in $rate_item_keys && $db.item_type.is_active == false
          sort = {key: "asc"}
          return = {type: "list"}
        } as $inactive_items

        foreach ($inactive_items) {
          each as $inactive_item {
            array.push $gate_failures {
              value = {
                code      : "INACTIVE_ITEM"
                error_code: "E-RATE-001"
                stage_key : null
                lens_key  : null
                item_key  : $inactive_item.key
                message   : "An item on this map was deactivated: " ~ ($inactive_item.label ?? $inactive_item.key) ~ ". Remove its line or reactivate it, then publish."
              }
            }
          }
        }
      }
    }

    var $failure_count {
      value = $gate_failures|count
    }

    var $ready {
      value = ($failure_count == 0 && $readiness.total > 0)
    }
  }

  response = {
    ready        : $ready
    gate_failures: $gate_failures
    warnings     : $gate_warnings
    ready_count  : $gate_ready_count
    total        : $readiness.total
    kind         : $kind
  }
}

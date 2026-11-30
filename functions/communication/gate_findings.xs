// COMM-1 story 03 (US-COMM-1-03) - THE publish check on communication rules. Pure: no database, no logging.
// pub/evaluate_gate calls it (so Publish version, endpoint 520 and check_publish_ready all get the same
// findings) and passes in the one database fact it needs, how many Communication rows the map has.
// App twin: webapp/protype-2/src/communication/gateFindings.ts; golden cases: gateFixtures.json.
//
// Blockers, in this order: per rule in block order (its stage is gone, then the story 02 checker re-run on
// the frozen rule, then an audience that cannot resolve on that stage), then a key used twice, then two
// Communication rows, then a Communication row on a knowledge map. Warnings: four or more push rules to one
// audience on one stage, in stage order then audience order. A warning never blocks.
//
// Stage positions are 1-based on purpose: 0 == null is TRUE in this engine (CLAUDE.md), so a first stage
// at position 0 would read as "missing".
//
// Every condition inside a loop reads the loop item or a variable DECLARED fresh in that iteration, never one
// updated earlier in the same iteration (that silently discards the branch's writes, CLAUDE.md). Messages
// that share a code are joined to it at runtime, so the error-code guard sees no conflicting literals.
function "communication/gate_findings" {
  input {
    json stages
    json rules
    int communication_row_count
    text kind? filters=trim
    json team_keys?
    bool check_teams?
  }

  stack {
    var $stage_list {
      value = (($input.stages|is_array) ? $input.stages : [])
    }

    var $rule_list {
      value = (($input.rules|is_array) ? $input.rules : [])
    }

    var $position {
      value = {}
    }

    var $pos_counter {
      value = 0
    }

    foreach ($stage_list) {
      each as $st {
        var.update $pos_counter {
          value = $pos_counter + 1
        }

        var $pslot {
          value = "k:" ~ ($st.key|to_text)
        }

        var.update $position {
          value = $position|set:$pslot:$pos_counter
        }
      }
    }

    var $last_position {
      value = $stage_list|count
    }

    // TEAM-1 story 03: the account's ACTIVE team keys, passed in by the caller (a database fact, like the row
    // count). check_teams false (older callers) skips the check; the matcher still falls back safely.
    var $team_key_list {
      value = (($input.team_keys|is_array) ? $input.team_keys : [])
    }

    var $active_teams {
      value = {}
    }

    foreach ($team_key_list) {
      each as $tk {
        var $tk_slot {
          value = "t:" ~ ($tk|to_text)
        }

        var.update $active_teams {
          value = $active_teams|set:$tk_slot:true
        }
      }
    }

    // ── pass 1: one answer per rule, and the push counts for the noise warning ──
    var $per_rule {
      value = []
    }

    var $counts {
      value = {}
    }

    foreach ($rule_list) {
      each as $r {
        var $r_stage {
          value = ($r.stage_key ?? "")|to_text
        }

        var $r_key {
          value = ($r.rule_key ?? "")|to_text
        }

        var $r_kind {
          value = ($r.kind ?? "")|to_text
        }

        var $r_audience {
          value = ($r.audience ?? "")|to_text
        }

        var $rslot {
          value = "k:" ~ $r_stage
        }

        var $rpos {
          value = $position|get:$rslot:null
        }

        function.run "communication/validate_rule" {
          input = {rule: $r}
        } as $vr

        var $is_push_rule {
          value = ($r_kind == "push")
        }

        var $stage_missing {
          value = ($rpos == null)
        }

        var $no_next {
          value = ($stage_missing == false && $is_push_rule && $r_audience == "next_step_performer" && $rpos == $last_position)
        }

        var $no_prev {
          value = ($stage_missing == false && $is_push_rule && $r_audience == "previous_step_performer" && $rpos == 1)
        }

        var $is_team_aud {
          value = ("/^team:/"|regex_matches:$r_audience)
        }

        var $r_team_key {
          value = $r_audience|replace:"team:":""
        }

        var $r_team_slot {
          value = "t:" ~ $r_team_key
        }

        var $team_known {
          value = (($active_teams|get:$r_team_slot:null) ?? false)
        }

        var $team_unknown {
          value = ($stage_missing == false && $is_push_rule && $is_team_aud && $input.check_teams && $team_known != true)
        }

        array.push $per_rule {
          value = {
            stage_key: $r_stage
            rule_key : $r_key
            missing  : $stage_missing
            ok       : $vr.ok
            vcode    : $vr.code
            vmessage : $vr.message
            no_next  : $no_next
            no_prev  : $no_prev
            team_unknown: $team_unknown
          }
        }

        var $ckey {
          value = "k:" ~ $r_stage ~ "::" ~ $r_audience
        }

        var $cur_count {
          value = ($counts|get:$ckey:null) ?? 0
        }

        var $push_inc {
          value = $is_push_rule|to_int
        }

        var $next_count {
          value = $cur_count + $push_inc
        }

        var.update $counts {
          value = $counts|set:$ckey:$next_count
        }
      }
    }

    // ── pass 2: blockers per rule (conditions on the loop item only) ──
    var $blockers {
      value = []
    }

    foreach ($per_rule) {
      each as $pr {
        conditional {
          if ($pr.missing) {
            var $m_missing {
              value = "This rule's stage no longer exists. Remove the rule." ~ " (E-COMM-016)"
            }

            array.push $blockers {
              value = {
                code      : "COMM_RULE_NO_STAGE"
                error_code: "E-COMM-016"
                stage_key : $pr.stage_key
                lens_key  : "communication"
                rule_key  : $pr.rule_key
                message   : $m_missing
              }
            }
          }

          elseif ($pr.ok == false) {
            array.push $blockers {
              value = {
                code      : "COMM_RULE_INVALID"
                error_code: $pr.vcode
                stage_key : $pr.stage_key
                lens_key  : "communication"
                rule_key  : $pr.rule_key
                message   : $pr.vmessage
              }
            }
          }

          elseif ($pr.no_next) {
            var $m_next {
              value = "There is no next step after this one. Pick another person to tell." ~ " (E-COMM-016)"
            }

            array.push $blockers {
              value = {
                code      : "COMM_NO_NEXT_STEP"
                error_code: "E-COMM-016"
                stage_key : $pr.stage_key
                lens_key  : "communication"
                rule_key  : $pr.rule_key
                message   : $m_next
              }
            }
          }

          elseif ($pr.no_prev) {
            var $m_prev {
              value = "There is no step before this one. Pick another person to tell." ~ " (E-COMM-016)"
            }

            array.push $blockers {
              value = {
                code      : "COMM_NO_PREVIOUS_STEP"
                error_code: "E-COMM-016"
                stage_key : $pr.stage_key
                lens_key  : "communication"
                rule_key  : $pr.rule_key
                message   : $m_prev
              }
            }
          }

          elseif ($pr.team_unknown) {
            var $m_team {
              value = "This rule names a team that does not exist or is archived. Pick another team, or restore that team first." ~ " (E-TEAM-" ~ "005)"
            }

            array.push $blockers {
              value = {
                code      : "COMM_TEAM_UNKNOWN"
                error_code: "E-TEAM-005"
                stage_key : $pr.stage_key
                lens_key  : "communication"
                rule_key  : $pr.rule_key
                message   : $m_team
              }
            }
          }
        }
      }
    }

    // ── a key used twice (each repeat after the first) ──
    var $seen_keys {
      value = {}
    }

    foreach ($per_rule) {
      each as $kr {
        var $kslot {
          value = "k:" ~ ($kr.rule_key|to_text)
        }

        var $kseen {
          value = $seen_keys|get:$kslot:null
        }

        conditional {
          if ($kr.rule_key != "" && $kseen != null) {
            var $m_repeat {
              value = "Two rules share one key. Open the Communication row and save it again." ~ " (E-COMM-005)"
            }

            array.push $blockers {
              value = {
                code      : "COMM_RULE_KEY_REPEATED"
                error_code: "E-COMM-005"
                stage_key : $kr.stage_key
                lens_key  : "communication"
                rule_key  : $kr.rule_key
                message   : $m_repeat
              }
            }
          }
        }

        var.update $seen_keys {
          value = $seen_keys|set:$kslot:true
        }
      }
    }

    // ── the row checks ──
    var $no_rule_key {
      value = ""
    }

    var $no_stage {
      value = null
    }

    conditional {
      if ($input.communication_row_count > 1) {
        var $m_twice {
          value = "This map has two Communication rows. Remove one before publishing." ~ " (E-COMM-008)"
        }

        array.push $blockers {
          value = {
            code      : "COMM_ROW_TWICE"
            error_code: "E-COMM-008"
            stage_key : $no_stage
            lens_key  : "communication"
            rule_key  : $no_rule_key
            message   : $m_twice
          }
        }
      }
    }

    conditional {
      if ($input.kind == "knowledge" && $input.communication_row_count > 0) {
        var $m_knowledge {
          value = "A knowledge map can't hold a Communication row: it has no steps to tell anyone about." ~ " (E-COMM-017)"
        }

        array.push $blockers {
          value = {
            code      : "COMM_ON_KNOWLEDGE_MAP"
            error_code: "E-COMM-017"
            stage_key : $no_stage
            lens_key  : "communication"
            rule_key  : $no_rule_key
            message   : $m_knowledge
          }
        }
      }
    }

    // ── warnings: four or more push rules to one audience on one stage ──
    var $audience_list {
      value = ["step_performer", "next_step_performer", "previous_step_performer", "plan_admins"]
    }

    var $audience_labels {
      value = {}
        |set:"step_performer":"the person on the step"
        |set:"next_step_performer":"the next person"
        |set:"previous_step_performer":"the previous person"
        |set:"plan_admins":"plan admins"
    }

    var $warnings {
      value = []
    }

    foreach ($stage_list) {
      each as $ws {
        foreach ($audience_list) {
          each as $wa {
            var $wkey {
              value = "k:" ~ ($ws.key|to_text) ~ "::" ~ $wa
            }

            var $wn {
              value = ($counts|get:$wkey:null) ?? 0
            }

            var $wlabel {
              value = $audience_labels|get:$wa:""
            }

            var $wmsg {
              value = "This stage tells " ~ $wlabel ~ " about " ~ ($wn|to_text) ~ " things. Too many messages get ignored."
            }

            conditional {
              if ($wn >= 4) {
                array.push $warnings {
                  value = {
                    code     : "COMM_NOISY_STAGE"
                    stage_key: $ws.key
                    lens_key : "communication"
                    audience : $wa
                    count    : $wn
                    message  : $wmsg
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  response = {blockers: $blockers, warnings: $warnings}
}

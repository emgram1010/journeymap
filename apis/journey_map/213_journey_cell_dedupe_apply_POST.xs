//  US-RES-1-02 — Apply dedupe on journey_cell (rev: defaults fix)
//  For every (journey_map, stage, lens) group with >1 row, pick a winner
//  and delete the rest. Designed to be safe to run repeatedly.
// 
//  Keep-rule (highest priority first):
//    1. status == "confirmed" beats anything not confirmed
//    2. is_locked == true     beats anything not locked
//    3. has content (non-empty)
//    4. most recent updated_at, then last_updated_at, then id (newest)
// 
//  If the top tier still has a tie (e.g. two confirmed rows with the same
//  updated_at), the group is SKIPPED, listed under ambiguous_groups, and
//  zero rows are deleted for it. No content is ever merged.
// 
//  Input:
//    journey_map_id? : limit scope to one map
//    dry_run         : default true — when true, NO writes happen
//    confirm         : must be true to actually delete (guard against fat-finger)
// 
//  Response shape:
//    { mode: "dry_run" | "applied",
//      groups_processed   : int,
//      rows_deleted       : int,       // 0 in dry_run
//      planned_deletions  : [ { group:{journey_map,stage,lens}, kept_id, removed_ids:[...], reason } ],
//      ambiguous_groups   : [ { group:{...}, candidate_ids:[...], reason } ],
//      ran_at             : timestamp }
//
// US-SEC-1-05 (2026-10-19) — PLATFORM ADMIN ONLY, AND THE MOST
// DANGEROUS ENDPOINT IN THIS GROUP. It DELETES journey_cell rows, with
// no journey_map_id required, across every account. It needed no login.
// `dry_run` defaults to true and `confirm` must be true, which is a
// fat-finger guard, not a security boundary — an anonymous caller could
// simply pass both and mass-delete cells from every customer's maps.
//
// Gated on `is_platform_admin` rather than ownership because a
// cross-account delete has no single owning account. The refusal logs a
// `rejected` event with E-OBS-001 before it throws, so an attempt on
// this endpoint in particular leaves a record (OBS-1).
query "journey_cell/dedupe_apply" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id?
    bool dry_run?=true
    bool confirm?
  }

  stack {
    function.run "ops/require_platform_admin" {
      input = {
        user_id: $auth.id
        what   : "maintenance tool"
        feature: "SEC-1"
        step   : "dedupe_apply"
      }
    } as $admin_guard
  
    precondition ($input.dry_run || $input.confirm) {
      error_type = "badrequest"
      error = "Refusing to delete: pass dry_run=false AND confirm=true to actually delete rows."
    }
  
    // ── Load cells (optionally scoped) ──
    conditional {
      if ($input.journey_map_id != null) {
        db.query journey_cell {
          where = $db.journey_cell.journey_map == $input.journey_map_id
          sort = {id: "asc"}
          return = {type: "list"}
        } as $raw_cells
      }
    
      else {
        db.query journey_cell {
          sort = {id: "asc"}
          return = {type: "list"}
        } as $raw_cells
      }
    }
  
    // ── Bucket cells by composite key journey_map:stage:lens ──
    var $cells_by_key {
      value = {}
    }
  
    var $group_meta {
      value = {}
    }
  
    var $keys_with_dupes {
      value = []
    }
  
    foreach ($raw_cells) {
      each as $c {
        var $ckey {
          value = ($c.journey_map|to_text) ~ ":" ~ ($c.stage|to_text) ~ ":" ~ ($c.lens|to_text)
        }
      
        var $existing {
          value = $cells_by_key|get:$ckey
        }
      
        conditional {
          if ($existing == null) {
            var $new_arr {
              value = []
            }
          
            array.push $new_arr {
              value = $c
            }
          
            var.update $cells_by_key {
              value = $cells_by_key|set:$ckey:$new_arr
            }
          
            var $meta_obj {
              value = {
                journey_map: $c.journey_map
                stage      : $c.stage
                lens       : $c.lens
              }
            }
          
            var.update $group_meta {
              value = $group_meta|set:$ckey:$meta_obj
            }
          }
        
          else {
            array.push $existing {
              value = $c
            }
          
            var.update $cells_by_key {
              value = $cells_by_key|set:$ckey:$existing
            }
          
            conditional {
              if (($existing|count) == 2) {
                array.push $keys_with_dupes {
                  value = $ckey
                }
              }
            }
          }
        }
      }
    }
  
    var $planned {
      value = []
    }
  
    var $ambiguous {
      value = []
    }
  
    var $deleted_count {
      value = 0
    }
  
    foreach ($keys_with_dupes) {
      each as $ckey {
        var $rows {
          value = $cells_by_key|get:$ckey
        }
      
        var $meta {
          value = $group_meta|get:$ckey
        }
      
        // ── Tier 1: prefer confirmed ──
        var $confirmed_rows {
          value = []
        }
      
        foreach ($rows) {
          each as $r {
            conditional {
              if ($r.status == "confirmed") {
                array.push $confirmed_rows {
                  value = $r
                }
              }
            }
          }
        }
      
        var $candidates {
          value = $rows
        }
      
        var $tier {
          value = "most_recent"
        }
      
        conditional {
          if (($confirmed_rows|count) > 0) {
            var.update $candidates {
              value = $confirmed_rows
            }
          
            var.update $tier {
              value = "confirmed"
            }
          }
        }
      
        // ── Tier 2: prefer is_locked (only when no confirmed) ──
        conditional {
          if ($tier == "most_recent") {
            var $locked_rows {
              value = []
            }
          
            foreach ($rows) {
              each as $r {
                conditional {
                  if ($r.is_locked) {
                    array.push $locked_rows {
                      value = $r
                    }
                  }
                }
              }
            }
          
            conditional {
              if (($locked_rows|count) > 0) {
                var.update $candidates {
                  value = $locked_rows
                }
              
                var.update $tier {
                  value = "locked"
                }
              }
            }
          }
        }
      
        // ── Tier 3: prefer has-content ──
        conditional {
          if ($tier == "most_recent") {
            var $content_rows {
              value = []
            }
          
            foreach ($rows) {
              each as $r {
                conditional {
                  if ($r.content != null && $r.content != "") {
                    array.push $content_rows {
                      value = $r
                    }
                  }
                }
              }
            }
          
            conditional {
              if (($content_rows|count) > 0) {
                var.update $candidates {
                  value = $content_rows
                }
              
                var.update $tier {
                  value = "has_content"
                }
              }
            }
          }
        }
      
        // ── Tie-breaker: pick most-recent by updated_at, then id ──
        var $winner {
          value = null
        }
      
        foreach ($candidates) {
          each as $r {
            conditional {
              if ($winner == null) {
                var.update $winner {
                  value = $r
                }
              }
            
              elseif ($r.updated_at != null && $winner.updated_at != null && $r.updated_at > $winner.updated_at) {
                var.update $winner {
                  value = $r
                }
              }
            
              elseif (($r.updated_at == $winner.updated_at || ($r.updated_at == null && $winner.updated_at == null)) && $r.id > $winner.id) {
                var.update $winner {
                  value = $r
                }
              }
            }
          }
        }
      
        // ── Ambiguity check: when in a top tier (confirmed/locked) and >1 candidate
        //    shares the SAME updated_at as winner, skip the group ──
        var $top_tier_tied {
          value = false
        }
      
        conditional {
          if ($tier == "confirmed" || $tier == "locked") {
            var $same_ts {
              value = 0
            }
          
            foreach ($candidates) {
              each as $r {
                conditional {
                  if ($r.id != $winner.id && $r.updated_at == $winner.updated_at) {
                    var.update $same_ts {
                      value = ($same_ts + 1)
                    }
                  }
                }
              }
            }
          
            conditional {
              if ($same_ts > 0) {
                var.update $top_tier_tied {
                  value = true
                }
              }
            }
          }
        }
      
        conditional {
          if ($top_tier_tied) {
            var $cand_ids {
              value = []
            }
          
            foreach ($candidates) {
              each as $r {
                array.push $cand_ids {
                  value = $r.id
                }
              }
            }
          
            array.push $ambiguous {
              value = {
                group        : $meta
                candidate_ids: $cand_ids
                reason       : "Tie in tier '" ~ $tier ~ "' with identical updated_at - skipped to protect data."
              }
            }
          }
        
          else {
            // Build the loser list and (optionally) delete
            var $removed_ids {
              value = []
            }
          
            foreach ($rows) {
              each as $r {
                conditional {
                  if ($r.id != $winner.id) {
                    array.push $removed_ids {
                      value = $r.id
                    }
                  
                    conditional {
                      if ($input.dry_run == false) {
                        db.del journey_cell {
                          field_name = "id"
                          field_value = $r.id
                        }
                      
                        var.update $deleted_count {
                          value = ($deleted_count + 1)
                        }
                      }
                    }
                  }
                }
              }
            }
          
            array.push $planned {
              value = {
                group      : $meta
                kept_id    : $winner.id
                removed_ids: $removed_ids
                reason     : "Winner picked by tier '" ~ $tier ~ "'."
              }
            }
          }
        }
      }
    }

    // LINK-1 story 06 — a removed duplicate's links MOVE to the kept cell, so the cell keeps its links. A link the
    // kept cell already has (same target), or one an earlier removed duplicate already moved there, is dropped
    // instead, so (cell, target) stays unique. When a dropped link carries a label and the link that stays has none, the label is
    // copied onto the staying link first (finding 13; labels_kept counts them); if both have labels the kept link's label stays. Pass 1 decides and records the answer on each row; pass 2 branches
    // only on that row's own field (CLAUDE.md: never branch on a var updated in the same loop). The counts are taken in
    // pass 1, and pass 2's writes run in ONE transaction, so the links either all move or none do (Opus review). The
    // cell deletes above are not in that transaction; a failure between the two leaves orphan links, which the nightly
    // integrity audit reports and ops/clean_link_orphans removes.
    var $link_moves {
      value = []
    }

    var $moved_keys {
      value = {}
    }

    var $links_moved {
      value = 0
    }

    var $links_dropped {
      value = 0
    }

    var $labels_kept {
      value = 0
    }

    conditional {
      if ($input.dry_run == false) {
        foreach ($planned) {
          each as $p {
            var $kept {
              value = $p.kept_id
            }

            foreach ($p.removed_ids) {
              each as $rid {
                db.query journey_link {
                  where = $db.journey_link.source_cell == $rid
                  return = {type: "list"}
                } as $lost_links

                foreach ($lost_links) {
                  each as $lk {
                    var $lk_target {
                      value = $lk.target_map
                    }

                    db.query journey_link {
                      where = $db.journey_link.source_cell == $kept && $db.journey_link.target_map == $lk_target
                      return = {type: "count"}
                    } as $kept_has

                    var $kept_text {
                      value = $kept|to_text
                    }

                    var $target_text {
                      value = $lk_target|to_text
                    }

                    var $move_key {
                      value = "k:" ~ $kept_text ~ "::" ~ $target_text
                    }

                    var $already_moved {
                      value = $moved_keys|get:$move_key:null
                    }

                    var $am_obj {
                      value = $already_moved ?? {}
                    }

                    var $am_id {
                      value = $am_obj|get:"link_id":0
                    }

                    var $am_label {
                      value = ($am_obj|get:"label":"") ?? ""
                    }

                    db.query journey_link {
                      where = $db.journey_link.source_cell == $kept && $db.journey_link.target_map == $lk_target
                      return = {type: "single"}
                    } as $kept_row

                    var $kept_row_id {
                      value = $kept_row|get:"id":0
                    }

                    var $kept_label {
                      value = ($kept_row|get:"label":"") ?? ""
                    }

                    var $drop_it {
                      value = $kept_has > 0 || $already_moved != null
                    }

                    // Which link ends up on the kept cell for this target, and what label it carries so far. A link
                    // already moved or label-copied earlier in this run wins over the stored one (it holds the newer label).
                    var $tgt_id {
                      value = ($am_id != 0) ? $am_id : $kept_row_id
                    }

                    var $tgt_label {
                      value = ($am_id != 0) ? $am_label : $kept_label
                    }

                    var $my_label {
                      value = ($lk.label ?? "")
                    }

                    // The label rule: the kept link keeps its own label; only an EMPTY kept label takes the dropped link's.
                    var $copy_it {
                      value = $drop_it && ($tgt_id != 0) && ($tgt_label == "") && ($my_label != "")
                    }

                    var $base_label {
                      value = $drop_it ? $tgt_label : $my_label
                    }

                    var $entry_label {
                      value = $copy_it ? $my_label : $base_label
                    }

                    var $entry_id {
                      value = $drop_it ? $tgt_id : $lk.id
                    }

                    var $entry {
                      value = {link_id: $entry_id, label: $entry_label}
                    }

                    array.push $link_moves {
                      value = {link_id: $lk.id, kept_id: $kept, drop: $drop_it, copy: $copy_it, copy_to: $tgt_id, copy_label: $my_label}
                    }

                    var $drop_n {
                      value = $drop_it|to_int
                    }

                    var $copy_n {
                      value = $copy_it|to_int
                    }

                    var.update $links_dropped {
                      value = $links_dropped + $drop_n
                    }

                    var.update $links_moved {
                      value = $links_moved + 1 - $drop_n
                    }

                    var.update $labels_kept {
                      value = $labels_kept + $copy_n
                    }

                    var.update $moved_keys {
                      value = $moved_keys|set:$move_key:$entry
                    }
                  }
                }
              }
            }
          }
        }

        db.transaction {
          stack {
            foreach ($link_moves) {
              each as $mv {
                conditional {
                  if ($mv.drop == true) {
                    conditional {
                      if ($mv.copy == true) {
                        db.patch journey_link {
                          field_name = "id"
                          field_value = $mv.copy_to
                          data = {label: $mv.copy_label}
                        } as $label_kept
                      }
                    }

                    db.del journey_link {
                      field_name = "id"
                      field_value = $mv.link_id
                    }
                  }

                  else {
                    db.patch journey_link {
                      field_name = "id"
                      field_value = $mv.link_id
                      data = {source_cell: $mv.kept_id}
                    } as $moved
                  }
                }
              }
            }
          }
        }

        conditional {
          if (($link_moves|count) > 0) {
            function.run "ops/log_event" {
              input = {feature: "LINK-1", step: "link.moved_with_dedupe", outcome: "success", severity: "info", user_id: $auth.id, account_id: 0, entity_type: "journey_link", entity_id: 0, correlation_id: "", error_code: "", duration_ms: 0, message: "Links on removed duplicate cells were moved to the kept cell.", metadata: {moved: $links_moved, dropped: $links_dropped, labels_kept: $labels_kept}}
            } as $_moves_logged
          }
        }
      }
    }

    var $mode_label {
      value = "applied"
    }
  
    conditional {
      if ($input.dry_run) {
        var.update $mode_label {
          value = "dry_run"
        }
      }
    }
  }

  response = {
    mode             : $mode_label
    groups_processed : $keys_with_dupes|count
    rows_deleted     : $deleted_count
    links_moved      : $links_moved
    links_dropped    : $links_dropped
    labels_kept      : $labels_kept
    planned_deletions: $planned
    ambiguous_groups : $ambiguous
    ran_at           : "now"
  }
}
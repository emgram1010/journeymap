// PUB-1 (US-PUB-1-03) — Reads a map's live work definition and returns
// the frozen snapshot shape that gets stored on a version row and hashed
// by pub/canonical_hash.
//
// This is also what pub/evaluate_readiness runs over, so the gate and the
// frozen version can never disagree about what they looked at.
//
// Array order is fixed here because the canonical hash takes array order
// as given — unstable ordering would make the same map hash differently
// and break stale detection. Stages and rows go by display_order then id;
// links by id.
//
// CELLS ARE ORDERED BY KEY, NOT BY ID (changed in the PUB-1 review pass).
// They used to come straight out of a `sort = {stage: "asc", lens: "asc"}`
// query, i.e. ordered by database id. That made the hash depend on ids
// rather than on content: delete a row and re-add it with the same key and
// it gets a new, higher id, so the cells re-sort and the map hashes
// differently even though nothing a user can see has changed. Emitting them
// by walking the already-ordered stages × rows means the order follows the
// definition itself, which is what "same content, same hash" requires.
//
// Shape mirrors webapp/protype-2/src/versionHash.ts's MapSnapshot.
//
// BRIEF-1 (US-BRIEF-1-03) adds the task brief: stage_briefs (each stage's
// goal and Description text) and cell_briefs (each work cell's free text
// and travelling fields), filtered by pub/brief_fields and by the
// architect's unchecked fields in journey_lens_brief. Both arrays are
// left out when empty, and schema_version is not changed (Epic-28 S-9).
function "pub/build_map_snapshot" {
  description = "Builds the frozen work-definition snapshot for one map: title, stages, rows, work cells, links."

  input {
    int journey_map_id filters=min:1
  }

  stack {
    db.get journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
    } as $map

    precondition ($map != null) {
      error_type = "notfound"
      error = "Journey map not found"
    }

    db.query journey_stage {
      where = $db.journey_stage.journey_map == $input.journey_map_id
      sort = {display_order: "asc", id: "asc"}
      return = {type: "list"}
    } as $stage_rows

    db.query journey_lens {
      where = $db.journey_lens.journey_map == $input.journey_map_id
      sort = {display_order: "asc", id: "asc"}
      return = {type: "list"}
    } as $lens_rows

    // journey_stage_owner has no journey_map column (STAGE-1's side-table
    // workaround), so it is read whole and matched by stage id. The table
    // holds one row per OWNED stage across all maps — small by design.
    db.query journey_stage_owner {
      return = {type: "list"}
    } as $owner_rows

    var $owner_by_stage {
      value = {}
    }

    foreach ($owner_rows) {
      each as $owner_row {
        var $owner_stage_key {
          value = $owner_row.journey_stage|to_text
        }

        var.update $owner_by_stage {
          value = $owner_by_stage|set:$owner_stage_key:$owner_row.owner_lens_id
        }
      }
    }

    // ── Rows (lenses) ────────────────────────────────────────────────────
    var $lenses {
      value = []
    }

    // COMM-1 story 03 - which lens ids are the Communication row, keyed "k:" + id (never an empty key).
    var $comm_lens_slots {
      value = {}
    }

    // COMM-1 story 03 - every saved rule with its stage key, collected in the cell loop, emitted in order below.
    var $comm_flat {
      value = []
    }

    var $lens_key_by_id {
      value = {}
    }

    var $lens_works_by_id {
      value = {}
    }

    // BRIEF-1 — every lens id of this map, for the journey_lens_brief
    // query below. Seeded with -1 so the `in` list is never empty.
    var $lens_ids {
      value = [-1]
    }

    foreach ($lens_rows) {
      each as $lens_row {
        // Reuses STAGE-1's resolver so the "does this row do planned work?"
        // rule lives in exactly one place on the backend.
        function.run "does_planned_work" {
          input = {
            journey_lens_id: $lens_row.id
            actor_type     : $lens_row.actor_type
          }
        } as $work_result

        var $lens_id_key {
          value = $lens_row.id|to_text
        }

        var $lens_key {
          value = $lens_row.key ?? ""
        }

        var.update $lens_key_by_id {
          value = $lens_key_by_id|set:$lens_id_key:$lens_key
        }

        var.update $lens_works_by_id {
          value = $lens_works_by_id|set:$lens_id_key:$work_result.does_planned_work
        }

        array.push $lens_ids {
          value = $lens_row.id
        }

        // COMM-1 story 03 - the Communication row is NOT a row of the frozen work definition: it does no
        // work, owns nothing, and its rules travel in their own `communication` block below. Keeping it out
        // of lenses[] is what makes a map that has the row but no rules hash exactly as before.
        conditional {
          if ($lens_row.template_key != "communication-v1") {
            array.push $lenses {
              value = {
                key              : $lens_key
                label            : $lens_row.label ?? ""
                actor_type       : $lens_row.actor_type ?? ""
                does_planned_work: $work_result.does_planned_work
              }
            }
          }
        }

        conditional {
          if ($lens_row.template_key == "communication-v1") {
            var $comm_lens_slot {
              value = "k:" ~ $lens_id_key
            }

            var.update $comm_lens_slots {
              value = $comm_lens_slots|set:$comm_lens_slot:true
            }
          }
        }
      }
    }

    // ── Stages ───────────────────────────────────────────────────────────
    var $stages {
      value = []
    }

    var $stage_key_by_id {
      value = {}
    }

    // BRIEF-1 — stage goal by "k:" + stage key. Prefixed so a key is never
    // empty: `|get:""` returns the whole object (CLAUDE.md).
    var $goal_by_stage {
      value = {}
    }

    foreach ($stage_rows) {
      each as $stage_row {
        var $stage_id_key {
          value = $stage_row.id|to_text
        }

        var $stage_key {
          value = $stage_row.key ?? ""
        }

        var.update $stage_key_by_id {
          value = $stage_key_by_id|set:$stage_id_key:$stage_key
        }

        var $goal_slot {
          value = "k:" ~ $stage_key
        }

        var $goal_text {
          value = ($stage_row.stage_goal ?? "")|to_text|trim
        }

        var.update $goal_by_stage {
          value = $goal_by_stage|set:$goal_slot:$goal_text
        }

        var $owner_lens_id {
          value = $owner_by_stage|get:$stage_id_key:null
        }

        var $owner_lens_key {
          value = null
        }

        conditional {
          if ($owner_lens_id != null) {
            var $owner_lens_id_key {
              value = $owner_lens_id|to_text
            }

            var.update $owner_lens_key {
              value = $lens_key_by_id|get:$owner_lens_id_key:null
            }
          }
        }

        array.push $stages {
          value = {
            key           : $stage_key
            label         : $stage_row.label ?? ""
            owner_lens_key: $owner_lens_key
          }
        }
      }
    }

    // ── Cells ────────────────────────────────────────────────────────────
    db.query journey_cell {
      where = $db.journey_cell.journey_map == $input.journey_map_id
      return = {type: "list"}
    } as $cell_rows

    var $cell_location_by_id {
      value = {}
    }

    // Prepared cells are parked in a map keyed "stage_key\0lens_key" and
    // emitted in definition order further down, so the output order never
    // depends on row ids. NUL is the separator because it cannot appear in
    // a key.
    var $prepared_cell_by_slot {
      value = {}
    }

    // BRIEF-1 — every cell's free text and fields, by "k:" + stage key +
    // "::" + lens key, read back while emitting the brief in map order.
    var $brief_source_by_slot {
      value = {}
    }

    foreach ($cell_rows) {
      each as $cell_row {
        var $cell_stage_id_key {
          value = $cell_row.stage|to_text
        }

        var $cell_lens_id_key {
          value = $cell_row.lens|to_text
        }

        var $cell_stage_key {
          value = $stage_key_by_id|get:$cell_stage_id_key:null
        }

        var $cell_lens_key {
          value = $lens_key_by_id|get:$cell_lens_id_key:null
        }

        var $cell_id_key {
          value = $cell_row.id|to_text
        }

        // Every cell gets a location entry — links hang off cells that are
        // not necessarily work cells.
        conditional {
          if ($cell_stage_key != null && $cell_lens_key != null) {
            var.update $cell_location_by_id {
              value = $cell_location_by_id|set:$cell_id_key:({}|set:"stage_key":$cell_stage_key|set:"lens_key":$cell_lens_key)
            }

            var $brief_slot {
              value = "k:" ~ $cell_stage_key ~ "::" ~ $cell_lens_key
            }

            var.update $brief_source_by_slot {
              value = $brief_source_by_slot|set:$brief_slot:({}|set:"content":$cell_row.content|set:"actor_fields":$cell_row.actor_fields)
            }
          }
        }

        var $cell_does_work {
          value = $lens_works_by_id|get:$cell_lens_id_key:false
        }

        conditional {
          if ($cell_stage_key != null && $cell_lens_key != null && $cell_does_work == true) {
            // "Touched" matches AUTH-1's cellHasAnyContent exactly: freeform
            // content or ANY actor field. Duration is deliberately NOT a
            // signal — an untouched decimal column reads as 0, not null, so
            // it would mark every empty cell as started (AUTH-1 bug #4).
            var $has_content {
              value = ($cell_row.content != null && $cell_row.content != "")
            }

            conditional {
              if ($cell_row.actor_fields != null) {
                var $field_values {
                  value = $cell_row.actor_fields|values
                }

                foreach ($field_values) {
                  each as $field_value {
                    conditional {
                      if ($field_value != null) {
                        var $field_text {
                          value = $field_value|to_text|trim
                        }

                        conditional {
                          if ($field_text != "") {
                            var.update $has_content {
                              value = true
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }

            conditional {
              if ($has_content == true) {
                var $task {
                  value = $cell_row.actor_fields.task_objective ?? null
                }

                var $done_when {
                  value = $cell_row.actor_fields.success_criteria ?? null
                }

                // TIME-1's converter, passed as text so "not set" and "0"
                // stay distinguishable (see duration_to_minutes' header).
                var $duration_text {
                  value = ""
                }

                conditional {
                  if ($cell_row.time_duration_value != null) {
                    var.update $duration_text {
                      value = $cell_row.time_duration_value|to_text
                    }
                  }
                }

                function.run "duration_to_minutes" {
                  input = {
                    value_text: $duration_text
                    unit      : $cell_row.time_duration_unit
                  }
                } as $duration_result

                var $slot_key {
                  value = $cell_stage_key ~ "\u0000" ~ $cell_lens_key
                }

                var.update $prepared_cell_by_slot {
                  value = $prepared_cell_by_slot|set:$slot_key:({}|set:"stage_key":$cell_stage_key|set:"lens_key":$cell_lens_key|set:"task":$task|set:"done_when":$done_when|set:"duration_minutes":$duration_result.minutes)
                }
              }
            }
          }
        }

        // COMM-1 story 03 - a Communication cell: keep its rules, with the stage they sit on. The condition
        // reads only variables declared fresh in this iteration (never one updated earlier in it).
        var $cell_comm_slot {
          value = "k:" ~ $cell_lens_id_key
        }

        var $cell_is_comm {
          value = $comm_lens_slots|get:$cell_comm_slot:null
        }

        conditional {
          if ($cell_is_comm == true && $cell_stage_key != null) {
            var $comm_cell_fields {
              value = ($cell_row.actor_fields == "") ? {} : $cell_row.actor_fields
            }

            var $comm_cell_rules {
              value = ($comm_cell_fields|get:"rules":[])
            }

            foreach ($comm_cell_rules) {
              each as $comm_cell_rule {
                array.push $comm_flat {
                  value = {stage_key: $cell_stage_key, rule: $comm_cell_rule}
                }
              }
            }
          }
        }
      }
    }

    // Emit in definition order: every stage, and within it every row, in the
    // order the map itself presents them.
    var $cells {
      value = []
    }

    foreach ($stages) {
      each as $ordered_stage {
        foreach ($lenses) {
          each as $ordered_lens {
            var $lookup_slot {
              value = $ordered_stage.key ~ "\u0000" ~ $ordered_lens.key
            }

            var $prepared_cell {
              value = $prepared_cell_by_slot|get:$lookup_slot:null
            }

            conditional {
              if ($prepared_cell != null) {
                array.push $cells {
                  value = $prepared_cell
                }
              }
            }
          }
        }
      }
    }

    // ── Links ────────────────────────────────────────────────────────────
    db.query journey_link {
      where = $db.journey_link.source_map == $input.journey_map_id
      sort = {id: "asc"}
      return = {type: "list"}
    } as $link_rows

    var $links {
      value = []
    }

    foreach ($link_rows) {
      each as $link_row {
        var $link_cell_key {
          value = $link_row.source_cell|to_text
        }

        var $link_location {
          value = $cell_location_by_id|get:$link_cell_key:null
        }

        // LINK-1 story 07 (decision L-2): the label travels with the version so running work can show it, but it
        // is NOT part of the version hash (pub/canonical_hash and versionHash.ts build the hash field by field and
        // do not read it). A label-only rename therefore shows no unpublished change; the next Publish version
        // carries the new label.
        var $link_label {
          value = $link_row.label ?? ""
        }

        conditional {
          if ($link_location != null) {
            array.push $links {
              value = {
                stage_key    : $link_location.stage_key
                lens_key     : $link_location.lens_key
                link_type    : $link_row.link_type ?? ""
                target_map_id: $link_row.target_map ?? 0
                label        : $link_label
              }
            }
          }
        }
      }
    }

    // ── BRIEF-1 (US-BRIEF-1-03) — the task brief ─────────────────────────
    // Which fields travel comes from ONE list (pub/brief_fields); which the
    // architect unchecked comes from journey_lens_brief (D-2, D-6). Private
    // fields are not in the list, so they never travel (D-3). Free text
    // travels but never creates tasks (D-4): cells[] above is untouched.
    // Text over 2,000 characters is reported in brief_issues (D-5).
    //
    // Lookups use prefixed keys ("k:", "f:", "a:") so no key is ever empty,
    // and every `|get` with a variable key treats null as "absent" (its
    // default is ignored — CLAUDE.md). Conditions inside loops read only
    // the loop item or a var declared fresh in the same iteration.
    function.run "pub/brief_fields" {
      input = {}
    } as $brief_list

    var $brief_audiences {
      value = $brief_list.audiences ?? {}
    }

    var $brief_locked_list {
      value = $brief_list.locked_keys ?? []
    }

    var $locked_by_key {
      value = {}
    }

    foreach ($brief_locked_list) {
      each as $locked_key {
        var $locked_slot {
          value = "f:" ~ ($locked_key|to_text)
        }

        var.update $locked_by_key {
          value = $locked_by_key|set:$locked_slot:true
        }
      }
    }

    var $brief_actor_list {
      value = $brief_list.actor_types ?? []
    }

    var $listed_actor {
      value = {}
    }

    foreach ($brief_actor_list) {
      each as $listed_type {
        var $listed_slot {
          value = "a:" ~ ($listed_type|to_text)
        }

        var.update $listed_actor {
          value = $listed_actor|set:$listed_slot:true
        }
      }
    }

    // The architect's unchecked fields, by "k:" + lens key.
    db.query journey_lens_brief {
      where = $db.journey_lens_brief.journey_lens in $lens_ids
      return = {type: "list"}
    } as $brief_rows

    var $hidden_by_lens_key {
      value = {}
    }

    foreach ($brief_rows) {
      each as $brief_row {
        var $br_lens_id_key {
          value = $brief_row.journey_lens|to_text
        }

        var $br_lens_key {
          value = ($lens_key_by_id|get:$br_lens_id_key:null) ?? ""
        }

        var $br_lens_slot {
          value = "k:" ~ $br_lens_key
        }

        var $br_hidden_list {
          value = $brief_row.hidden_fields ?? []
        }

        var $br_hidden_map {
          value = {}
        }

        foreach ($br_hidden_list) {
          each as $hidden_key {
            var $hidden_slot {
              value = "f:" ~ ($hidden_key|to_text)
            }

            var.update $br_hidden_map {
              value = $br_hidden_map|set:$hidden_slot:true
            }
          }
        }

        var.update $hidden_by_lens_key {
          value = $hidden_by_lens_key|set:$br_lens_slot:$br_hidden_map
        }
      }
    }

    // The Description row (key "description") holds the stage-level text,
    // and its entry also holds the stage goal's checkbox (Epic-28 S-7).
    var $desc_hidden {
      value = ($hidden_by_lens_key|get:"k:description":null) ?? {}
    }

    var $desc_text_hidden {
      value = ($desc_hidden|get:"f:content":null) != null
    }

    var $goal_hidden {
      value = ($desc_hidden|get:"f:stage_goal":null) != null
    }

    var $brief_issues {
      value = []
    }

    // ── Stage briefs, in stage order ──
    var $stage_briefs {
      value = []
    }

    foreach ($stages) {
      each as $brief_stage {
        var $bs_goal_slot {
          value = "k:" ~ $brief_stage.key
        }

        var $bs_goal_raw {
          value = ($goal_by_stage|get:$bs_goal_slot:null) ?? ""
        }

        var $bs_goal {
          value = $goal_hidden ? "" : $bs_goal_raw
        }

        var $bs_desc_slot {
          value = "k:" ~ $brief_stage.key ~ "::description"
        }

        var $bs_desc_source {
          value = ($brief_source_by_slot|get:$bs_desc_slot:null) ?? {}
        }

        var $bs_desc_raw {
          value = (($bs_desc_source|get:"content":"") ?? "")|to_text|trim
        }

        var $bs_desc {
          value = $desc_text_hidden ? "" : $bs_desc_raw
        }

        var $bs_has {
          value = ($bs_goal != "") || ($bs_desc != "")
        }

        conditional {
          if ($bs_has) {
            array.push $stage_briefs {
              value = {
                stage_key  : $brief_stage.key
                goal       : $bs_goal
                description: $bs_desc
              }
            }
          }
        }

        var $bs_goal_length {
          value = $bs_goal|strlen
        }

        var $bs_desc_length {
          value = $bs_desc|strlen
        }

        var $bs_goal_message {
          value = "The stage goal of \"" ~ $brief_stage.label ~ "\" is " ~ ($bs_goal_length|to_text) ~ " characters. The limit is 2000. Shorten it, then publish again."
        }

        var $bs_desc_message {
          value = "The Description text of stage \"" ~ $brief_stage.label ~ "\" is " ~ ($bs_desc_length|to_text) ~ " characters. The limit is 2000. Shorten it, then publish again."
        }

        conditional {
          if ($bs_goal_length > 2000) {
            array.push $brief_issues {
              value = {
                stage_key: $brief_stage.key
                lens_key : "description"
                field    : "stage_goal"
                length   : $bs_goal_length
                message  : $bs_goal_message
              }
            }
          }
        }

        conditional {
          if ($bs_desc_length > 2000) {
            array.push $brief_issues {
              value = {
                stage_key: $brief_stage.key
                lens_key : "description"
                field    : "content"
                length   : $bs_desc_length
                message  : $bs_desc_message
              }
            }
          }
        }
      }
    }

    // ── Cell briefs, stage by stage, row by row (map order) ──
    // A row qualifies if it is not the Description row and it either plans
    // work or its actor type has fields in the list (handoff, vendor...).
    // Fields are sorted by key so the same content always hashes the same.
    var $cell_briefs {
      value = []
    }

    foreach ($stages) {
      each as $cb_stage {
        foreach ($lenses) {
          each as $cb_lens {
            var $cl_actor {
              value = ($cb_lens.actor_type ?? "")|to_text
            }

            var $cl_actor_slot {
              value = "a:" ~ $cl_actor
            }

            var $cl_actor_listed {
              value = ($listed_actor|get:$cl_actor_slot:null) != null
            }

            var $cl_works {
              value = $cb_lens.does_planned_work == true
            }

            var $cl_qualifies {
              value = ($cb_lens.key != "description") && ($cl_works || $cl_actor_listed)
            }

            var $cl_slot {
              value = "k:" ~ $cb_stage.key ~ "::" ~ $cb_lens.key
            }

            var $cl_source {
              value = ($brief_source_by_slot|get:$cl_slot:null) ?? {}
            }

            var $cl_lens_slot {
              value = "k:" ~ $cb_lens.key
            }

            var $cl_hidden {
              value = ($hidden_by_lens_key|get:$cl_lens_slot:null) ?? {}
            }

            var $cl_note_hidden {
              value = ($cl_hidden|get:"f:content":null) != null
            }

            var $cl_note_raw {
              value = (($cl_source|get:"content":"") ?? "")|to_text|trim
            }

            var $cl_note {
              value = ($cl_qualifies && !$cl_note_hidden) ? $cl_note_raw : ""
            }

            var $cl_fields_raw {
              value = ($cl_source|get:"actor_fields":null) ?? {}
            }

            // An untouched json column can read as "" — treat it as no fields.
            var $cl_fields_obj {
              value = ($cl_fields_raw == "") ? {} : $cl_fields_raw
            }

            // Rows that do not qualify skip the field loop entirely.
            var $cl_field_keys {
              value = ($cl_qualifies ? ($cl_fields_obj|keys) : [])
            }

            var $cl_fields {
              value = []
            }

            foreach ($cl_field_keys) {
              each as $field_key {
                var $fk_text {
                  value = $field_key|to_text
                }

                var $fk_audience_slot {
                  value = $cl_actor ~ "::" ~ $fk_text
                }

                var $fk_audience {
                  value = $brief_audiences|get:$fk_audience_slot:null
                }

                var $fk_flag_slot {
                  value = "f:" ~ $fk_text
                }

                var $fk_locked {
                  value = ($locked_by_key|get:$fk_flag_slot:null) != null
                }

                var $fk_unchecked {
                  value = ($cl_hidden|get:$fk_flag_slot:null) != null
                }

                // Read only listed fields: actor_fields also holds numbers,
                // lists and objects (Epic-28 S-6), which must never reach to_text.
                var $fk_value_raw {
                  value = (($fk_audience != null) ? ($cl_fields_obj|get:$fk_text:null) : "")
                }

                var $fk_value {
                  value = ($fk_value_raw ?? "")|to_text|trim
                }

                // The task line and done-when of a row that plans work already
                // travel as cells[].task / done_when — do not repeat them.
                var $fk_repeat {
                  value = $fk_locked && $cl_works
                }

                var $fk_take {
                  value = $cl_qualifies && ($fk_audience != null) && ($fk_locked || !$fk_unchecked) && !$fk_repeat && ($fk_value != "")
                }

                conditional {
                  if ($fk_take) {
                    array.push $cl_fields {
                      value = {
                        key     : $fk_text
                        audience: $fk_audience
                        value   : $fk_value
                      }
                    }
                  }
                }

                var $fk_length {
                  value = $fk_value|strlen
                }

                var $fk_too_long {
                  value = $fk_take && ($fk_length > 2000)
                }

                var $fk_message {
                  value = "Text in stage \"" ~ $cb_stage.label ~ "\", row \"" ~ $cb_lens.label ~ "\" (" ~ $fk_text ~ ") is " ~ ($fk_length|to_text) ~ " characters. The limit is 2000. Shorten it, then publish again."
                }

                conditional {
                  if ($fk_too_long) {
                    array.push $brief_issues {
                      value = {
                        stage_key: $cb_stage.key
                        lens_key : $cb_lens.key
                        field    : $fk_text
                        length   : $fk_length
                        message  : $fk_message
                      }
                    }
                  }
                }
              }
            }

            var $cl_sorted_fields {
              value = $cl_fields|sort:"key":"text":true
            }

            var $cl_field_count {
              value = $cl_sorted_fields|count
            }

            var $cl_has {
              value = ($cl_note != "") || ($cl_field_count > 0)
            }

            conditional {
              if ($cl_has) {
                array.push $cell_briefs {
                  value = {
                    stage_key: $cb_stage.key
                    lens_key : $cb_lens.key
                    note     : $cl_note
                    fields   : $cl_sorted_fields
                  }
                }
              }
            }

            var $cl_note_length {
              value = $cl_note|strlen
            }

            var $cl_note_message {
              value = "Text in stage \"" ~ $cb_stage.label ~ "\", row \"" ~ $cb_lens.label ~ "\" is " ~ ($cl_note_length|to_text) ~ " characters. The limit is 2000. Shorten it, then publish again."
            }

            conditional {
              if ($cl_note_length > 2000) {
                array.push $brief_issues {
                  value = {
                    stage_key: $cb_stage.key
                    lens_key : $cb_lens.key
                    field    : "content"
                    length   : $cl_note_length
                    message  : $cl_note_message
                  }
                }
              }
            }
          }
        }
      }
    }

    // ── MAPKIND-1 (US-MAPKIND-1-03) — a knowledge map's full text ───────
    // A published knowledge map is a person's sign-off, so its version holds
    // every word that was signed: each stage goal (lens_key "_goal"), then
    // each row's text, in map order. The brief's display checkboxes are NOT
    // applied: they decide what a screen shows, not what was approved.
    // Action maps skip this and keep exactly their old snapshot and hash.
    // The kind comes from map/kind_of (the one rule; no row = action).
    function.run "map/kind_of" {
      input = {map_ids: [$input.journey_map_id]}
    } as $snap_kind

    var $snap_kind_key {
      value = $input.journey_map_id|to_text
    }

    var $is_knowledge {
      value = ((($snap_kind.kinds|get:$snap_kind_key:null) ?? "action") == "knowledge")
    }

    var $knowledge_text {
      value = []
    }

    conditional {
      if ($is_knowledge == true) {
        foreach ($stages) {
          each as $kt_stage {
            var $kt_goal_slot {
              value = "k:" ~ $kt_stage.key
            }

            var $kt_goal {
              value = ($goal_by_stage|get:$kt_goal_slot:null) ?? ""
            }

            conditional {
              if ($kt_goal != "") {
                array.push $knowledge_text {
                  value = {
                    stage_key: $kt_stage.key
                    lens_key : "_goal"
                    text     : $kt_goal
                  }
                }
              }
            }

            foreach ($lenses) {
              each as $kt_lens {
                var $kt_slot {
                  value = "k:" ~ $kt_stage.key ~ "::" ~ $kt_lens.key
                }

                var $kt_source {
                  value = ($brief_source_by_slot|get:$kt_slot:null) ?? {}
                }

                var $kt_text {
                  value = (($kt_source|get:"content":"") ?? "")|to_text|trim
                }

                conditional {
                  if ($kt_text != "") {
                    array.push $knowledge_text {
                      value = {
                        stage_key: $kt_stage.key
                        lens_key : $kt_lens.key
                        text     : $kt_text
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    // ── RATE-1 (US-RATE-1-02) — Items row: scaling + rates, schema v2 ──
    // D-1, DECIDED AGAINST THE DRAFT DEFAULT: schema_version becomes 2 only
    // when the map HAS an Items row. Bumping every snapshot would make
    // endpoint 521's stale check (live v2 hash vs. stored v1 hash) report
    // "unpublished changes" on every map ever published, the moment this
    // shipped, with nothing changed. A map with no Items row has no rates,
    // so v1 already says everything true about it.
    var $schema_version {
      value = 1
    }

    var $scaling {
      value = []
    }

    var $rates {
      value = []
    }

    db.query journey_lens {
      where = $db.journey_lens.journey_map == $input.journey_map_id && $db.journey_lens.template_key == "items-v1"
      return = {type: "single"}
    } as $items_lens

    conditional {
      if ($items_lens != null) {
        var.update $schema_version {
          value = 2
        }

        db.query journey_cell {
          where = $db.journey_cell.lens == $items_lens.id
          return = {type: "list"}
        } as $items_cell_rows

        // Seed every stage as per_order with no lines, so a stage whose
        // Items cell is missing still gets a deterministic entry and the
        // lookup below never sees an absent key (|get with a variable key
        // ignores its default — CLAUDE.md).
        var $items_fields_by_stage {
          value = {}
        }

        foreach ($stages) {
          each as $seed_stage {
            var.update $items_fields_by_stage {
              value = $items_fields_by_stage|set:$seed_stage.key:{scales_with: "per_order", lines: []}
            }
          }
        }

        foreach ($items_cell_rows) {
          each as $items_cell_row {
            var $ic_stage_id_key {
              value = $items_cell_row.stage|to_text
            }

            var $ic_stage_key {
              value = $stage_key_by_id|get:$ic_stage_id_key:null
            }

            conditional {
              if ($ic_stage_key != null) {
                var.update $items_fields_by_stage {
                  value = $items_fields_by_stage|set:$ic_stage_key:($items_cell_row.actor_fields ?? {scales_with: "per_order", lines: []})
                }
              }
            }
          }
        }

        // Stage display order, then quantity_key, then method_key —
        // content order, never id order (PUB-1's lesson). A SPACE
        // separates the two sort keys: keys are [a-z0-9-] and trimmed, so
        // a space sorts below every key character and ("a", "z") comes
        // before ("a-b", "c"). NOT "\u0000" — confirmed live that it
        // sorted AFTER "-" (put "item-2" ahead of "item"), so XanoScript
        // does not turn it into a NUL byte.
        foreach ($stages) {
          each as $rate_stage {
            var $stage_fields {
              value = $items_fields_by_stage|get:$rate_stage.key:null
            }

            array.push $scaling {
              value = {
                stage_key  : $rate_stage.key
                scales_with: $stage_fields.scales_with ?? "per_order"
              }
            }

            var $stage_lines {
              value = $stage_fields.lines ?? []
            }

            var $stage_rates {
              value = []
            }

            foreach ($stage_lines) {
              each as $stage_line {
                // An EMPTY minutes box is "no rate", not a rate of 0 — it is
                // omitted here and surfaced by readiness / EST-1. Tested as
                // text because `0 == null` is true in this engine
                // (CLAUDE.md), and 0 minutes is a legitimate rate.
                conditional {
                  if ((($stage_line.minutes_per_unit ?? "")|to_text) != "") {
                    array.push $stage_rates {
                      value = {
                        sort_key        : ($stage_line.item_key ?? "") ~ " " ~ ($stage_line.method_key ?? "")
                        stage_key       : $rate_stage.key
                        quantity_key    : $stage_line.item_key ?? ""
                        method_key      : $stage_line.method_key ?? ""
                        minutes_per_unit: ($stage_line.minutes_per_unit|number_format:2:".":"")|to_decimal
                        source          : "seed"
                      }
                    }
                  }
                }
              }
            }

            var $sorted_stage_rates {
              value = $stage_rates|sort:"sort_key":"text":true
            }

            foreach ($sorted_stage_rates) {
              each as $sorted_rate {
                array.push $rates {
                  value = {
                    stage_key       : $sorted_rate.stage_key
                    quantity_key    : $sorted_rate.quantity_key
                    method_key      : $sorted_rate.method_key
                    minutes_per_unit: $sorted_rate.minutes_per_unit
                    source          : $sorted_rate.source
                  }
                }
              }
            }
          }
        }
      }
    }

    var $snapshot {
      value = {
        schema_version: $schema_version
        title         : $map.title ?? ""
        stages        : $stages
        lenses        : $lenses
        cells         : $cells
        links         : $links
      }
    }

    // v1 snapshots keep exactly their old shape — no empty new keys.
    conditional {
      if ($schema_version == 2) {
        var.update $snapshot {
          value = $snapshot|set:"scaling":$scaling|set:"rates":$rates
        }
      }
    }

    // BRIEF-1 — added only when non-empty, so a map with no brief content
    // keeps exactly its old snapshot and its old hash.
    var $stage_brief_count {
      value = $stage_briefs|count
    }

    var $cell_brief_count {
      value = $cell_briefs|count
    }

    conditional {
      if ($stage_brief_count > 0) {
        var.update $snapshot {
          value = $snapshot|set:"stage_briefs":$stage_briefs
        }
      }
    }

    conditional {
      if ($cell_brief_count > 0) {
        var.update $snapshot {
          value = $snapshot|set:"cell_briefs":$cell_briefs
        }
      }
    }

    // MAPKIND-1 — present only for a knowledge map with text.
    var $knowledge_text_count {
      value = $knowledge_text|count
    }

    conditional {
      if ($knowledge_text_count > 0) {
        var.update $snapshot {
          value = $snapshot|set:"knowledge_text":$knowledge_text
        }
      }
    }

    // ── COMM-1 story 03 - the rules, frozen with the version ─────────────────────
    // Stage by stage in the map's order, then by rule_key, so the same rules always give the same bytes.
    // Every field is copied into a fresh object in a fixed order (the hash order). Twin: snapshotBlock.ts.
    // NO RULES = NO BLOCK: the count is taken into an int and compared with > 0, never with null
    // ([] == null is TRUE in this engine, CLAUDE.md), so every map without rules keeps its old hash.
    var $communication {
      value = []
    }

    foreach ($stages) {
      each as $comm_stage {
        var $stage_rules {
          value = []
        }

        foreach ($comm_flat) {
          each as $comm_item {
            conditional {
              if ($comm_item.stage_key == $comm_stage.key) {
                array.push $stage_rules {
                  value = $comm_item.rule
                }
              }
            }
          }
        }

        var $sorted_stage_rules {
          value = $stage_rules|sort:"rule_key":"text":true
        }

        foreach ($sorted_stage_rules) {
          each as $sr {
            var $sr_rule_key {
              value = (($sr|get:"rule_key":"") ?? "")|to_text
            }

            var $sr_kind {
              value = (($sr|get:"kind":"") ?? "")|to_text
            }

            var $sr_trigger {
              value = (($sr|get:"trigger":"") ?? "")|to_text
            }

            var $sr_reason {
              value = (($sr|get:"reason_code":"") ?? "")|to_text
            }

            var $sr_audience {
              value = (($sr|get:"audience":"") ?? "")|to_text
            }

            var $sr_action {
              value = (($sr|get:"expected_action":"") ?? "")|to_text
            }

            var $sr_urgency {
              value = (($sr|get:"urgency":"") ?? "")|to_text
            }

            var $sr_topic {
              value = (($sr|get:"topic":"") ?? "")|to_text
            }

            var $sr_message {
              value = (($sr|get:"message":"") ?? "")|to_text
            }

            array.push $communication {
              value = {
                stage_key      : $comm_stage.key
                rule_key       : $sr_rule_key
                kind           : $sr_kind
                trigger        : $sr_trigger
                reason_code    : $sr_reason
                audience       : $sr_audience
                expected_action: $sr_action
                urgency        : $sr_urgency
                topic          : $sr_topic
                message        : $sr_message
              }
            }
          }
        }
      }
    }

    var $comm_rule_count {
      value = $communication|count
    }

    conditional {
      if ($comm_rule_count > 0) {
        var.update $snapshot {
          value = $snapshot|set:"communication":$communication
        }
      }
    }
  }

  // brief_issues lists brief text over the length limit. It is NOT part of
  // the snapshot; Publish version (api 201) refuses while it is non-empty.
  response = {snapshot: $snapshot, brief_issues: $brief_issues}
}

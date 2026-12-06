// LINK-1 story 06 — the one-time cleanup of orphan links (rows from before this story whose source map, target map or source cell is gone). Which rows are orphans is decided ONLY by ops/link_orphans. A link whose source cell sits on a DIFFERENT map (cell_on_other_map) is REPORT ONLY: it is listed but never deleted here, a person decides. A DRY RUN by default: it lists what it would remove and writes nothing. It deletes only when dry_run is false AND confirm is true, each row by its own id, then logs link.orphans_removed with the ids. Run it for real only after the founder's yes; check the result with a separate ops/link_orphans call, not by trusting this function's own count.
function "ops/clean_link_orphans" {
  input {
    bool dry_run?=true
    bool confirm?
  }

  stack {
    function.run "ops/link_orphans" {
      input = {}
    } as $found

    var $will_delete {
      value = $input.dry_run == false && $input.confirm == true
    }

    var $removed_ids {
      value = []
    }

    var $review_only_count {
      value = 0
    }

    conditional {
      if ($will_delete == true) {
        foreach ($found.orphans) {
          each as $o {
            conditional {
              if ($o.cell_on_other_map == true) {
                var.update $review_only_count {
                  value = $review_only_count + 1
                }
              }

              else {
                db.del journey_link {
                  field_name = "id"
                  field_value = $o.link_id
                }

                array.push $removed_ids {
                  value = $o.link_id
                }
              }
            }
          }
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.orphans_removed", outcome: "success", severity: "info", user_id: 0, account_id: 0, entity_type: "journey_link", entity_id: 0, correlation_id: "", error_code: "", duration_ms: 0, message: "Orphan links removed by the one-time cleanup.", metadata: {removed_ids: $removed_ids, orphans: $found.orphans}}
        } as $_logged
      }
    }

    var $mode {
      value = $will_delete ? "applied" : "dry_run"
    }
  }

  response = {
    mode         : $mode
    orphan_count : $found.orphan_count
    removed_count: $removed_ids|count
    review_only_count: $review_only_count
    orphans      : $found.orphans
  }
}

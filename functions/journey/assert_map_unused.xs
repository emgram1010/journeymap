// US-DEL-1-01 (2026-10-18) — Is anything depending on this map?
//
// THE ONE PLACE THIS IS DECIDED. Both the map delete (api 22) and the
// architecture cascade (api 69) call it, so there can never be two
// ideas of what "in use" means — the duplication CLAUDE.md singles out
// as the kind that eventually disagrees with itself.
//
// WHY. Deleting a map used to succeed no matter what, leaving a plan
// or a template silently claiming a map that no longer existed. Found
// live on 2026-10-18: one plan and two templates already in that
// state. The symptom is not an error at delete time — it is a
// confusing refusal days later when someone tries to create a job
// ("This plan doesn't use 'that map'").
//
// THE REASON IS NAMED, NOT JUST FLAGGED. "Something uses it" is not
// something anyone can act on, so this returns the NAME of the first
// plan or template that does, and the caller puts it in the message.
//
// JOBS COUNT AS A DEPENDENCY even though they would survive the
// delete (they read the frozen version, not the map — see
// US-DEL-1-02). A map that real work was created from is history, and
// history is not tidied away. Counted through journey_map_version,
// because `work_item` points at a version, never at a map.
//
// LINK-1 story 06 (decision L-1) — LINKS INTO THIS MAP. A live link from another map does NOT block: the
// cascade removes it, and the caller names those maps (linked_from_names) so the person is told. The NEWEST
// published version of another map in the same architecture that still links here DOES block
// (linked_by_published_version): running work could start a job on the deleted map. The architecture delete
// passes skip_link_check, because every map and link in it goes together.
//
// Three counting queries plus two small lookups — no row loading, the
// same shape as planner/workspace_has_history.
function "journey/assert_map_unused" {
  input {
    int journey_map_id filters=min:1

    // LINK-1 story 06: true only from the architecture delete. Omitted = false = check links.
    bool skip_link_check?
  }

  stack {
    // Plans that have accepted this map.
    db.query planner_workspace_map {
      where = $db.planner_workspace_map.journey_map_id == $input.journey_map_id
      return = {type: "list"}
    } as $plan_links

    // Templates that list this map.
    db.query plan_template_map {
      where = $db.plan_template_map.journey_map_id == $input.journey_map_id
      return = {type: "list"}
    } as $template_links

    // Jobs created from any version of this map.
    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id == $input.journey_map_id
      return = {type: "list"}
    } as $versions

    var $version_ids {
      value = []
    }

    foreach ($versions) {
      each as $v {
        array.push $version_ids {
          value = $v.id
        }
      }
    }

    var $job_count {
      value = 0
    }

    conditional {
      if (($version_ids|count) > 0) {
        db.query work_item {
          where = $db.work_item.journey_map_version_id in $version_ids
          return = {type: "count"}
        } as $jobs

        var.update $job_count {
          value = $jobs
        }
      }
    }

    // ── LINK-1 story 06: links into this map ──
    var $linked_from_count {
      value = 0
    }

    var $linked_from_names {
      value = ""
    }

    var $published_link_names {
      value = ""
    }

    conditional {
      if ($input.skip_link_check != true) {
        db.query journey_link {
          where = $db.journey_link.target_map == $input.journey_map_id && $db.journey_link.source_map != $input.journey_map_id
          return = {type: "list"}
        } as $inbound

        var $inbound_map_ids {
          value = [-1]
        }

        foreach ($inbound) {
          each as $in_link {
            array.push $inbound_map_ids {
              value = $in_link.source_map
            }
          }
        }

        db.query journey_map {
          where = $db.journey_map.id in $inbound_map_ids
          return = {type: "list"}
        } as $inbound_maps

        var $inbound_titles {
          value = []
        }

        foreach ($inbound_maps) {
          each as $im {
            array.push $inbound_titles {
              value = $im.title ?? ""
            }
          }
        }

        var.update $linked_from_count {
          value = $inbound|count
        }

        var.update $linked_from_names {
          value = $inbound_titles|join:", "
        }

        // The newest published version of every OTHER map that could name this one: every map in the same
        // architecture (a parent may have removed its live link but not published again) AND every map with a live
        // link into this one, wherever it sits (an Items cell's method can point at a map in another architecture;
        // Opus review of story 06).
        db.get journey_map {
          field_name = "id"
          field_value = $input.journey_map_id
        } as $this_map

        var $arch_id {
          value = ($this_map|get:"journey_architecture":0) ?? 0
        }

        var $arch_map_ids {
          value = [-1]
        }

        var $arch_titles {
          value = {}
        }

        conditional {
          if ($arch_id != 0) {
            db.query journey_map {
              where = $db.journey_map.journey_architecture == $arch_id && $db.journey_map.id != $input.journey_map_id
              return = {type: "list"}
            } as $arch_maps

            foreach ($arch_maps) {
              each as $am {
                array.push $arch_map_ids {
                  value = $am.id
                }

                var $am_key {
                  value = "m:" ~ ($am.id|to_text)
                }

                var $am_title {
                  value = $am.title ?? ""
                }

                var.update $arch_titles {
                  value = $arch_titles|set:$am_key:$am_title
                }
              }
            }
          }
        }

        foreach ($inbound_maps) {
          each as $im2 {
            array.push $arch_map_ids {
              value = $im2.id
            }

            var $im2_key {
              value = "m:" ~ ($im2.id|to_text)
            }

            var $im2_title {
              value = $im2.title ?? ""
            }

            var.update $arch_titles {
              value = $arch_titles|set:$im2_key:$im2_title
            }
          }
        }

        db.query journey_map_version {
          where = $db.journey_map_version.journey_map_id in $arch_map_ids
          sort = {journey_map_version.version_no: "asc"}
          return = {type: "list"}
        } as $arch_versions

        // Sorted oldest first, so the last write per map is its newest version.
        var $newest_by_map {
          value = {}
        }

        foreach ($arch_versions) {
          each as $av {
            var $av_key {
              value = "m:" ~ ($av.journey_map_id|to_text)
            }

            var.update $newest_by_map {
              value = $newest_by_map|set:$av_key:$av
            }
          }
        }

        var $newest_versions {
          value = $newest_by_map|values
        }

        // Keyed by map, so a version with several links here names its map once.
        var $published_set {
          value = {}
        }

        foreach ($newest_versions) {
          each as $nv {
            var $nv_snapshot {
              value = $nv.snapshot ?? {}
            }

            var $nv_links {
              value = ($nv_snapshot|get:"links":null) ?? []
            }

            var $nv_key {
              value = "m:" ~ ($nv.journey_map_id|to_text)
            }

            var $nv_title {
              value = ($arch_titles|get:$nv_key:null) ?? ""
            }

            foreach ($nv_links) {
              each as $sl {
                var $sl_target {
                  value = ($sl|get:"target_map_id":0) ?? 0
                }

                conditional {
                  if ($sl_target == $input.journey_map_id) {
                    var.update $published_set {
                      value = $published_set|set:$nv_key:$nv_title
                    }
                  }
                }
              }
            }
          }
        }

        var.update $published_link_names {
          value = ($published_set|values)|join:", "
        }
      }
    }

    var $ok {
      value = true
    }

    var $reason {
      value = ""
    }

    var $blocker_name {
      value = ""
    }

    // Plans first: the most actionable thing to tell someone, because
    // a plan is where they would go to remove it.
    conditional {
      if (($plan_links|count) > 0) {
        db.get planner_workspace {
          field_name = "id"
          field_value = ($plan_links|first).workspace_id
        } as $plan

        var.update $ok {
          value = false
        }

        var.update $reason {
          value = "in_use_by_plan"
        }

        var.update $blocker_name {
          value = ($plan.name ?? "a plan")
        }
      }
    }

    conditional {
      if ($ok == true && ($template_links|count) > 0) {
        db.get plan_template {
          field_name = "id"
          field_value = ($template_links|first).plan_template_id
        } as $tpl

        var.update $ok {
          value = false
        }

        var.update $reason {
          value = "in_use_by_template"
        }

        var.update $blocker_name {
          value = ($tpl.name ?? "a template")
        }
      }
    }

    conditional {
      if ($ok == true && $job_count > 0) {
        var.update $ok {
          value = false
        }

        var.update $reason {
          value = "has_jobs"
        }

        var.update $blocker_name {
          value = ""
        }
      }
    }

    conditional {
      if ($ok == true && $published_link_names != "") {
        var.update $ok {
          value = false
        }

        var.update $reason {
          value = "linked_by_published_version"
        }

        var.update $blocker_name {
          value = $published_link_names
        }
      }
    }
  }

  response = {
    ok            : $ok
    reason        : $reason
    blocker_name  : $blocker_name
    plan_count    : ($plan_links|count)
    template_count: ($template_links|count)
    job_count     : $job_count
    linked_from_count   : $linked_from_count
    linked_from_names   : $linked_from_names
    published_link_names: $published_link_names
  }
}

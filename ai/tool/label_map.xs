// COP-4 stories 02/04 — the copilot labels a map in this business: what kind it is, how it was made,
// the pages it drew on, and what was general practice vs fitted to this business. It can never mark a
// map "Tested" — only the owner or completed work does that.
// MAPKIND-1 decision 6 (2026-11-27): the kind is now THE one kind (Action / Knowledge), set through
// map/set_kind. The old words still work (insight = knowledge, runnable = action: map/kind_word) and the
// old copilot_map_profile.kind column is no longer written or read. A published map's kind cannot be
// changed by the AI (E-MAPKIND-002), and that refusal stops the label before anything is written.
tool label_map {
  instructions = "Label a map you made or researched: kind ('knowledge' for something to read such as strategy or a how-to, 'action' for a process to plan and run from; only a map that has never been published can change kind), made_by ('copilot_research', 'copilot_strategy' or 'copilot_draft'), sources (JSON array of {title, url} for every page you used - never long quotes), and research_note (which parts are general practice, which were fitted to this business, and anything thin or conflicting). You cannot mark a map tested."

  input {
    int journey_map_id filters=min:1
    text kind? filters=trim
    text made_by? filters=trim
    json sources?
    text research_note? filters=trim

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    function.run "journey/tool_gate" {
      input = {journey_map_id: $input.journey_map_id, ticket: $input.ticket, tool: "label_map", kind: "write"}
    } as $cop1_gate

    function.run "map/kind_word" {
      input = {word: $input.kind}
    } as $kind_word

    var $made_ok {
      value = ($input.made_by == "" || $input.made_by == "copilot_research" || $input.made_by == "copilot_strategy" || $input.made_by == "copilot_draft")
    }

    precondition ($kind_word.ok && $made_ok) {
      error_type = "inputerror"
      error = "kind is action or knowledge; made_by is copilot_research, copilot_strategy or copilot_draft. (E-COP-046)"
    }

    db.query journey_map {
      where = $db.journey_map.id == $input.journey_map_id
      return = {type: "single"}
      output = ["id", "journey_architecture", "account_id"]
    } as $map

    db.query copilot_map_profile {
      where = $db.copilot_map_profile.journey_map_id == $input.journey_map_id
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    // MAPKIND-1: the kind goes through the one setter, BEFORE any label write. A published map's kind
    // is fixed, so a refused change (E-MAPKIND-001 / E-MAPKIND-002) stops the whole label here.
    conditional {
      if ($kind_word.kind != "") {
        function.run "map/set_kind" {
          input = {
            actor         : {user_id: $cop1_gate.user_id, account_id: $cop1_gate.account_id}
            journey_map_id: $input.journey_map_id
            kind          : $kind_word.kind
            is_ai         : true
            correlation_id: ""
          }
        } as $kind_set
      }
    }

    var $new_made {
      value = ($existing|get:"made_by":"copilot_draft")
    }

    conditional {
      if ($input.made_by != "") {
        var.update $new_made {
          value = $input.made_by
        }
      }
    }

    // A field left out keeps what is there (an omitted text input arrives as "").
    var $new_note {
      value = ($existing|get:"research_note":"")
    }

    conditional {
      if ($input.research_note != "") {
        var.update $new_note {
          value = $input.research_note
        }
      }
    }

    var $sources_text {
      value = ($input.sources ?? [])|json_encode
    }

    var $has_sources {
      value = ($sources_text != "[]" && $sources_text != "{}" && $sources_text != "null")
    }

    // COP-7 story 05: sources are a short list of {title, url} - at most 20, title up to 200
    // characters, link up to 500 - so a page's long text can never be stored as a "source".
    // Nothing sent = an empty list (an omitted json input arrives as {}, not []).
    var $sources_first {
      value = $sources_text|substr:0:1
    }

    var $new_sources {
      value = []
    }

    var $title_lens {
      value = [0]
    }

    var $url_lens {
      value = [0]
    }

    conditional {
      if ($has_sources == true && $sources_first == "[") {
        var.update $new_sources {
          value = $input.sources
        }
      }
    }

    foreach ($new_sources) {
      each as $src {
        var $src_title {
          value = ($src|get:"title":"") ?? ""
        }

        var $src_url {
          value = ($src|get:"url":"") ?? ""
        }

        array.push $title_lens {
          value = ($src_title|to_text)|strlen
        }

        array.push $url_lens {
          value = ($src_url|to_text)|strlen
        }
      }
    }

    var $sources_count {
      value = $new_sources|count
    }

    var $max_title {
      value = $title_lens|max
    }

    var $max_url {
      value = $url_lens|max
    }

    var $sources_ok {
      value = (($has_sources == false) || ($sources_first == "[" && $sources_count <= 20 && $max_title <= 200 && $max_url <= 500))
    }

    precondition ($sources_ok) {
      error_type = "inputerror"
      error = "Sources are a short list: up to 20, each a title (up to 200 characters) and a link (up to 500). (E-COP-053)"
    }

    conditional {
      if ($existing_id == 0) {
        db.add copilot_map_profile {
          data = {
            journey_map_id         : $input.journey_map_id
            account_id             : ($map|get:"account_id":0)
            journey_architecture_id: ($map|get:"journey_architecture":0)
            made_by                : $new_made
            sources                : $new_sources
            research_note          : $new_note
            updated_by_user_id     : $cop1_gate.user_id
            updated_at             : "now"
          }
        } as $_added
      }

      else {
        db.patch copilot_map_profile {
          field_name = "id"
          field_value = $existing_id
          data = {made_by: $new_made, research_note: $new_note, updated_by_user_id: $cop1_gate.user_id, updated_at: "now"}
        } as $_patched

        // sources is a json column: a patch MERGES (CLAUDE.md, CRITICAL). To replace the list,
        // clear it first, then write the new one.
        conditional {
          if ($has_sources == true) {
            db.patch copilot_map_profile {
              field_name = "id"
              field_value = $existing_id
              data = {sources: null}
            } as $_cleared

            db.patch copilot_map_profile {
              field_name = "id"
              field_value = $existing_id
              data = {sources: $new_sources}
            } as $_sources
          }
        }
      }
    }

    db.query copilot_map_profile {
      where = $db.copilot_map_profile.journey_map_id == $input.journey_map_id
      return = {type: "single"}
    } as $profile

    // The answer reads the one kind back (never the old column).
    function.run "map/kind_of" {
      input = {map_ids: [$input.journey_map_id]}
    } as $kind_now

    var $kind_key {
      value = $input.journey_map_id|to_text
    }

    var $kind_out {
      value = (($kind_now.kinds|get:$kind_key:null) ?? "action")
    }
  }

  response = {
    journey_map_id: $input.journey_map_id
    kind          : $kind_out
    made_by       : ($profile|get:"made_by":"")
    sources       : ($profile|get:"sources":null)
    tested        : (($profile|get:"tested_since":0) != 0)
  }
}

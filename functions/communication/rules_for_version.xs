// COMM-1 story 03 (US-COMM-1-03) - THE ONLY WAY anything reads communication rules at run time.
//
// Takes a VERSION id, never a map id, and reads the rules frozen into that version's snapshot. A job is
// pinned to a version (PRD principle 4), so a rule edited on the draft after publishing can never change
// who is told about work already running. It never reads journey_cell (the draft); a test checks that.
//
// A version published before this story, or a map with no rules, has no `communication` block: the answer
// is an empty list, read through ?? so a missing key never throws.
function "communication/rules_for_version" {
  input {
    int journey_map_version_id filters=min:1
  }

  stack {
    db.get journey_map_version {
      field_name = "id"
      field_value = $input.journey_map_version_id
    } as $version

    precondition ($version != null) {
      error_type = "notfound"
      error = "Version not found"
    }

    var $rules {
      value = $version.snapshot.communication ?? []
    }

    var $rule_count {
      value = $rules|count
    }
  }

  response = {
    journey_map_version_id: $version.id
    journey_map_id        : $version.journey_map_id
    version_no            : $version.version_no
    rule_count            : $rule_count
    rules                 : $rules
  }
}

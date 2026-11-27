// MAPKIND-1 decision 6 (2026-11-27) — THE one place the old COP-4 label words are mapped onto the one kind. Action / Knowledge is the kind; the older label said "runnable" (a process to plan and run) and "insight" (something to read), so runnable = action and insight = knowledge. The copilot tool label_map and the owner endpoint copilot/map_label_set both call this, so the mapping exists once. Pure: no database. An empty word is fine (nothing to set: ok true, kind ""); an unknown word is not (ok false). Twin of kindModel.ts::legacyKindToKind.
function "map/kind_word" {
  input {
    text word? filters=trim
  }

  stack {
    var $w {
      value = (($input.word ?? "")|trim|lower)
    }

    var $kind {
      value = ""
    }

    conditional {
      if ($w == "action" || $w == "runnable") {
        var.update $kind {
          value = "action"
        }
      }
    }

    conditional {
      if ($w == "knowledge" || $w == "insight") {
        var.update $kind {
          value = "knowledge"
        }
      }
    }

    var $is_ok {
      value = ($w == "" || $kind != "")
    }
  }

  response = {kind: $kind, ok: $is_ok}
}

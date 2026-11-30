// COMM-1 story 01 (US-COMM-1-01) — THE ONE PLACE that answers "is this row a system row, and which?"
//
// A system row belongs to the map, does no work and is never a person. Today there are two:
//   items-v1          -> "items"          (ITEM-1: what is in the job, and how work scales with it)
//   communication-v1  -> "communication"  (COMM-1: who needs to know what, per stage)
// Anything else (an actor row, a plain row, no template) -> "".
//
// WHY ONE FUNCTION: about fifteen places used to compare template_key to "items-v1" by hand. A second
// hard-coded key in each of them would mean a third and fourth later. The places whose meaning is
// "not an actor / not a worker" ask here. Places that truly mean "the Items row" (estimates, the items
// lookup in the snapshot, rates) keep their own specific check on purpose.
//
// Pure. No database. Twin: webapp/protype-2/src/communication/systemRow.ts (a test reads this file
// and fails if the two lists differ).
function "journey/system_row_kind" {
  input {
    text template_key? filters=trim
  }

  stack {
    var $kind {
      value = ""
    }

    conditional {
      if ($input.template_key == "items-v1") {
        var.update $kind {
          value = "items"
        }
      }
    }

    conditional {
      if ($input.template_key == "communication-v1") {
        var.update $kind {
          value = "communication"
        }
      }
    }
  }

  response = {kind: $kind, is_system_row: ($kind != "")}
}

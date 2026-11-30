// COMM-1 story 06 - is this a usable address on an outside pipe? An address is an id on that pipe (a user id,
// a number), so: not empty, up to 200 characters, one line, and never a web link. Returns the trimmed address
// and a friendly message carrying E-COMM-022. Twin: noticesModel.ts validateAddress (noticeFixtures.json).
function "communication/validate_address" {
  input {
    text address?
  }

  stack {
    var $a {
      value = ($input.address ?? "")|trim
    }

    var $len {
      value = $a|strlen
    }

    var $has_lf {
      value = $a|contains:"\n"
    }

    var $has_cr {
      value = $a|contains:"\r"
    }

    var $has_link {
      value = $a|contains:"://"
    }

    var $friendly {
      value = ""
    }

    conditional {
      if ($len == 0) {
        var.update $friendly {
          value = "Enter the address for this person."
        }
      }

      elseif ($len > 200) {
        var.update $friendly {
          value = "An address can be up to 200 characters."
        }
      }

      elseif ($has_lf || $has_cr) {
        var.update $friendly {
          value = "An address is one line."
        }
      }

      elseif ($has_link) {
        var.update $friendly {
          value = "An address is an id on the pipe, not a web link."
        }
      }
    }

    var $ok {
      value = ($friendly == "")
    }

    var $message {
      value = $ok ? "" : ($friendly ~ " (E-COMM-" ~ "022)")
    }
  }

  response = {ok: $ok, address: $a, message: $message, friendly: $friendly}
}

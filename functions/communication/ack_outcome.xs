// COMM-1 story 08 - what "Got it" does. Pure. An acknowledge / review notice closes; any other action keeps the
// notice open and extends its deadline ONCE ("seen, not done"); a second press changes nothing; a closed notice
// is refused. Twin: closeRules.ts (ackOutcome); closeFixtures.json ack_cases.
function "communication/ack_outcome" {
  input {
    text expected_action?
    text state?
    bool extended?
  }

  stack {
    var $live {
      value = ($input.state == "open") || ($input.state == "escalated")
    }

    var $ack_only {
      value = ($input.expected_action == "acknowledge") || ($input.expected_action == "review")
    }

    var $outcome {
      value = "already_closed"
    }

    conditional {
      if ($live && $ack_only) {
        var.update $outcome {
          value = "acknowledged"
        }
      }

      elseif ($live && $input.extended == true) {
        var.update $outcome {
          value = "no_change"
        }
      }

      elseif ($live) {
        var.update $outcome {
          value = "extended"
        }
      }
    }
  }

  response = {outcome: $outcome}
}

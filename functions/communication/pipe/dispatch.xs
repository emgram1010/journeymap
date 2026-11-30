// COMM-1 story 06 - the ONE place a pipe's kind is mapped to its adapter. communication/deliver calls this
// with the kind as plain data, so the core never names a pipe. Adding a pipe = one branch here + its adapter
// folder. Every adapter answers {ok, message_id, reason}. An unknown kind fails politely, never throws.
// "test_fail" is an adapter that always fails, used only by tests (no API connects it: the kinds a screen can
// connect come from communication/pipe_kinds, which does not list it).
function "communication/pipe/dispatch" {
  input {
    text kind
    json envelope
    text address?
  }

  stack {
    var $answer {
      value = {ok: false, message_id: "", reason: "This pipe is not available."}
    }

    conditional {
      if ($input.kind == "in_app") {
        function.run "communication/pipe/in_app/send" {
          input = {envelope: $input.envelope, address: $input.address}
        } as $sent

        var.update $answer {
          value = $sent
        }
      }

      elseif ($input.kind == "test_fail") {
        var.update $answer {
          value = {ok: false, message_id: "", reason: "The test pipe always refuses."}
        }
      }
    }
  }

  response = $answer
}

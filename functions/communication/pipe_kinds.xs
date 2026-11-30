// COMM-1 story 06 - the pipes the product knows. The ONE list a screen or an endpoint asks "is this a real
// pipe?". in_app is the base every other pipe falls back to: always on, needs no connection, no address.
// A later pipe adds one entry here and one folder under functions/communication/pipe/ (its adapter). Nothing
// else in the core changes: that is the plug-in rule (T-COMM-06-8 greps the core for a pipe's name).
// auto_retry (story 07): the worker tries a failed send on this pipe again after 1, 5 and 15 minutes.
function "communication/pipe_kinds" {
  input {
  }

  stack {
    var $in_app {
      value = {kind: "in_app", label: "In-app notice", always_on: true, outside: false, auto_retry: false}
    }

    var $slack {
      value = {kind: "slack", label: "Slack", always_on: false, outside: true, auto_retry: true}
    }

    var $kinds {
      value = [$in_app, $slack]
    }
  }

  response = {kinds: $kinds}
}

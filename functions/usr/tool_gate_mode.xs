// COP-1 — is the AI tool gate refusing yet, or only reporting? "report" = log what it WOULD refuse and refuse nothing; "enforce" = refuse. Four switches: outside assistants (the tool address) and in-app agents, each for read tools and write tools, so each can go first on its own. Changing a value here and pushing this one function changes every tool at once; changing it back is the rollback. TOOLMAP-1 story 02 adds two more, outside_toolmap and inapp_toolmap ("off", "report" or "enforce"): does a write tool need an approved how-to-use map? They start on "report" and only move to "enforce" with the founder's yes (story 05).
function "usr/tool_gate_mode" {
  input {
  }

  stack {
    var $modes {
      value = {outside_read: "enforce", outside_write: "enforce", inapp_read: "enforce", inapp_write: "enforce", outside_toolmap: "report", inapp_toolmap: "report"}
    }
  }

  response = $modes
}

// COMM-1 story 09 - the Health page's Communication panel (worker heartbeat, pipes, 24-hour counts, failed sends,
// open past deadline, nobody acted). Platform admin only, like every ops/* endpoint (E-OBS-001); the check runs
// BEFORE any read. Read-only, logs nothing (the page polls it).
query "ops/comm" verb=GET {
  api_group = "Ops"
  auth = "user"

  input {
  }

  stack {
    function.run "ops/require_platform_admin" {
      input = {user_id: $auth.id}
    } as $_admin_check

    function.run "communication/health_panel" {
      input = {}
    } as $panel
  }

  response = $panel
}

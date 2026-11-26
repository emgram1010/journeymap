"""AIREQ-1 stories 04 / 04b - the plan_repeat tool through the OUTSIDE MCP door, as a signed-in person
(test member usr2-q, account 13, business 47). PREVIEWS ONLY: every call leaves create out, so nothing is written.
Checks the words the tool itself says (the choices, the empty-plan warning), the new refusals, and that the
door no longer offers publish_map. Never prints a token.
Usage: python aireq04b_door_probe.py <fresh magic token for usr2-q> <source plan id, or 0 to pick one>
"""
import json, sys, urllib.request, urllib.error

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
H = "https://xdjc-i7zz-jhm2.n7e.xano.io"
AUTH = H + "/api:RPonubWS"
DOOR = H + "/x2/mcp/ju0Zh1JM/mcp/stream"
ARCH = 47
magic, PLAN = sys.argv[1], int(sys.argv[2])
res = []


def http(method, url, body=None, tok=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method)
    r.add_header("Content-Type", "application/json")
    if tok:
        r.add_header("Authorization", "Bearer " + tok)
    try:
        raw = urllib.request.urlopen(r, timeout=180).read()
        return 200, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"message": raw[:300]}


def rpc(method, params, tok):
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    r = urllib.request.Request(DOOR, data=json.dumps(body).encode(), method="POST")
    r.add_header("Content-Type", "application/json")
    r.add_header("Accept", "application/json, text/event-stream")
    r.add_header("Authorization", "Bearer " + tok)
    raw = None
    for attempt in range(3):  # the stream sometimes ends early (IncompleteRead); a preview is safe to ask again
        try:
            raw = urllib.request.urlopen(r, timeout=180).read().decode(errors="replace")
            break
        except urllib.error.HTTPError as e:
            return {"_http": e.code, "_body": e.read().decode(errors="replace")[:300]}
        except Exception as e:
            last = "%s: %s" % (type(e).__name__, e)
    if raw is None:
        return {"_raw": "transport failed 3 times: " + last}
    for l in raw.splitlines():
        if l.startswith("data:"):
            return json.loads(l[5:])
    return {"_raw": raw[:300]}


def call(args, tok):
    a = {"workspace_id": PLAN, "journey_architecture_id": ARCH}
    a.update(args)
    d = rpc("tools/call", {"name": "plan_repeat", "arguments": a}, tok)
    if "error" in d:
        return {"_err": d["error"].get("message", "")[:400]}
    try:
        r = d["result"]
        t = r["content"][0]["text"]
        if r.get("isError"):
            return {"_err": t[:400]}
        return json.loads(t)
    except Exception:
        return {"_err": str(d)[:400]}


def check(n, ok, d=""):
    res.append(bool(ok))
    print(("PASS  " if ok else "FAIL  ") + n + (("   [" + str(d)[:400] + "]") if d and not ok else ""))


st, d = http("POST", AUTH + "/reset/magic-link-login", {"magic_token": magic, "email": "usr2-q@example.com"})
assert st == 200 and d.get("authToken"), "sign-in failed (%s)" % st
P = d["authToken"]

if PLAN == 0:  # no plan given: take the first plan the door lists for this business
    d = rpc("tools/call", {"name": "plan_list", "arguments": {"journey_architecture_id": ARCH}}, P)
    listed = json.loads(d["result"]["content"][0]["text"])
    plans = listed.get("plans", listed if isinstance(listed, list) else [])
    live = [x for x in plans if not x.get("archived")]
    assert live, "no plan in business %d: %s" % (ARCH, str(listed)[:300])
    live.sort(key=lambda x: (-(x.get("job_count") or 0), -(x.get("member_count") or 0)))  # the fullest plan says the most
    PLAN = live[0]["plan_id"]
    print("source plan picked from plan_list:", PLAN, "-", live[0].get("name"), "| jobs", live[0].get("job_count"), "| people", live[0].get("member_count"))

tools = rpc("tools/list", {}, P).get("result", {}).get("tools", [])
names = [t["name"] for t in tools]
check("the door lists plan_repeat", "plan_repeat" in names, names[-6:])
check("the door no longer offers publish_map", "publish_map" not in names)
check("the checklist tool is still there", "check_publish_ready" in names)
props = next((t for t in tools if t["name"] == "plan_repeat"), {}).get("inputSchema", {}).get("properties", {})
check("plan_repeat shows the three choices", all(k in props for k in ("skip_people", "skip_jobs", "skip_assignments")), list(props))

r = call({}, P)
base = r.get("counts")
check("no choices: a preview, nothing left out by choice, no warning",
      r.get("mode") == "preview" and "By your choice" not in r.get("message", "") and "Warning" not in r.get("message", ""), r)
check("no choices: choices come back all false", r.get("choices") == {"skip_people": False, "skip_jobs": False, "skip_assignments": False}, r.get("choices"))

r = call({"skip_assignments": True}, P)
m = r.get("message", "")
check("skip_assignments: the message says the assignments are left out", "By your choice the scheduled assignments are left out." in m, m)
check("skip_assignments: no slots and no days in the counts", (r.get("counts") or {}).get("slots") == 0 and (r.get("counts") or {}).get("days") == 0, r.get("counts"))
check("skip_assignments: people and jobs are still copied", (r.get("counts") or {}).get("people") == (base or {}).get("people") and (r.get("counts") or {}).get("jobs") == (base or {}).get("jobs"), r.get("counts"))

r = call({"skip_people": True}, P)
m = r.get("message", "")
check("skip_people: the message says the people are left out, and so the assignments", "By your choice the people are left out (so no assignments either)." in m, m)
check("skip_people: the settled choice shows assignments off too", (r.get("choices") or {}).get("skip_assignments") is True, r.get("choices"))

r = call({"skip_jobs": True}, P)
check("skip_jobs: the message says the jobs are left out", "By your choice the jobs are left out." in r.get("message", ""), r.get("message"))

r = call({"skip_people": True, "skip_jobs": True}, P)
m = r.get("message", "")
check("people and jobs both left out: the empty-plan warning is read out", "Warning: The new plan will be empty" in m and "E-REPEAT-014" in m, m)
check("it is still only a preview", "Preview only" in m and r.get("workspace_id") == 0, r)

r = call({"start_date": "2020-01-06"}, P)
check("a start before the source plan is refused (E-REPEAT-012)", "_err" in r and "E-REPEAT-012" in r["_err"], r)
r = call({"start_date": "2099-01-05"}, P)
check("a start years ahead is refused (E-REPEAT-015)", "_err" in r and "E-REPEAT-015" in r["_err"], r)

r = call({"periods": 2}, P)
ps = r.get("periods", [])
check("several periods: each one says whether it can be made", len(ps) == 2 and all("possible" in p for p in ps), ps)

print("\n%d/%d passed" % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)

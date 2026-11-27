"""DASH-1 story 03 - GET dashboard/summary over real HTTP as test member usr2-q (account 13).
Read-only. Never prints a token. Usage: python dash_probe.py <magic token> [foreign_plan_id]"""
import json, sys, time, urllib.request, urllib.error, urllib.parse

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
H = "https://xdjc-i7zz-jhm2.n7e.xano.io"
AUTH = H + "/api:RPonubWS"
PL = H + "/api:PE5iDldw:v1"
magic = sys.argv[1]
FOREIGN = int(sys.argv[2]) if len(sys.argv) > 2 else 211


def http(method, url, body=None, tok=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method)
    r.add_header("Content-Type", "application/json")
    if tok:
        r.add_header("Authorization", "Bearer " + tok)
    t0 = time.time()
    try:
        raw = urllib.request.urlopen(r, timeout=180).read()
        return 200, (json.loads(raw) if raw else {}), time.time() - t0
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(raw), time.time() - t0
        except Exception:
            return e.code, {"message": raw[:300]}, time.time() - t0


def dash(tok, **q):
    qs = urllib.parse.urlencode(q)
    return http("GET", PL + "/dashboard/summary" + ("?" + qs if qs else ""), tok=tok)


st, d, _ = http("POST", AUTH + "/reset/magic-link-login", {"magic_token": magic, "email": "usr2-q@example.com"})
tok = d.get("authToken") or d.get("auth_token") or d.get("token")
print("login", st, "token:", "yes" if tok else ("no; keys=" + ",".join(d.keys()) + " " + str(d.get("message", ""))[:200]))
if not tok:
    sys.exit(1)

print("\n== 1. no token")
st, d, t = http("GET", PL + "/dashboard/summary")
print(st, str(d.get("message", ""))[:120])

print("\n== 2. default (last 30 days)")
st, d, t = dash(tok)
print(st, "%.1fs" % t, "keys:", sorted(d.keys()) if st == 200 else d)
base = d if st == 200 else {}
if st == 200:
    steps, cards = d["steps"], d["cards"]
    by = {}
    for s in steps:
        by[s["status"]] = by.get(s["status"], 0) + 1
    print("jobs", len(d["jobs"]), "steps", len(steps), "cards", len(cards), "maps", len(d["maps"]), "plans", len(d["plans"]))
    print("status", by)
    print("in_range", sum(1 for s in steps if s["in_range"]), "events_loaded", sum(1 for s in steps if s["events_loaded"]),
          "expected_known", sum(1 for s in steps if s["expected_known"]), "outliers", sum(1 for s in steps if s["is_outlier"]),
          "estimate_failures", d["estimate_failures"])
    print("range", d["range"], "filters", d["filters"])
    print("status_now", d.get("status_now"))
    print("maps", d["maps"][:6])
    pass
    acct_jobs = {j["id"] for j in d["jobs"]}
    print("every step belongs to a listed job:", all(s["work_item_id"] in acct_jobs for s in steps))
    pass
    pass

print("\n== 3. wide range (365 days)")
import datetime
today = datetime.datetime.utcnow().date()
st, wide, t = dash(tok, date_from=(today - datetime.timedelta(days=365)).isoformat(), date_to=today.isoformat())
print(st, "%.1fs" % t)
if st == 200:
    ws = wide["steps"]
    print("steps", len(ws), "in_range", sum(1 for s in ws if s["in_range"]), "events_loaded", sum(1 for s in ws if s["events_loaded"]),
          "expected_known", sum(1 for s in ws if s["expected_known"]), "outliers", sum(1 for s in ws if s["is_outlier"]),
          "warnings", sum(len(s["warnings"]) for s in ws), "blocked_now", [(s["work_task_id"], s["blocked_reason"]) for s in ws if s["status"] == "blocked"])
    print("range", wide["range"])
    # FT-DASH-1-02: one job, dashboard rows vs the per-job report (endpoint 568)
    done_jobs = sorted({s["work_item_id"] for s in ws if s["in_range"]})
    print("jobs with in-range steps:", done_jobs[:12])
    for jid in done_jobs[:3]:
        st2, rep, t2 = http("GET", PL + "/variance/work_item/%d" % jid, tok=tok)
        if st2 != 200:
            print(" job", jid, "568 ->", st2, rep)
            continue
        dd = {s["work_task_id"]: s for s in ws if s["work_item_id"] == jid}
        diffs = []
        for r in rep["tasks"]:
            x = dd.get(r["work_task_id"])
            if x is None:
                diffs.append((r["work_task_id"], "missing in dashboard"))
                continue
            if not x["events_loaded"]:
                continue
            for k in ("expected_minutes", "actual_minutes", "expected_gap_minutes", "expected_gap_pct", "scheduled_minutes", "is_outlier", "warnings", "status"):
                if x[k] != r[k]:
                    diffs.append((r["work_task_id"], k, x[k], r[k]))
        loaded = sum(1 for x in dd.values() if x["events_loaded"])
        print(" job", jid, "568 %.1fs" % t2, "tasks", len(rep["tasks"]), "compared", loaded, "diffs", diffs or "none", "| 568 has cards:", "cards" in rep)

print("\n== 4. refusals")
for label, q in [
    ("start after end", dict(date_from="2026-11-26", date_to="2026-11-01")),
    ("400 days", dict(date_from="2025-10-01", date_to="2026-11-26")),
    ("bad date shape", dict(date_from="11/26/2026")),
    ("another account's plan", dict(workspace_id=FOREIGN)),
    ("plan that does not exist", dict(workspace_id=99999999)),
]:
    st, d, t = dash(tok, **q)
    print(label, "->", st, str(d.get("message", d))[:110])

print("\n== 5. filters")
if base.get("plans"):
    pid = base["plans"][0]["id"]
    st, d, t = dash(tok, workspace_id=pid)
    if st == 200:
        print("own plan", pid, "->", st, "jobs", len(d["jobs"]), "all in plan:", all(j["workspace_id"] == pid for j in d["jobs"]), "steps", len(d["steps"]))
    else:
        print("own plan", pid, "->", st, d)
if base.get("maps"):
    mid = base["maps"][0]["id"]
    st, d, t = dash(tok, journey_map_id=mid)
    if st == 200:
        print("work type", mid, "->", st, "jobs", len(d["jobs"]), "all steps on it:", all(s["journey_map_id"] == mid for s in d["steps"]), "steps", len(d["steps"]))
    else:
        print("work type", mid, "->", st, d)
st, d, t = dash(tok, journey_map_id=99999999)
print("unknown work type ->", st, ("jobs %d steps %d" % (len(d["jobs"]), len(d["steps"]))) if st == 200 else d)

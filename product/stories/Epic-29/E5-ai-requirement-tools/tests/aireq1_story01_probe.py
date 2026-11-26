"""AIREQ-1 story 01 - the three endpoints that now call shared functions, tested live over real HTTP in the
test account (13): add a requirement (created / exists / similar / refused / member refused), the list, and
"apply to every step in a row" on a CLONE of test map 261 (never map 178). Admin = usr2-q (user 22), member = usr2-p.
Never prints a token. Cleans up what it makes.
Usage: python aireq1_story01_probe.py <magic admin> <magic member>
"""
import json, sys, time, urllib.request, urllib.error

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
H = "https://xdjc-i7zz-jhm2.n7e.xano.io"
AUTH = H + "/api:RPonubWS"
JM = H + "/api:ER4MRRWZ"
CAT = H + "/api:FB308vAe"
SRC = 261
res = []


def http(method, url, body=None, tok=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method)
    r.add_header("Content-Type", "application/json")
    if tok:
        r.add_header("Authorization", "Bearer " + tok)
    try:
        raw = urllib.request.urlopen(r, timeout=240).read()
        return 200, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"message": raw[:300]}


def check(n, ok, d=""):
    res.append(bool(ok))
    print(("PASS  " if ok else "FAIL  ") + n + (("   [" + str(d)[:400] + "]") if d and not ok else ""))


def login(tok, email):
    st, d = http("POST", AUTH + "/reset/magic-link-login", {"magic_token": tok, "email": email})
    assert st == 200 and d.get("authToken"), "sign-in failed " + email
    return d["authToken"]


A = login(sys.argv[1], "usr2-q@example.com")
M = login(sys.argv[2], "usr2-p@example.com")
tag = str(int(time.time()))[-6:]
msg = lambda r: str(r.get("message", ""))
made = []

print("== add a requirement ==")
st, r = http("POST", CAT + "/requirement", {"name": f"A1 Forklift licence {tag}"}, A)
rid = (r.get("requirement") or {}).get("id")
check("admin adds one: created", st == 200 and r.get("outcome") == "created" and rid, (st, r))
made.append(rid)
st, r = http("POST", CAT + "/requirement", {"name": f"  a1 FORKLIFT   licence {tag} "}, A)
check("same name, other case and spaces: exists, same id", st == 200 and r.get("outcome") == "exists" and r["requirement"]["id"] == rid, (st, r))
st, r = http("POST", CAT + "/requirement", {"name": "A1 Forklift"}, A)
check("a near name: similar, nothing created", st == 200 and r.get("outcome") == "similar" and r.get("requirement") is None and len(r.get("matches", [])) >= 1, (st, r))
st, r = http("POST", CAT + "/requirement", {"name": "A1 Forklift", "confirm_similar": True}, A)
rid2 = (r.get("requirement") or {}).get("id")
check("asked again with confirm_similar: created", st == 200 and r.get("outcome") == "created" and rid2, (st, r))
made.append(rid2)
st, r = http("POST", CAT + "/requirement", {"name": "   "}, A)
check("blank name refused with E-REQ-001", st != 200 and "E-REQ-001" in msg(r), (st, r))
st, r = http("POST", CAT + "/requirement", {"name": "x" * 61}, A)
check("61 characters refused with E-REQ-008", st != 200 and "E-REQ-008" in msg(r), (st, r))
st, r = http("POST", CAT + "/requirement", {"name": "<b>bold</b>"}, A)
check("HTML refused with E-REQ-002", st != 200 and "E-REQ-002" in msg(r), (st, r))
st, r = http("POST", CAT + "/requirement", {"name": f"A1 desc {tag}", "description": "<i>x</i>"}, A)
check("HTML description refused with E-REQ-009", st != 200 and "E-REQ-009" in msg(r), (st, r))
st, r = http("POST", CAT + "/requirement", {"name": f"A1 member {tag}"}, M)
check("a member (not admin) is refused", st != 200 and "E-USR-001" in msg(r), (st, r))

print("\n== the list ==")
st, lst = http("GET", CAT + "/requirement", None, A)
mine = [x for x in lst.get("requirements", []) if x["id"] in (rid, rid2)]
check("both appear with their counts and the limit", st == 200 and len(mine) == 2 and lst.get("limit") == 200 and all(k in mine[0] for k in ("used_by_steps", "held_by_people", "in_versions")), lst)
st, r = http("POST", CAT + f"/requirement/{rid2}/archive", {"is_archived": True}, A)
st, lst = http("GET", CAT + "/requirement", None, A)
check("an archived one is left out by default", rid2 not in [x["id"] for x in lst["requirements"]])
st, lst = http("GET", CAT + "/requirement?include_archived=true", None, A)
check("...and shown with include_archived", rid2 in [x["id"] for x in lst["requirements"]], lst)

print("\n== apply to every step in a row (on a clone of a test-account map) ==")
ARCH = (http("GET", f"{JM}/journey_map/load_bundle/{SRC}", None, A)[1].get("journey_map") or {}).get("journey_architecture") or 47
st, cl = http("POST", f"{JM}/journey_architecture/{ARCH}/scenarios/clone", {"source_map_id": SRC, "title": f"A1 row {tag} (safe to delete)"}, A)
m1 = ((cl.get("journey_map") or cl.get("map") or cl).get("id")) if st == 200 else None
check("a clone of a test-account map", bool(m1), (st, cl))
b = http("GET", f"{JM}/journey_map/load_bundle/{m1}", None, A)[1]
planned = [l for l in b["lenses"] if l.get("actor_type") in ("internal", "ai_agent")]
other = [l for l in b["lenses"] if l.get("actor_type") not in ("internal", "ai_agent")]
lens = planned[0]
steps = [c for c in b["cells"] if c["lens"] == lens["id"]]
st, r = http("POST", f"{JM}/journey_map/{m1}/row-requirement", {"journey_lens_id": lens["id"], "requirement_id": rid, "strength": "hard"}, A)
check("the row: every step gets the need", st == 200 and r["steps_in_row"] == len(steps) and r["added"] == len(steps) and r["steps_with_it_now"] == len(steps), (st, r))
st, r = http("POST", f"{JM}/journey_map/{m1}/row-requirement", {"journey_lens_id": lens["id"], "requirement_id": rid, "strength": "hard"}, A)
check("again: nothing changes, all already there", st == 200 and r["added"] == 0 and r["already_there"] == len(steps), (st, r))
st, r = http("POST", f"{JM}/journey_map/{m1}/row-requirement", {"journey_lens_id": lens["id"], "requirement_id": rid, "strength": "soft"}, A)
check("switching to soft: all changed", st == 200 and r["changed"] == len(steps) and r["steps_with_it_now"] == len(steps), (st, r))
if other:
    st, r = http("POST", f"{JM}/journey_map/{m1}/row-requirement", {"journey_lens_id": other[0]["id"], "requirement_id": rid, "strength": "hard"}, A)
    check("a row that is not planned work: E-REQ-031", st != 200 and "E-REQ-031" in msg(r), (st, r))
st, r = http("POST", f"{JM}/journey_map/{m1}/row-requirement", {"journey_lens_id": lens["id"], "requirement_id": rid2, "strength": "hard"}, A)
check("an archived requirement: no step changes and each step is refused with E-REQ-030", st == 200 and r["added"] == 0 and r["steps_with_it_now"] == 0 and len(r["refused"]) == len(steps) and all(x["code"] == "E-REQ-030" for x in r["refused"]), (st, r))
st, r = http("POST", f"{JM}/journey_map/{m1}/row-requirement", {"journey_lens_id": 99999999, "requirement_id": rid, "strength": "hard"}, A)
check("a row that is not on the map: not found", st != 200, (st, r))

print("\n== cleanup ==")
st, r = http("DELETE", f"{JM}/journey_map/{m1}", None, A)
print("   removed the clone:", st)
for x in made:
    st, r = http("DELETE", f"{CAT}/requirement/{x}", None, A)
    print("   removed requirement", x, st, "" if st == 200 else msg(r))
print("\n%d/%d passed" % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)

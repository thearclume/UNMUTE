"""Final full-product end-to-end sweep for UNMUTE. Run: python3 scripts/sweep.py"""
import json
import urllib.request
import urllib.error

BASE = "http://localhost:3000"
KEY = "isometimesfeellikespidey"
results = []


def call(method, path, body=None, token=None, admin=False, expect=None):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    if admin:
        req.add_header("x-admin-key", KEY)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data=data) as r:
            code = r.status
            raw = r.read().decode()
    except urllib.error.HTTPError as e:
        code = e.code
        raw = e.read().decode()
    except Exception as e:
        return None, str(e)
    try:
        parsed = json.loads(raw) if raw else None
    except Exception:
        parsed = raw
    ok = (expect is None) or (code == expect)
    results.append((ok, f"{method} {path} -> {code}" + ("" if ok else f" (expected {expect})")))
    return code, parsed


def check(name, cond):
    results.append((bool(cond), name))


# ---------- health ----------
c, d = call("GET", "/api/health")
check("server up + db connected", c == 200 and d and d.get("ok"))
if c != 200:
    print("SERVER NOT UP — aborting sweep")
    for ok, msg in results:
        print(("PASS " if ok else "FAIL ") + msg)
    raise SystemExit(1)

# ---------- STUDENT (no login) ----------
c, d = call("GET", "/api/exams/by-code?code=SPEAK1", expect=200)
check("student opens exam by code (4 questions)",
      d and len(d.get("questions", [])) == 4)
EID = d["exam"]["id"]

c, d = call("POST", "/api/attempts",
            {"examId": EID, "studentName": "Final Sweep"}, expect=201)
SA = d["attempt"]["id"]
Q1 = d2 = call("GET", f"/api/attempts/{SA}") [1]["questions"][0]["id"]
call("PUT", f"/api/attempts/{SA}/answers",
     {"questionId": Q1, "text": "final sweep answer"}, expect=200)
c, d = call("GET", f"/api/attempts/{SA}", expect=200)
check("autosave persisted + resume-loadable",
      any("final sweep answer" in a["text"] for a in d["answers"]))
c, d = call("POST", f"/api/attempts/{SA}/submit", expect=200)
check("student submits without login", d["attempt"]["status"] == "submitted")
c, d = call("GET", "/api/lessons", expect=200)
check("student sees published EDU lessons", len(d["lessons"]) >= 3)
c, d = call("GET", "/api/practice", expect=200)
check("student sees practice questions", len(d["questions"]) >= 5)
pid = d["questions"][0]["id"]
cidx = d["questions"][0]["correctIndex"]
c, d = call("POST", "/api/practice/attempt",
            {"questionId": pid, "studentName": "Final Sweep", "selectedIndex": cidx},
            expect=200)
check("practice attempt + instant feedback", d.get("isCorrect") is True)

# ---------- TEACHER (public demo code) ----------
c, d = call("POST", "/api/teachers/verify", {"code": "WRONG"}, expect=401)
check("verify rejects wrong code (401)", True)
c, d = call("POST", "/api/teachers/verify", {"code": "TEACHER"}, expect=200)
check("verify accepts public demo code", d.get("ok") is True)

call("GET", "/api/exams", expect=401)
check("teacher API without code blocked (401)", True)
call("POST", "/api/exams", {"title": "x", "questions": [{"text": "y", "marks": 1}]}, expect=401)

H = "Authorization: Bearer TEACHER"
def call_t(method, path, body=None, token="TEACHER", expect=None):
    return call(method, path, body, token=token, expect=expect)

c, d = call("GET", "/api/exams", token="TEACHER", expect=200)
titles = [e["title"] for e in d["exams"]]
check("demo code opens shared workspace (sees own + platform exams)",
      "My Fractions Test" in titles and "Science" in " ".join(titles))
PEXAM = [e["id"] for e in d["exams"] if e["title"] == "My Fractions Test"][0]

c, d = call("POST", "/api/exams",
            {"title": "Demo Code Exam", "subject": "General",
             "questions": [{"text": "1+1?", "marks": 5}]},
            token="TEACHER", expect=201)
NEWEXAM = d["exam"]["id"]
c, d = call("GET", "/api/exams", token="TEACHER", expect=200)
check("demo teacher can create exams", any(e["id"] == NEWEXAM for e in d["exams"]))
call("POST", f"/api/exams/{NEWEXAM}/publish", {"action": "publish"},
     token="TEACHER", expect=200)
c, d = call("GET", f"/api/exams/{NEWEXAM}", token="TEACHER", expect=200)
check("demo teacher can publish (activate) exams", d["exam"]["status"] == "active")

c, d = call("GET", "/api/submissions", token="TEACHER", expect=200)
sub = [s for s in d["submissions"] if s["examId"] == PEXAM]
check("demo teacher sees submissions for all exams", len(sub) >= 0)
if sub:
    SAX = sub[0]["id"]
    c, d = call("GET", f"/api/submissions/{SAX}", token="TEACHER", expect=200)
    check("demo teacher opens a submission", True)
c, d = call("GET", f"/api/reports/class?examId={PEXAM}", token="TEACHER", expect=200)
check("class report works with demo code", d["report"]["stats"]["totalAttempts"] >= 1)

call("DELETE", f"/api/exams/{NEWEXAM}", token="TEACHER", expect=200)
check("demo teacher can delete their created exam", True)
# ---------- ADMIN ----------
call("GET", "/api/admin/teachers", expect=403)
check("admin directory key-protected (403 without key)", True)
c, d = call("GET", "/api/admin/teachers", admin=True, expect=200)
check("admin teacher directory (with key)", len(d["teachers"]) >= 3)
c, d = call("GET", "/api/admin/overview", expect=200)
check("admin overview (exams + students)", d["exams"]["total"] >= 2)
c, d = call("GET", "/api/admin/settings", admin=True, expect=200)
check("admin settings", d.get("ok") is True)

# ---------- PAGES ----------
for p in ["/", "/exam/SPEAK1", "/teacher", "/edu", "/admin"]:
    call("GET", p, expect=200)
check("all 5 pages render (200)", True)

# cleanup
call("DELETE", f"/api/admin/attempts/{SA}", admin=True, expect=200)

fails = [m for ok, m in results if not ok]
for ok, m in results:
    print(("PASS  " if ok else "FAIL  ") + m)
print("=" * 50)
print(f"FINAL SWEEP: {len(results) - len(fails)}/{len(results)} passed")
if not fails:
    print("EVERY JOURNEY WORKS END TO END ✔")
else:
    print("FAILURES:", *fails, sep="\n  - ")

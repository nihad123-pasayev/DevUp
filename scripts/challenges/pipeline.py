#!/usr/bin/env python3
"""Daily-challenge generator for DevUp.

generate (provider A)  ->  mechanical check (really runs the code)  ->  review (provider B != A)  ->  insert.
Only stdlib. Keys come from env: GEMINI_API_KEY, GROQ_API_KEY, CEREBRAS_API_KEY,
SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.   Optional: GEMINI_MODEL, GROQ_MODEL, CEREBRAS_MODEL.

  python3 pipeline.py                 # 1 task per field x level
  python3 pipeline.py --per-level 4   # backfill
  python3 pipeline.py --fields Web,Data --dry
  python3 pipeline.py --mock --dry    # test the flow without any API
"""
import time, datetime
import argparse, json, os, re, subprocess, sys, tempfile, urllib.request, urllib.error, urllib.parse, random

HERE = os.path.dirname(os.path.abspath(__file__))
LANG = {"Web": "js", "Backend": "js", "Mobile": "js", "Artificial Intelligence": "py",
        "Cybersecurity": "py", "Data": "py", "DevOps & Cloud": "py"}
MIN_LINES = {1: 10, 2: 20, 3: 25}
LEVEL = {1: "easy", 2: "medium", 3: "hard"}
GEMINI_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash"]
GEN_ORDER = ["gemini", "cerebras", "groq"]
REV_ORDER = ["groq", "cerebras", "gemini"]
BAD_PY = re.compile(r"\b(import\s+(os|sys|subprocess|socket|shutil|requests|urllib)|open\s*\(|__import__|exec\s*\(|eval\s*\()")
BAD_JS = re.compile(r"\b(require\s*\(|process\.|fetch\s*\(|XMLHttpRequest|import\s*\(|Function\s*\()")

# ---------------------------------------------------------------- http
def http(url, data=None, headers=None, method=None, timeout=240):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None,
                                 headers={"Content-Type": "application/json", "User-Agent": "devup-challenge-bot/1.0 (+https://github.com/nihad123-pasayev/DevUp)", "Accept": "application/json", **(headers or {})}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read().decode()
            return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code} {url.split('?')[0]}: {e.read().decode()[:300]}")
    except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
        raise RuntimeError(f"HTTP 599 {url.split('?')[0]}: {e}")

# ---------------------------------------------------------------- providers
def have(p): return bool(os.environ.get({"gemini": "GEMINI_API_KEY", "groq": "GROQ_API_KEY", "cerebras": "CEREBRAS_API_KEY"}[p]))

def call_llm(provider, system, user):
    if provider == "gemini":
        pref = [m for m in [os.environ.get("GEMINI_MODEL", "").strip()] if m] or GEMINI_MODELS
        last = None
        # an overloaded model (5xx) moves on to the next one; if all fail, one more round after a pause
        for pause in (0, 20):
            if pause:
                time.sleep(pause)
            busy = False
            for model in pref:
                try:
                    r = http(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                             {"systemInstruction": {"parts": [{"text": system}]},
                              "contents": [{"role": "user", "parts": [{"text": user}]}],
                              "generationConfig": {"responseMimeType": "application/json"}},
                             {"x-goog-api-key": os.environ["GEMINI_API_KEY"]})
                    call_llm.last_model = model
                    return r["candidates"][0]["content"]["parts"][0]["text"]
                except RuntimeError as e:
                    last = e
                    if re.search(r"HTTP 5\d\d", str(e)): busy = True
                    elif not re.search(r"HTTP (404|403|429|400)", str(e)): raise
            if not busy: break
        raise last
    base, key, model = {
        "groq": ("https://api.groq.com/openai/v1", "GROQ_API_KEY", os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")),
        "cerebras": ("https://api.cerebras.ai/v1", "CEREBRAS_API_KEY", os.environ.get("CEREBRAS_MODEL", "gpt-oss-120b")),
    }[provider]
    body = {"model": model, "temperature": 0.7, "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
    auth = {"Authorization": "Bearer " + os.environ[key]}
    try:
        r = http(base + "/chat/completions", body, auth)
    except RuntimeError as e:
        if not re.search(r"Failed to (generate|validate) JSON", str(e)): raise
        # the strict JSON mode rejected the answer: ask in plain text, parse_json takes the object out
        del body["response_format"]
        r = http(base + "/chat/completions", body, auth)
    return r["choices"][0]["message"]["content"]

def parse_json(text):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start < 0 or end < start: raise
        return json.loads(text[start:end + 1])

# ---------------------------------------------------------------- prompts
def load_samples():
    return json.load(open(os.path.join(HERE, "sample_tasks.json")))

def gen_prompts(field, level, lang, stages, avoid, sample, problems):
    fmt = ('{"title","stage","text","starter","solution","hint","tests":[{"test":"<JS expression>","fail":"<message>"}]}'
           if lang == "js" else
           '{"title","stage","text","starter","solution","hint","tests":[{"expr":"<Python expression>","expect":"<repr() of the result>","fail":"<message>"}]}')
    system = (
        "You write small coding exercises for a learning platform. Reply with ONE JSON object only, no markdown.\n"
        f"Format: {fmt}\n"
        "Rules:\n"
        f"- Language: {'JavaScript (runs in a browser Worker: no require, no Node APIs, no DOM, no fetch)' if lang == 'js' else 'Python 3 (standard library only, e.g. math; no files, no network, no input())'}.\n"
        f"- Difficulty {LEVEL[level]}: the full solution file has at least {MIN_LINES[level]} non-empty lines.\n"
        "- The exercise is a small PROGRAM: helper functions plus a demo part that prints results to the console "
        f"({'console.log' if lang == 'js' else 'print'}). The demo prints at least 3 lines.\n"
        "- `starter` = the same file, but every function (or class method) the learner must write is ONLY its name and parameters with a body that holds just the comment `TODO: your code` "
        f"({'nothing else inside the braces' if lang == 'js' else 'followed by pass, nothing else'}). No partly written logic, no hints, no example code inside bodies. "
        "Data and the printing demo stay as they are. `solution` = complete working file with the same names.\n"
        "- `text`: English, 2-5 sentences, names every function and says exactly what it returns, including edge cases that tests check.\n"
        "- `tests`: 4-6 independent checks, each checks something the text says. "
        + ("Each `test` is a JS expression that is true when correct. " if lang == "js" else "`expect` is exactly what repr() of the expression gives. ")
        + "Checks run after the learner's code.\n"
        "- Deterministic: no random, no current time. No copyrighted text. Names and data should be neutral and original.\n"
        f"- Field: {field}. Choose `stage` from this list: {', '.join(stages)}.\n"
        f"- Do NOT reuse these titles or ideas: {', '.join(avoid[-60:]) or 'none yet'}.")
    user = "Example of the expected JSON (different topic, copy only the style):\n" + json.dumps(sample, ensure_ascii=False)
    user += f"\n\nWrite one new {LEVEL[level]} exercise for the field {field}."
    if problems:
        user += "\n\nYour previous attempt was rejected. Fix these problems:\n- " + "\n- ".join(problems[:8])
    return system, user

REVIEW_SYSTEM = (
    "You review a coding exercise for a learning platform. Reply with ONE JSON object only: "
    '{"verdict":"pass" or "fail","reasons":["..."]}. Fail it if ANY of these is true: '
    "the text is ambiguous or does not describe behaviour that a test checks; a test checks behaviour the text never mentions; "
    "the starter reveals the solution; the exercise does not fit the field or the difficulty; "
    "the topic is trivial or a near-duplicate of the listed titles; the English is wrong or confusing; the data is offensive. "
    "Code already ran correctly, so do not re-run it, judge clarity and fairness for a learner. "
    "The `solution` and `tests` fields are HIDDEN from the learner and are expected to be complete: never fail the exercise "
    "because they are present. The learner only sees `title`, `text`, `starter` and `hint`.")

# ---------------------------------------------------------------- mechanical check
def nz(s): return sum(1 for l in s.splitlines() if l.strip())

def run(cmd, code, suffix, timeout=10):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "t" + suffix)
        open(p, "w").write(code)
        try:
            o = subprocess.run(cmd + [p], capture_output=True, text=True, timeout=timeout, cwd=d, env={"PATH": os.environ.get("PATH", "")})
        except subprocess.TimeoutExpired:
            return None
        return o

def error_line(stderr):
    """the line that names the error (Node prints its version last, which says nothing)"""
    lines = stderr.strip().splitlines() or ["unknown error"]
    return next((l for l in reversed(lines) if re.search(r"Error\b", l)), lines[-1])[:200]

def verify(task, lang, level, bug=False):
    """returns list of problems (empty = OK)"""
    pr = []
    need = ["title", "stage", "text", "starter", "solution", "hint", "tests"]
    if any(not task.get(k) for k in need): return ["missing fields: " + ", ".join(k for k in need if not task.get(k))]
    sol, st, tests = task["solution"], task["starter"], task["tests"]
    if not isinstance(tests, list) or not 3 <= len(tests) <= 8: return ["need 3-8 tests"]
    keys = ["test", "fail"] if lang == "js" else ["expr", "expect", "fail"]
    if any(not isinstance(t, dict) or any(not isinstance(t.get(k), str) or not t[k] for k in keys) for t in tests):
        return ["every test must be an object with the text fields: " + ", ".join(keys)]
    if any(not isinstance(task[k], str) for k in ("title", "text", "starter", "solution", "hint")):
        return ["title, text, starter, solution and hint must be text"]
    if nz(sol) < MIN_LINES[level]: pr.append(f"solution has {nz(sol)} non-empty lines, needs at least {MIN_LINES[level]}")
    if not bug and "TODO" not in st: pr.append("starter has no TODO")
    if st.strip() == sol.strip(): pr.append("starter equals solution")
    if (BAD_JS if lang == "js" else BAD_PY).search(sol + st): pr.append("forbidden API used")
    if len(task["text"]) < 60: pr.append("text too short")
    if not bug: pr += stub_problems(st, lang, tests)
    if pr: return pr
    if lang == "js":
        probe = lambda code: "\n".join(f"try{{console.log('@@', !!({t['test']}));}}catch(e){{console.log('@@ false');}}" for t in tests)
        o = run(["node"], sol + "\n" + probe(sol), ".js")
        if o is None: return ["solution timed out"]
        shown = [l for l in o.stdout.splitlines() if not l.startswith("@@")]
        if o.returncode: return ["solution crashes: " + error_line(o.stderr)]
        if len(shown) < 3: pr.append("solution prints fewer than 3 lines to the console")
        for t, l in zip(tests, [l for l in o.stdout.splitlines() if l.startswith("@@")]):
            if not l.endswith("true"): pr.append(f"test fails on the solution: {t['test'][:120]}")
        o2 = run(["node"], st + "\n" + probe(st), ".js")
        if o2 is not None and o2.stdout.count("@@ true") == len(tests): pr.append("starter already passes all tests")
    else:
        harness = "\n__R = []\n" + "\n".join(
            f"try:\n    __R.append(repr({t['expr']}) == {t['expect']!r})\nexcept Exception:\n    __R.append(False)" for t in tests) + "\nprint('@@' + json.dumps(__R))\n"
        o = run([sys.executable, "-I"], "import json\n" + sol + harness, ".py")
        if o is None: return ["solution timed out"]
        if o.returncode: return ["solution crashes: " + error_line(o.stderr)]
        lines = o.stdout.splitlines()
        res = json.loads([l for l in lines if l.startswith("@@")][-1][2:])
        if len([l for l in lines if not l.startswith("@@")]) < 3: pr.append("solution prints fewer than 3 lines to the console")
        for t, ok in zip(tests, res):
            if not ok: pr.append(f"test fails on the solution: {t['expr'][:120]} (expected {t['expect'][:60]})")
        o2 = run([sys.executable, "-I"], "import json\n" + st + harness, ".py")
        if o2 is not None and o2.returncode == 0 and all(json.loads([l for l in o2.stdout.splitlines() if l.startswith("@@")][-1][2:])):
            pr.append("starter already passes all tests")
    return pr

def stub_problems(starter, lang, tests=None):
    """starter bodies must be empty stubs (only the TODO comment / pass)"""
    pr = []
    blob = " ".join(str(t.get("expr") or t.get("test") or "") for t in (tests or []))
    must = lambda name: tests is None or re.search(r"\\b" + re.escape(name) + r"\\b", blob)
    if lang == "py":
        import ast
        try: tree = ast.parse(starter)
        except SyntaxError as e: return [f"starter is not valid Python: {e.msg}"]
        for n in ast.walk(tree):
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and must(n.name):
                body = [b for b in n.body if not (isinstance(b, ast.Expr) and isinstance(getattr(b, "value", None), ast.Constant))]
                if not all(isinstance(b, ast.Pass) for b in body) or not body:
                    pr.append(f"starter function {n.name} has code inside, it must be only a TODO comment and pass")
    else:
        code = re.sub(r"//[^\n]*|/\*.*?\*/", "", starter, flags=re.S)
        for m in re.finditer(r"\bfunction\s+(\w+)\s*\([^)]*\)\s*\{", code):
            i, depth = m.end(), 1
            while i < len(code) and depth:
                depth += {"{": 1, "}": -1}.get(code[i], 0); i += 1
            if must(m.group(1)) and code[m.end():i - 1].strip(): pr.append(f"starter function {m.group(1)} has code inside, it must be an empty body with only the TODO comment")
    return pr

def to_step(task, lang):
    if lang == "js":
        return {"type": "code", "title": task["title"], "text": task["text"], "starter": task["starter"], "hint": task["hint"],
                "solution": task["solution"], "checks": [{"test": t["test"], "fail": t["fail"]} for t in task["tests"]]}
    return {"type": "sim", "sim": "python", "title": task["title"], "text": task["text"], "starter": task["starter"], "hint": task["hint"],
            "solution": task["solution"], "files": {},
            "checks": [{"type": "eval", "pre": "", "expr": t["expr"], "expect": t["expect"], "fail": t["fail"]} for t in task["tests"]]}

# ---------------------------------------------------------------- supabase
DEFAULT_URL = "https://jyibpdyxpdzanknzqmwa.supabase.co"

def sb(path, data=None, method=None, prefer=None):
    if not os.environ.get("SUPABASE_URL", "").strip(): os.environ["SUPABASE_URL"] = DEFAULT_URL
    if not os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip(): raise SystemExit("SUPABASE_SERVICE_ROLE_KEY secret is empty or missing")
    h = {"apikey": os.environ["SUPABASE_SERVICE_ROLE_KEY"], "Authorization": "Bearer " + os.environ["SUPABASE_SERVICE_ROLE_KEY"]}
    if prefer: h["Prefer"] = prefer
    return http(os.environ["SUPABASE_URL"].strip().rstrip("/") + "/rest/v1/" + path, data, h, method)

def stages_of(field):
    rows = sb("stages?select=id,title,roadmaps!inner(field)&roadmaps.field=eq." + urllib.parse.quote(field))
    seen = {}
    for r in rows: seen.setdefault(r["title"], r["id"])
    return seen

def titles_of(field):
    return [r["title"] for r in sb("challenge_bank?select=title&field=eq." + urllib.parse.quote(field))]

def recent_counts(days):
    """(field, level) -> tasks added in the last `days` UTC days, today included"""
    since = datetime.datetime.now(datetime.timezone.utc).date() - datetime.timedelta(days=days - 1)
    rows = sb(f"challenge_bank?select=field,difficulty&created_at=gte.{since.isoformat()}T00:00:00Z&limit=1000")
    counts = {}
    for r in rows: counts[(r["field"], r["difficulty"])] = counts.get((r["field"], r["difficulty"]), 0) + 1
    return counts

def missing(have_now, per_level, days):
    """how many to make now: what is short over the window, at most 2 per field and level in one run"""
    return max(0, min(days * per_level - have_now, 2 * per_level))

CATCH_UP_DAYS = 3

# ---------------------------------------------------------------- flow
def one(field, level, stages, avoid, mock, log):
    lang = LANG[field]
    sample = next(s for s in load_samples() if s["lang"] == lang)["task"]
    problems = []
    for attempt in range(1, 4):
        gens = ["mock"] if mock else [p for p in GEN_ORDER if have(p)]
        task, used = None, None
        system, user = gen_prompts(field, level, lang, list(stages), avoid, sample, problems)
        for p in gens:
            try:
                raw = mock_task(lang, level, field) if p == "mock" else call_llm(p, system, user)
                task, used = parse_json(raw) if isinstance(raw, str) else raw, p
                break
            except Exception as e:
                log(f"  {p} failed: {str(e)[:160]}")
        if task is None: return None
        if task.get("title", "").lower() in (a.lower() for a in avoid): problems = ["title already exists, choose another idea"]; log("  duplicate title"); continue
        problems = verify(task, lang, level)
        if problems: log(f"  attempt {attempt} ({used}) mechanical: {problems[0][:140]}"); continue
        if not mock:
            revs = [p for p in REV_ORDER if p != used and have(p)]
            if not revs: log("  no reviewer available, skipped"); return None
            verdict = None
            for p in revs:
                try:
                    verdict = parse_json(call_llm(p, REVIEW_SYSTEM, f"Field: {field}. Difficulty: {LEVEL[level]}. Existing titles: {', '.join(avoid[-40:])}\n\n" + json.dumps(task, ensure_ascii=False)))
                    break
                except Exception as e:
                    log(f"  reviewer {p} failed: {str(e)[:120]}")
            if verdict is None: return None
            if verdict.get("verdict") != "pass":
                problems = ["reviewer: " + r for r in verdict.get("reasons", ["rejected"])]; log(f"  attempt {attempt} ({used}) review: {problems[0][:140]}"); continue
        return task, (used + ":" + getattr(call_llm, "last_model", "") if used == "gemini" else used)
    return None

def mock_task(lang, level, field):
    t = json.loads(json.dumps(next(s for s in load_samples() if s["lang"] == lang)["task"]))
    t["title"] = f"Mock {field} {LEVEL[level]} {random.randint(1000, 9999)}"
    return t

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fields", default=",".join(LANG)); ap.add_argument("--per-level", type=int, default=1)
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--mock", action="store_true")
    ap.add_argument("--catch-up", action="store_true", help="only make what is missing from the last few days")
    a = ap.parse_args()
    log = lambda m: print(m, flush=True)
    added = failed = 0
    canon = {k.lower(): k for k in LANG}
    counts = recent_counts(CATCH_UP_DAYS) if a.catch_up else {}
    for raw in [f.strip() for f in a.fields.split(",") if f.strip()]:
        field = canon.get(raw.lower().replace("devops", "devops & cloud") if raw.lower() == "devops" else raw.lower())
        if not field: log(f"unknown field '{raw}'. Allowed: {', '.join(LANG)}"); failed += 1; continue
        try:
            if a.mock and not os.environ.get("SUPABASE_SERVICE_ROLE_KEY"): stages, avoid = {"Mock stage": None}, []
            else: stages, avoid = stages_of(field), titles_of(field)
        except Exception as e:
            log(f"{field}: could not read the database: {str(e)[:200]}"); failed += 1; continue
        for level in (1, 2, 3):
            want = missing(counts.get((field, level), 0), a.per_level, CATCH_UP_DAYS) if a.catch_up else a.per_level
            for _ in range(want):
                log(f"{field} / {LEVEL[level]}")
                # one bad answer or a network error must not stop the other fields
                try:
                    got = one(field, level, stages, avoid, a.mock, log)
                    if not got: failed += 1; log("  -> no task this time"); continue
                    task, used = got
                    stage = next((s for s in stages if s.lower() == str(task["stage"]).lower()), None)
                    row = {"field": field, "stage_id": stages.get(stage) if stage else None, "difficulty": level,
                           "title": task["title"], "step": to_step(task, LANG[field])}
                    if not a.dry: sb("challenge_bank", row, "POST", "return=minimal")
                except Exception as e:
                    failed += 1; log(f"  -> error: {type(e).__name__}: {str(e)[:200]}"); continue
                avoid.append(task["title"]); added += 1
                log(f"  -> {'(dry) ' if a.dry else ''}added '{task['title']}' by {used}")
    log(f"done: added {added}, failed {failed}")
    if added == 0 and failed > 0: sys.exit(1)

if __name__ == "__main__":
    main()

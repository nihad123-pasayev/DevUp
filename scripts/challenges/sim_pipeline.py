#!/usr/bin/env python3
"""Company-simulator task generator: same providers, checks and review as the daily challenges.

  python3 sim_pipeline.py --topup 15      # only fields with learners, until 15 unseen tasks each
  python3 sim_pipeline.py                 # 1 task per field x level
  python3 sim_pipeline.py --per-level 3   # backfill
  python3 sim_pipeline.py --mock --dry    # test the flow without any API
"""
import argparse, json, os, random, re, subprocess, sys, tempfile, time, urllib.parse
from pipeline import LANG, LEVEL, GEN_ORDER, REV_ORDER, HERE, BAD_PY, have, call_llm, parse_json, nz, sb, stages_of

CATEGORIES = ["bug", "feature", "incident"]
MAIL_KEYS = ["category", "sender_name", "sender_role", "subject", "body"]

# Total lines of the solved project and number of files per difficulty
SIZE = {1: (25, 2), 2: (40, 3), 3: (55, 4)}
EXT = {"js": "js", "py": "py"}
SIM_REVIEW = (
    "You review a work task for a company simulator. Reply with ONE JSON object only: "
    '{"verdict":"pass" or "fail","reasons":["..."]}. You see the files the learner starts with, the e-mail, the specification and the tests. '
    "The reference solution is kept secret and already passed every test, so do not run code. In a `bug` task the files are complete code "
    "that contains bugs on purpose. Fail ONLY for a real problem: a test checks behaviour that neither the e-mail nor the text describes; "
    "the description is ambiguous or contradicts a test; a comment or name gives the answer away; the task is a school exercise; the English is broken.")

def prompts(field, level, lang, category, stages, avoid, problems):
    lines, count = SIZE[level]
    ext = EXT[lang]
    fmt = ('tests=[{"test":"<JS expression that is true when correct>","fail":"<message>"}]' if lang == "js" else
           'tests=[{"expr":"<Python expression>","expect":"<repr() of the result>","fail":"<message>"}]')
    runtime = ("JavaScript (CommonJS) in a browser Worker: split the code with require('./name') and module.exports. No Node APIs, "
               "no DOM, no fetch, no npm packages" if lang == "js" else
               "Python 3 standard library only: split the code into modules and import them. No file access, no network, no input()")
    system = open(os.path.join(HERE, "sim_instructions.md"), encoding="utf-8").read() + (
        f"\n## This task\nField: {field}. Category: {category}. Difficulty: {LEVEL[level]}.\nLanguage: {runtime}.\n"
        f"The project has at least {count} files and the solved project at least {lines} non-empty lines in total (aim for about {lines * 3 // 2} lines). "
        f"The first file is main.{ext}: it loads the other modules, has every function or name the tests use in its scope "
        f"and prints a demo of at least 3 lines. Put data in its own module.\n"
        f"Write 5-7 tests; they run at the end of main.{ext}. {fmt}\nChoose `stage` from: {', '.join(stages)}.\n"
        f"Do NOT reuse these titles or ideas: {', '.join(avoid[-60:]) or 'none yet'}.")
    user = f"Write one new {LEVEL[level]} {category} task for the field {field}."
    if problems:
        user += "\n\nYour previous attempt was rejected. Fix these problems:\n- " + "\n- ".join(problems[:8])
    return system, user

def run_project(lang, files, key, tests):
    """runs main with the checks appended; returns (error, printed lines, passed flags)"""
    main = f"main.{EXT[lang]}"
    with tempfile.TemporaryDirectory() as d:
        for f in files:
            path = os.path.join(d, f["name"])
            os.makedirs(os.path.dirname(path), exist_ok=True)
            code = f[key]
            if f["name"] == main and lang == "js":
                code += "\n;" + "\n".join(f"try{{console.log('@@', !!({t['test']}));}}catch(e){{console.log('@@', false);}}" for t in tests)
            elif f["name"] == main:
                code += "\n" + "\n".join(f"try:\n    print('@@', repr({t['expr']}) == {t['expect']!r})\nexcept Exception:\n    print('@@', False)" for t in tests)
            with open(path, "w", encoding="utf-8") as out: out.write(code)
        cmd = ["node", main] if lang == "js" else [sys.executable, "-I", "-c", f"import sys,runpy;sys.path.insert(0,'.');runpy.run_path('{main}',run_name='__main__')"]
        try:
            o = subprocess.run(cmd, capture_output=True, text=True, timeout=15, cwd=d, env={"PATH": os.environ.get("PATH", "")})
        except subprocess.TimeoutExpired:
            return "timed out", [], []
    lines = o.stdout.splitlines()
    error = "" if o.returncode == 0 else (o.stderr.strip().splitlines() or ["crashed"])[-1][:200]
    return error, [l for l in lines if not l.startswith("@@")], [l.lower().endswith("true") for l in lines if l.startswith("@@")]

def check(task, lang, level, category):
    missing = [k for k in MAIL_KEYS + ["title", "stage", "text", "hint", "files", "tests"] if not task.get(k)]
    if missing: return ["missing fields: " + ", ".join(missing)]
    if "{name}" not in task["body"]: return ["body must greet {name}"]
    if len(task["body"]) < 350: return ["the e-mail is too short"]
    task["category"] = category
    files, tests = task["files"], task["tests"]
    lines, count = SIZE[level]
    name_ok = re.compile(r"^(?!.*\.\.)[\w-]+(/[\w-]+)*\.(js|py|json|md)$")
    if not isinstance(files, list) or not all(isinstance(f, dict) and name_ok.match(str(f.get("name", ""))) and isinstance(f.get("starter"), str) for f in files):
        return ["files must be a list of {name, starter, solution}"]
    for f in files:
        f["solution"] = f.get("solution") or f["starter"]
    if files[0]["name"] != f"main.{EXT[lang]}": return [f"the first file must be main.{EXT[lang]}"]
    if len(files) < count: return [f"needs at least {count} files"]
    total = sum(nz(f["solution"]) for f in files)
    if total < lines: return [f"the solved project has {total} non-empty lines, needs at least {lines}"]
    if not isinstance(tests, list) or not 3 <= len(tests) <= 8: return ["need 3-8 tests"]
    if all(f["starter"].strip() == f["solution"].strip() for f in files): return ["starter equals solution"]
    for f in files:
        code = f["starter"] + "\n" + f["solution"]
        if lang == "js" and re.search(r"require\(\s*[\"'](?!\.)|process\.|fetch\s*\(|XMLHttpRequest", code): return ["forbidden API used"]
        if lang == "py" and BAD_PY.search(code): return ["forbidden API used"]
    error, shown, passed = run_project(lang, files, "solution", tests)
    if error: return ["solution crashes: " + error]
    problems = [] if len(shown) >= 3 else ["solution prints fewer than 3 lines"]
    if len(passed) != len(tests): return ["the tests did not all run"]
    problems += [f"test fails on the solution: {t.get('test') or t.get('expr')}"[:200] for t, ok in zip(tests, passed) if not ok]
    error, _, passed = run_project(lang, files, "starter", tests)
    if not error and passed and all(passed): problems.append("starter already passes all tests")
    return problems

def to_project_step(task, lang):
    main, rest = task["files"][0], task["files"][1:]
    checks = ([{"test": t["test"], "fail": t["fail"]} for t in task["tests"]] if lang == "js" else
              [{"type": "eval", "pre": "", "expr": t["expr"], "expect": t["expect"], "fail": t["fail"]} for t in task["tests"]])
    step = {"type": "code" if lang == "js" else "sim", "title": task["title"], "text": task["text"], "hint": task["hint"],
            "main": main["name"], "starter": main["starter"], "files": {f["name"]: f["starter"] for f in rest},
            "solution": {f["name"]: f["solution"] for f in task["files"]}, "checks": checks}
    if lang == "py": step["sim"] = "python"
    return step

def ask(provider, system, user, log):
    """one call; waits once when the free tier says slow down"""
    for wait in (65, 0):
        try:
            return parse_json(re.sub(r",(\s*[}\]])", r"\1", call_llm(provider, system, user).strip()))
        except RuntimeError as e:
            if "HTTP 429" not in str(e) or not wait: raise
            log(f"  {provider} rate limit, waiting {wait}s")
            time.sleep(wait)

def mock_task(lang):
    main = ("const { total } = require('./cart');\nconsole.log(total([2]));\nconsole.log('a');\nconsole.log('b');\n" if lang == "js" else
            "from cart import total\nprint(total([2]))\nprint('a')\nprint('b')\n")
    good = ("module.exports.total = (l) => l.reduce((s, n) => s + n, 0);\n" if lang == "js" else "def total(l):\n    return sum(l)\n")
    bad = good.replace("s + n", "s").replace("sum(l)", "0")
    filler = "".join(f"const v{i} = {i};\n" if lang == "js" else f"v{i} = {i}\n" for i in range(100))
    test = {"test": "total([1,2]) === 3", "expr": "total([1,2])", "expect": "3", "fail": "Wrong sum."}
    return {"title": f"Mock task {random.randint(1000, 9999)}", "stage": "Mock stage", "text": "t", "hint": "h", "category": "bug",
            "sender_name": "Emma Carter", "sender_role": "Engineering Manager", "subject": "Mock request",
            "body": "Hi {name},\n\n" + "We need this fixed at {company} before the release. " * 8, "tests": [test] * 3,
            "files": [{"name": f"main.{EXT[lang]}", "starter": main}, {"name": f"cart.{EXT[lang]}", "starter": bad + filler, "solution": good + filler},
                      {"name": f"a.{EXT[lang]}", "starter": ""}, {"name": f"b.{EXT[lang]}", "starter": ""}]}

def one(field, level, category, stages, avoid, mock, log):
    lang, problems = LANG[field], []
    for attempt in range(1, 5):
        system, user = prompts(field, level, lang, category, list(stages), avoid, problems)
        task, used = None, None
        for p in (["mock"] if mock else [p for p in GEN_ORDER if have(p)]):
            try:
                task, used = mock_task(lang) if p == "mock" else ask(p, system, user, log), p
                break
            except Exception as e:
                log(f"  {p} failed: {str(e)[:160]}")
        if task is None: return None
        if str(task.get("title", "")).lower() in (a.lower() for a in avoid):
            problems = ["title already exists, choose another idea"]; continue
        problems = check(task, lang, level, category)
        if problems: log(f"  attempt {attempt} ({used}) mechanical: {problems[0][:140]}"); continue
        if mock: return task
        shown = {**task, "files": [{"name": f["name"], "content": f["starter"]} for f in task["files"]]}
        verdict = None
        # another provider reviews; the writer's own provider only when nobody else answers
        for p in sorted([p for p in REV_ORDER if have(p)], key=lambda p: p == used):
            try:
                verdict = ask(p, SIM_REVIEW, f"Field: {field}. Difficulty: {LEVEL[level]}. Category: {category}.\n\n" + json.dumps(shown, ensure_ascii=False), log)
                break
            except Exception as e:
                log(f"  reviewer {p} failed: {str(e)[:120]}")
        if verdict is None: log("  no reviewer available"); return None
        if verdict.get("verdict") == "pass": return task
        problems = ["reviewer: " + r for r in verdict.get("reasons", ["rejected"])]
        log(f"  attempt {attempt} ({used}) review: {problems[0][:140]}")
    return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fields", default=",".join(LANG)); ap.add_argument("--per-level", type=int, default=1)
    ap.add_argument("--dry", action="store_true"); ap.add_argument("--mock", action="store_true")
    ap.add_argument("--topup", type=int, default=0); ap.add_argument("--max-per-field", type=int, default=9)
    a = ap.parse_args()
    log = lambda m: print(m, flush=True)
    added = failed = 0
    if a.topup:
        rows = sb("rpc/sim_bank_need", {}, "POST") or []
        plan = [(r["field"], [1 + i % 3 for i in range(min(a.topup - r["unseen"], a.max_per_field))]) for r in rows]
        if not rows: log("no simulator users yet: create your company on the site first")
    else:
        plan = [(f.strip(), [lv for lv in (1, 2, 3) for _ in range(a.per_level)]) for f in a.fields.split(",") if f.strip()]
    for field, levels in plan:
        if field not in LANG: log(f"unknown field '{field}'"); failed += 1; continue
        if a.mock and a.dry: stages, avoid, count = {"Mock stage": None}, [], 0
        else:
            stages = stages_of(field)
            avoid = [r["title"] for r in sb("sim_task_bank?select=title&order=created_at&field=eq." + urllib.parse.quote(field))]
            count = len(avoid)
        for level in levels:
            category = CATEGORIES[count % 3]
            log(f"{field} / {LEVEL[level]} / {category}")
            task = one(field, level, category, stages, avoid, a.mock, log)
            if not task: failed += 1; log("  -> no task this time"); continue
            row = {"field": field, "difficulty": level, **{k: task[k] for k in MAIL_KEYS}, "title": task["title"],
                   "step": to_project_step(task, LANG[field])}
            if not a.dry: sb("sim_task_bank", row, "POST", "return=minimal")
            avoid.append(task["title"]); added += 1; count += 1
            log(f"  -> {'(dry) ' if a.dry else ''}added '{task['title']}'")
    log(f"done: added {added}, failed {failed}")
    if added == 0 and failed > 0: sys.exit(1)

if __name__ == "__main__":
    main()

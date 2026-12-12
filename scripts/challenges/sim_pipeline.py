#!/usr/bin/env python3
"""Company-simulator task generator: same providers, checks and review as the daily challenges.

  python3 sim_pipeline.py --topup 15      # only fields with learners, until 15 unseen tasks each
  python3 sim_pipeline.py                 # 1 task per field x level
  python3 sim_pipeline.py --per-level 3   # backfill
  python3 sim_pipeline.py --mock --dry    # test the flow without any API
"""
import argparse, json, os, random, sys
from pipeline import (LANG, LEVEL, MIN_LINES, GEN_ORDER, REV_ORDER, REVIEW_SYSTEM, HERE, have, call_llm, parse_json,
                      load_samples, verify, to_step, sb, stages_of)
import urllib.parse

CATEGORIES = ["bug", "feature", "incident"]
MAIL_KEYS = ["category", "sender_name", "sender_role", "subject", "body"]

def prompts(field, level, lang, category, stages, avoid, problems):
    fmt = ('tests=[{"test":"<JS expression that is true when correct>","fail":"<message>"}]' if lang == "js" else
           'tests=[{"expr":"<Python expression>","expect":"<repr() of the result>","fail":"<message>"}]')
    runtime = ("JavaScript that runs in a browser Worker: no require, no Node APIs, no DOM, no fetch" if lang == "js"
               else "Python 3 standard library only: no files, no network, no input()")
    system = open(os.path.join(HERE, "sim_instructions.md")).read() + (
        f"\n## This task\nField: {field}. Category: {category}. Difficulty: {LEVEL[level]} "
        f"(the solution has at least {MIN_LINES[level]} non-empty lines).\nLanguage: {runtime}.\n"
        f"The file is a small program: functions plus a demo that prints at least 3 lines. `solution` uses the same names. "
        f"Write 4-6 tests. {fmt}\nChoose `stage` from: {', '.join(stages)}.\n"
        f"Do NOT reuse these titles or ideas: {', '.join(avoid[-60:]) or 'none yet'}.")
    user = f"Write one new {LEVEL[level]} {category} task for the field {field}."
    if problems:
        user += "\n\nYour previous attempt was rejected. Fix these problems:\n- " + "\n- ".join(problems[:8])
    return system, user

def check(task, lang, level, category):
    missing = [k for k in MAIL_KEYS if not str(task.get(k) or "").strip()]
    if missing: return ["missing fields: " + ", ".join(missing)]
    if "{name}" not in task["body"]: return ["body must greet {name}"]
    if len(task["body"]) < 350: return ["the e-mail is too short"]
    task["category"] = category
    return verify(task, lang, level, bug=category == "bug")

def mock_task(lang):
    t = json.loads(json.dumps(next(s for s in load_samples() if s["lang"] == lang)["task"]))
    t.update(title=f"Mock task {random.randint(1000, 9999)}", category="feature", sender_name="Emma Carter", sender_role="Engineering Manager",
             subject="Mock request", body="Hi {name},\n\n" + "We need this fixed at {company} before the release. " * 8)
    return t

def one(field, level, category, stages, avoid, mock, log):
    lang, problems = LANG[field], []
    for attempt in range(1, 4):
        system, user = prompts(field, level, lang, category, list(stages), avoid, problems)
        task, used = None, None
        for p in (["mock"] if mock else [p for p in GEN_ORDER if have(p)]):
            try:
                task, used = mock_task(lang) if p == "mock" else parse_json(call_llm(p, system, user)), p
                break
            except Exception as e:
                log(f"  {p} failed: {str(e)[:160]}")
        if task is None: return None
        if str(task.get("title", "")).lower() in (a.lower() for a in avoid):
            problems = ["title already exists, choose another idea"]; continue
        problems = check(task, lang, level, "feature" if mock else category)
        if problems: log(f"  attempt {attempt} ({used}) mechanical: {problems[0][:140]}"); continue
        if mock: return task
        verdict = None
        for p in [p for p in REV_ORDER if p != used and have(p)]:
            try:
                extra = " This is a company work task sent by e-mail. In a `bug` task the starter is SUPPOSED to be complete code with bugs."
                verdict = parse_json(call_llm(p, REVIEW_SYSTEM + extra, f"Field: {field}. Difficulty: {LEVEL[level]}. Category: {category}.\n\n" + json.dumps(task, ensure_ascii=False)))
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
                   "step": to_step(task, LANG[field])}
            if not a.dry: sb("sim_task_bank", row, "POST", "return=minimal")
            avoid.append(task["title"]); added += 1; count += 1
            log(f"  -> {'(dry) ' if a.dry else ''}added '{task['title']}'")
    log(f"done: added {added}, failed {failed}")
    if added == 0 and failed > 0: sys.exit(1)

if __name__ == "__main__":
    main()

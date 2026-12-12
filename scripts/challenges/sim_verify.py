#!/usr/bin/env python3
"""Re-runs waiting Python and web-page solutions of the simulator on the server.

Python runs inside Docker without network; pages run in headless Chromium with every request blocked.
  python3 sim_verify.py            # needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
"""
import datetime, os, secrets, subprocess, tempfile
from pipeline import sb
from web_page import run_page

def run_python(step, files, sandbox=True):
    """returns '' when every check passes, else the reason"""
    main, mark = step.get("main") or "main.py", secrets.token_hex(8)
    tests = "\n".join(f"try:\n    print({mark!r}, repr({c['expr']}) == {c['expect']!r})\nexcept Exception:\n    print({mark!r}, False)" for c in step["checks"])
    with tempfile.TemporaryDirectory() as d:
        os.chmod(d, 0o755)
        for name, code in {**files, main: files.get(main, "") + "\n" + tests}.items():
            path = os.path.realpath(os.path.join(d, name))
            if not path.startswith(os.path.realpath(d) + os.sep): return "invalid file name"
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f: f.write(code)
        start = f"import sys,runpy;sys.path.insert(0,'.');runpy.run_path({main!r},run_name='__main__')"
        cmd = (["docker", "run", "--rm", "--network", "none", "--read-only", "--memory", "256m", "--pids-limit", "64",
                "-v", f"{d}:/w:ro", "-w", "/w", "-e", "PYTHONDONTWRITEBYTECODE=1", "python:3.12-slim", "python", "-c", start]
               if sandbox else ["python3", "-B", "-I", "-c", start])
        try:
            o = subprocess.run(cmd, capture_output=True, text=True, timeout=30, cwd=d)
        except subprocess.TimeoutExpired:
            return "the code ran too long"
    if o.returncode: return (o.stderr.strip().splitlines() or ["the code crashed"])[-1][:300]
    results = [l.split()[1] == "True" for l in o.stdout.splitlines() if l.startswith(mark)]
    failed = [c["fail"] for c, ok in zip(step["checks"], results) if not ok]
    return "" if len(results) == len(step["checks"]) and not failed else "; ".join(failed) or "the checks did not run"

def main():
    rows = sb("sim_mails?select=id,submission,sim_task_bank(step)&kind=eq.task&solved_at=not.is.null&verified_at=is.null&submission=not.is.null&limit=200") or []
    print(f"waiting: {len(rows)}")
    for r in rows:
        step, files = (r.get("sim_task_bank") or {}).get("step"), r["submission"]
        if not step: continue
        try:
            reason = run_page(files, step["checks"]) if step["type"] == "web" else run_python(step, files) if step.get("sim") == "python" else None
        except Exception as e:  # a broken runner must not reject anybody's work
            print(r["id"], "skipped:", str(e)[:200]); continue
        if reason is None: continue
        if reason: sb("rpc/sim_reject", {"p_mail": r["id"], "p_reason": reason}, "POST")
        else: sb("sim_mails?id=eq." + r["id"], {"verified_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}, "PATCH", "return=minimal")
        print(r["id"], "rejected: " + reason[:120] if reason else "verified")

if __name__ == "__main__":
    main()

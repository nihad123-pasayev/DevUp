import { useRef, useState } from "react";
import EditorImport from "react-simple-code-editor";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import { supabase } from "../../supabaseclient";
import Countdown from "./Countdown";
import { askManager } from "./ai";
import { gitInit, gitCommand, nextStep, prBlocker } from "./git";
import { runCode, JS_MODULES, PY_MODULES } from "./runner";
import { CATEGORIES, LEVELS } from "./mailData";

const Editor = EditorImport.default ?? EditorImport;

const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage full or blocked: the code stays in memory */
  }
};

const readGit = (key, starter) => {
  try {
    return JSON.parse(read(key, "")) || gitInit(starter);
  } catch {
    return gitInit(starter);
  }
};

function Workspace({ box, task, side, setSide, tasks, onPick, useGit, onChat }) {
  const step = task.task.step;
  const py = step.sim === "python";
  const file = py ? "main.py" : "main.js";
  const key = `sim:${task.id}`;
  const [code, setCode] = useState(() => read(key, step.starter || ""));
  const [result, setResult] = useState(null);
  const [panel, setPanel] = useState("output");
  const [busy, setBusy] = useState("");
  const [hint, setHint] = useState(false);
  const [term, setTerm] = useState([]);
  const [cmd, setCmd] = useState("");
  const termEnd = useRef(null);
  const [git, setGit] = useState(() => readGit(`sim-git:${task.id}`, step.starter || ""));
  const [pr, setPr] = useState({ title: "", body: "" });
  const [review, setReview] = useState({ busy: false, error: "" });
  const withGit = useGit && !task.solved_at;
  const blocker = withGit ? prBlocker(git, code) : "";
  const slug = task.task.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
  const next = nextStep(git, code, file, `${task.task.category === "feature" ? "feature" : "fix"}/${slug}`);

  const change = (v) => {
    setCode(v);
    write(key, v);
  };

  const getReview = async () => {
    setReview({ busy: true, error: "" });
    const r = await askManager({ mode: "review", id: task.id, code });
    setReview({ busy: false, error: r.error || "" });
    if (!r.error) await box.reload();
  };

  const run = async (submit) => {
    if (busy) return null;
    // With Git, work is handed in through a pull request
    if (submit && blocker) {
      setSide("git");
      return null;
    }
    setBusy(submit ? "submit" : "run");
    setPanel(submit ? "tests" : "output");
    const r = await runCode(step, code);
    setResult({ ...r, submitted: submit });
    // Every check passed: report the task, the mails are written on the server
    if (submit && !r.error && !r.failed.length && !task.solved_at) {
      const { error } = await supabase.rpc("sim_complete", { p_id: task.id });
      if (error) setResult({ ...r, submitted: true, error: "All checks passed, but the report was not sent. Submit again." });
      await box.reload();
      if (!error) getReview();
    }
    setBusy("");
    return r;
  };

  const terminal = async (e) => {
    e.preventDefault();
    const c = cmd.trim();
    setCmd("");
    if (!c) return;
    if (c === "clear") return setTerm([]);
    let out;
    if (c === "help") out = "run / node main.js / python main.py, test, ls, cat <file>, npm ls, pip list, clear\ngit status, branch, checkout -b <name>, add, commit -m \"message\", push, log, diff";
    else if (c === "git" || c.startsWith("git ")) {
      const r = gitCommand(git, c, code, file);
      setGit(r.state);
      write(`sim-git:${task.id}`, JSON.stringify(r.state));
      out = r.out;
    }
    else if (c === "ls") out = `${file}  README.md`;
    else if (c === `cat ${file}`) out = code;
    else if (c === "cat README.md") out = step.text;
    else if (c === "npm ls" || c === "npm list") out = Object.keys(JS_MODULES).join("\n");
    else if (c === "pip list") out = PY_MODULES.join("\n");
    else if (["run", `node ${file}`, `python ${file}`, "test"].includes(c)) {
      const r = await runCode(step, code);
      out = r.error || (c === "test" ? (r.failed.length ? r.failed.map((f) => `FAIL ${f}`).join("\n") : "All checks passed. Now hand it in.") : r.output || "(no output)");
    } else out = `${c.split(" ")[0]}: command not found. Type help.`;
    setTerm((t) => [...t, { c, out }]);
    requestAnimationFrame(() => termEnd.current?.scrollIntoView({ block: "nearest" }));
  };

  const addModule = (name) => {
    const line = py
      ? `import ${name === "scikit-learn" ? "sklearn" : name === "beautifulsoup4" ? "bs4" : name === "pyyaml" ? "yaml" : name}`
      : `const ${JS_MODULES[name][1]} = require("${name}");`;
    if (!code.includes(line)) change(`${line}\n${code}`);
  };

  const keys = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      run(e.shiftKey);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
    }
  };

  const grammar = py ? Prism.languages.python : Prism.languages.javascript;
  const passed = (result?.submitted && !result.error && !result.failed.length) || !!task.solved_at;

  return (
    <div className="ide" onKeyDown={keys}>
      <div className="ide-activity">
        <button type="button" className={side === "files" ? "is-on" : ""} onClick={() => setSide("files")}>Explorer</button>
        <button type="button" className={side === "packages" ? "is-on" : ""} onClick={() => setSide("packages")}>Modules</button>
        {useGit && <button type="button" className={side === "git" ? "is-on" : ""} onClick={() => setSide("git")}>Git</button>}
      </div>

      <div className="ide-side">
        {side === "git" && useGit ? (
          <>
            <div className="ide-label">Source control</div>
            <p>Branch: <b>{git.branch}</b></p>
            {task.solved_at ? (
              <p>Pull request merged.</p>
            ) : (
              <>
                <p>{blocker || "Ready. Open your pull request."}</p>
                {next && (
                  <>
                    <p className="ide-dim">Next command:</p>
                    <button type="button" className="ide-cmd" onClick={() => { setCmd(next); setPanel("terminal"); }} title="Put in the terminal">{next}</button>
                  </>
                )}
              </>
            )}
          </>
        ) : side !== "packages" ? (
          <>
            <div className="ide-label">Tasks</div>
            {tasks.map((m) => (
              <button type="button" key={m.id} className={m.id === task.id ? "is-on" : ""} onClick={() => onPick(m.id)} title={m.task.title}>
                {m.solved_at ? "✓ " : ""}
                {m.task.title}
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="ide-label">Installed ({py ? "pip" : "npm"})</div>
            {(py ? PY_MODULES : Object.keys(JS_MODULES)).map((n) => (
              <button type="button" key={n} onClick={() => addModule(n)} title="Add import to the file">
                {n}
                <span>+ import</span>
              </button>
            ))}
          </>
        )}
      </div>

      <div className="ide-main">
        <div className="ide-bar">
          <span className="ide-tab">{file}</span>
          <div>
            <button type="button" onClick={() => change(step.starter || "")}>Reset</button>
            <button type="button" onClick={() => run(false)} disabled={!!busy} title="Ctrl+Enter">{busy === "run" ? "Running..." : "▶ Run"}</button>
            {withGit ? (
              <button type="button" className="is-primary" onClick={() => { setPr((p) => ({ ...p, title: p.title || git.commits.at(-1)?.msg || "" })); setPanel("pr"); }} disabled={!!busy || !!blocker} title={blocker || "Open a pull request"}>Pull request</button>
            ) : (
              <button type="button" className="is-primary" onClick={() => run(true)} disabled={!!busy} title="Ctrl+Shift+Enter">{busy === "submit" ? "Checking..." : "Submit"}</button>
            )}
          </div>
        </div>
        <div className="ide-scroll">
          <pre className="ide-lines" aria-hidden="true">{code.split("\n").map((_, i) => i + 1).join("\n")}</pre>
          <Editor className="ide-code" value={code} onValueChange={change} highlight={(c) => Prism.highlight(c, grammar, py ? "python" : "javascript")} tabSize={py ? 4 : 2} padding={{ top: 10, bottom: 10, left: 10, right: 20 }} />
        </div>
        <div className="ide-panel">
          <div className="ide-tabs">
            {[["output", "Output"], ["tests", "Tests"], ["terminal", "Terminal"]].map(([id, label]) => (
              <button type="button" key={id} className={panel === id ? "is-on" : ""} onClick={() => setPanel(id)}>{label}</button>
            ))}
          </div>
          <div className="ide-panel-body">
            {!busy && panel === "pr" && (
              <form className="ide-pr" onSubmit={(e) => { e.preventDefault(); run(true); }}>
                <input value={pr.title} onChange={(e) => setPr({ ...pr, title: e.target.value })} placeholder="Pull request title" aria-label="Pull request title" />
                <textarea rows={3} value={pr.body} onChange={(e) => setPr({ ...pr, body: e.target.value })} placeholder="What did you change and why?" aria-label="Description" />
                <button type="submit" disabled={!!blocker || pr.title.trim().length < 5 || pr.body.trim().length < 10}>Open pull request and run checks</button>
                {blocker && <p>{blocker}</p>}
              </form>
            )}
            {busy && <p className="ide-dim">Running... {py && "The first Python run can take a minute while modules load."}</p>}
            {!busy && panel === "output" && (
              <>
                {!result && <p className="ide-dim">Press Run to see the result here.</p>}
                {result?.error && <pre className="is-err">{result.error}</pre>}
                {result && <pre>{result.output || (result.error ? "" : "(no output)")}</pre>}
                {result?.images.map((b, i) => <img key={i} src={`data:image/png;base64,${b}`} alt={`Chart ${i + 1}`} />)}
              </>
            )}
            {!busy && panel === "tests" && (
              <>
                {!result?.submitted && <p className="ide-dim">Checks run when you hand in the task.</p>}
                {result?.submitted && result.error && <pre className="is-err">{result.error}</pre>}
                {result?.submitted && !result.error &&
                  (step.checks || []).map((c, i) => {
                    const bad = result.failed.find((f) => f.startsWith(c.fail));
                    return <p key={i} className={bad ? "is-err" : "is-ok"}>{bad ? `✗ ${bad}` : `✓ Check ${i + 1} passed`}</p>;
                  })}
              </>
            )}
            {!busy && panel === "terminal" && (
              <>
                {term.map((t, i) => (
                  <div key={i}>
                    <div>$ {t.c}</div>
                    <pre>{t.out}</pre>
                  </div>
                ))}
                <form className="ide-term" onSubmit={terminal} ref={termEnd}>
                  <span>$</span>
                  <input value={cmd} onChange={(e) => setCmd(e.target.value)} aria-label="Terminal command" spellCheck="false" autoComplete="off" placeholder="help" />
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="ide-doc">
        <Countdown mail={task} full />
        <h3>{task.task.title}</h3>
        <small>{CATEGORIES[task.task.category]} &middot; {LEVELS[task.task.difficulty]} &middot; from {task.from_name}, {task.task.role}</small>
        {passed && <p className="os-solved" role="status">Task solved. Your report was sent to {task.from_name}.</p>}
        {!!task.solved_at && (
          <div className="ide-review">
            <div className="ide-label">Code review</div>
            {task.review ? (
              <>
                <b>{task.score}/10</b>
                <p>{task.review}</p>
              </>
            ) : (
              <button type="button" onClick={getReview} disabled={review.busy}>{review.busy ? `${task.from_name} is reviewing...` : "Get code review"}</button>
            )}
            {review.error && <p className="ch-error" role="alert">{review.error}</p>}
          </div>
        )}
        <button type="button" onClick={() => onChat(task.id)}>Ask {task.from_name}</button>
        <p className="ide-text">{step.text}</p>
        <button type="button" onClick={() => setHint((h) => !h)}>{hint ? "Hide hint" : "Show hint"}</button>
        {hint && <p className="ide-hint">{step.hint}</p>}
        <div className="ide-label">Manager's request</div>
        <div className="ide-request">{task.body}</div>
      </div>
    </div>
  );
}

export default function Ide({ box, taskId, onPick, useGit, onChat }) {
  const [side, setSide] = useState("files");
  const tasks = (box.mails || []).filter((m) => m.task).sort((a, b) => Number(!!a.solved_at) - Number(!!b.solved_at));
  const task = tasks.find((m) => m.id === taskId) || tasks[0];
  if (!task) return <p className="os-empty">{box.error || (box.mails ? "No tasks yet. Your manager will send one to your inbox." : "Loading...")}</p>;
  return <Workspace key={task.id} box={box} task={task} tasks={tasks} side={side} setSide={setSide} onPick={onPick} useGit={useGit} onChat={onChat} />;
}

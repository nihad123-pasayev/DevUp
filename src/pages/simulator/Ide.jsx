import { useEffect, useRef, useState } from "react";
import EditorImport from "react-simple-code-editor";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import { supabase } from "../../supabaseclient";
import Countdown from "./Countdown";
import { askManager } from "./ai";
import { installedPackages, installPackage } from "./npmPackages";
import { gitInit, gitCommand, nextStep, prBlocker, uploadLine } from "./git";
import { runCode, JS_BUILTINS, JS_MODULES, PY_MODULES } from "./runner";

const JS_READY = () => [...JS_BUILTINS, ...Object.keys(JS_MODULES)];

// Python has a fixed set, JavaScript can install any package from npm
async function installMessage(command) {
  const [tool, , ...names] = command.split(/\s+/);
  const wanted = names.filter((n) => !n.startsWith("-"));
  if (!wanted.length) return "All libraries are already installed.";
  const out = [];
  for (const n of wanted) {
    if (tool === "pip") out.push(PY_MODULES.includes(n) ? `${n} is already installed. Use: import ${n}` : `${n} is not available here. Available: ${PY_MODULES.join(", ")}`);
    else if (JS_READY().includes(n)) out.push(`${n} is already installed. Use: const x = require("${n}")`);
    else out.push(await installPackage(n));
  }
  return out.join("\n");
}
import { CATEGORIES, LEVELS } from "./mailData";
import { mainName, starterFiles, projectKey, readProject, readWork, readmeOf, same, stamp } from "./project";
import { buildPage } from "./web";

const Editor = EditorImport.default ?? EditorImport;

const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage full or blocked: the code stays in memory */
  }
};

// Saves the work in the browser at once and on the server shortly after
function useWork(task) {
  const work = useRef(null);
  const timer = useRef(null);
  const [state, setState] = useState("");
  const update = (patch) => {
    work.current = { ...(work.current || readWork(task)), ...patch, at: stamp() };
    write(projectKey(task.id), JSON.stringify(work.current));
    clearTimeout(timer.current);
    setState("Saving...");
    timer.current = setTimeout(flush, 1500);
  };
  const flush = async () => {
    clearTimeout(timer.current);
    timer.current = null;
    const { error } = await supabase.rpc("sim_work_save", { p_mail: task.id, p_data: work.current });
    setState(error ? "Saved in this browser only" : "Saved");
  };
  useEffect(
    () => () => {
      if (timer.current) flush();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return { update, state };
}

// Asks the server to check the solution; only the server can close a task
async function verify(id, files) {
  const { data, error } = await supabase.functions.invoke("sim-verify", { body: { id, files, packages: installedPackages() } });
  return error ? { error: "The server did not answer. Try again." } : data;
}

function Workspace({ box, task, side, setSide, tasks, onPick, useGit, onChat }) {
  // seeing an urgent task in the editor counts as opening it: its 30 minutes start
  const { act } = box;
  const waiting = task.urgent && !task.due_at && !task.solved_at;
  useEffect(() => {
    if (waiting) act(task.id, "read");
  }, [waiting, task.id, act]);
  const step = task.task.step;
  const py = step.sim === "python";
  const web = step.type === "web";
  const main = mainName(step);
  const start = starterFiles(step);
  const [files, setFiles] = useState(() => readProject(task));
  const [file, setFile] = useState(main);
  const [tabs, setTabs] = useState([main]);
  const [newName, setNewName] = useState(null);
  const readme = file === "README.md";
  const code = readme ? readmeOf(task) : files[file] ?? "";
  const [result, setResult] = useState(null);
  const [panel, setPanel] = useState("output");
  const [busy, setBusy] = useState("");
  const [hint, setHint] = useState(false);
  const [term, setTerm] = useState([]);
  const [cmd, setCmd] = useState("");
  const termEnd = useRef(null);
  const [saved] = useState(() => readWork(task));
  const [git, setGit] = useState(() => (saved.git && typeof saved.git.base === "object" ? saved.git : gitInit(start)));
  const [team, setTeam] = useState(() => saved.pr || null);
  const [preview, setPreview] = useState(web);
  const [problem, setProblem] = useState(null);
  const work = useWork(task);
  const [notice, setNotice] = useState("");
  const [pr, setPr] = useState({ title: "", body: "" });
  const [review, setReview] = useState({ busy: false, error: "" });
  const withGit = useGit && !task.solved_at;
  const asked = team && !team.approved && same(team.files, files) ? "Fix the review comments, then commit and push." : "";
  const blocker = withGit ? prBlocker(git, files) || asked : "";
  const slug = task.task.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
  const branch = `${task.task.category === "feature" ? "feature" : "fix"}/${slug}`;
  const next = nextStep(git, files, branch);
  const upload = blocker ? uploadLine(git, files, branch) : "";

  const save = (all) => {
    setFiles(all);
    work.update({ files: all });
  };
  const change = (v) => {
    if (!readme) save({ ...files, [file]: v });
  };
  const show = (name) => {
    setTabs((t) => (t.includes(name) ? t : [...t, name]));
    setFile(name);
  };
  const closeTab = (name) => {
    const rest = tabs.filter((t) => t !== name);
    setTabs(rest.length ? rest : [main]);
    if (name === file) setFile(rest.at(-1) || main);
  };
  const addFile = (e) => {
    e.preventDefault();
    const name = newName.trim();
    const ext = web ? "html" : py ? "py" : "js";
    const full = /\.[a-z]+$/i.test(name) ? name : `${name}.${ext}`;
    if (!/^[\w-]+(\/[\w-]+)*\.(js|py|json|md|txt|html|css)$/.test(full) || full in files || full === "README.md") return;
    save({ ...files, [full]: "" });
    setNewName(null);
    show(full);
  };
  const removeFile = (name) => {
    if (!window.confirm(`Delete ${name}?`)) return;
    const all = { ...files };
    delete all[name];
    save(all);
    closeTab(name);
  };

  const allCode = () => Object.entries(files).map(([n, c]) => `// ===== ${n} =====\n${c}`).join("\n\n");
  const extend = async () => {
    if (!window.confirm("Spend 50 coins to move this deadline by 24 hours?")) return;
    const { error } = await supabase.rpc("sim_extend", { p_mail: task.id });
    setNotice(error ? error.message : "");
    await box.reload();
  };

  const getReview = async () => {
    setReview({ busy: true, error: "" });
    const r = await askManager({ mode: "review", id: task.id, code: allCode() });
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
    const r = await runCode(step, files, main);
    setResult({ ...r, submitted: submit });
    if (submit && !r.error && !r.failed.length && !task.solved_at) await handIn(r);
    setBusy("");
    return r;
  };

  // Local checks passed: teammates read the pull request, then the server checks it
  const handIn = async (r) => {
    if (withGit) {
      setBusy("team");
      const round = team ? 1 : 0;
      const t = await askManager({ mode: "pr", id: task.id, code: allCode(), title: pr.title, body: pr.body, round });
      // a busy AI must not block the work
      const verdict = t.error ? { approved: true, comments: [] } : t;
      const next = { ...verdict, files, round: round + 1 };
      setTeam(next);
      work.update({ pr: next });
      if (!verdict.approved) {
        setPanel("review");
        return;
      }
      setBusy("submit");
    }
    const v = await verify(task.id, files);
    if (!v.ok) {
      setResult({ ...r, submitted: true, error: v.error || `Server checks failed:\n${(v.failed || []).join("\n")}` });
      return;
    }
    await box.reload();
    getReview();
  };

  const terminal = async (e) => {
    e.preventDefault();
    const c = cmd.trim();
    setCmd("");
    if (!c) return;
    if (c === "clear") return setTerm([]);
    let out;
    if (c === "help") out = `run / ${py ? "python" : "node"} ${main}, test, ls, cat <file>, npm ls, pip list, clear\ngit status, branch, checkout -b <name>, add, commit -m "message", push, log, diff`;
    else if (/^(npm (install|i|add)|pip install)( |$)/.test(c)) out = await installMessage(c);
    else if (c === "git" || c.startsWith("git ")) {
      // "git add . && git commit ..." runs one after another (&& inside quotes is text)
      let state = git;
      const lines = [];
      for (const part of c.split(/&&(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
        const r = gitCommand(state, part.trim(), files);
        state = r.state;
        if (r.out) lines.push(r.out);
      }
      setGit(state);
      if (state !== git) work.update({ git: state, files });
      out = lines.join("\n");
    }
    else if (c === "ls") out = [...Object.keys(files), "README.md"].join("  ");
    else if (c.startsWith("cat ")) out = c === "cat README.md" ? step.text : files[c.slice(4)] ?? `cat: ${c.slice(4)}: No such file`;
    else if (c === "npm ls" || c === "npm list") out = [...JS_READY(), ...Object.keys(installedPackages())].join("\n");
    else if (c === "pip list") out = PY_MODULES.join("\n");
    else if (["run", `node ${main}`, `python ${main}`, "test"].includes(c)) {
      const r = await runCode(step, files, main);
      out = r.error || (c === "test" ? (r.failed.length ? r.failed.map((f) => `FAIL ${f}`).join("\n") : "All checks passed. Now hand it in.") : r.output || "(no output)");
    } else out = `${c.split(" ")[0]}: command not found. Type help.`;
    setTerm((t) => [...t, { c, out }]);
    requestAnimationFrame(() => termEnd.current?.scrollIntoView({ block: "nearest" }));
  };

  const addModule = (name) => {
    const line = py
      ? `import ${name === "scikit-learn" ? "sklearn" : name === "beautifulsoup4" ? "bs4" : name === "pyyaml" ? "yaml" : name}`
      : `const ${JS_MODULES[name]?.[1] || name.replace(/^@/, "").replace(/\W+(\w?)/g, (_, c) => c.toUpperCase())} = require("${name}");`;
    if (!readme && !code.includes(line)) change(`${line}\n${code}`);
  };

  const keys = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      run(e.shiftKey);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
    }
  };

  const lang = file.endsWith(".html") ? "markup" : file.endsWith(".css") ? "css" : py ? "python" : "javascript";
  const grammar = /\.(md|txt)$/.test(file) ? {} : Prism.languages[lang];
  const passed = !!task.solved_at;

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
            <div className="ide-label">
              Files
              <button type="button" title="New file" aria-label="New file" onClick={() => setNewName("")}>+</button>
            </div>
            {newName !== null && (
              <form onSubmit={addFile}>
                <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onBlur={() => !newName && setNewName(null)} placeholder={py ? "utils.py" : "utils.js"} aria-label="File name" />
              </form>
            )}
            {[...Object.keys(files).sort((a, b) => Number(b === main) - Number(a === main) || a.localeCompare(b)), "README.md"].map((n) => (
              <div className="ide-file" key={n}>
                <button type="button" className={n === file ? "is-on" : ""} onClick={() => show(n)}>
                  {n}
                  {n !== "README.md" && n in start && files[n] !== start[n] && <span>M</span>}
                </button>
                {n !== "README.md" && !(n in start) && <button type="button" aria-label={`Delete ${n}`} onClick={() => removeFile(n)}>&#10005;</button>}
              </div>
            ))}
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
            {(py ? PY_MODULES : [...Object.keys(JS_MODULES), ...Object.keys(installedPackages())]).map((n) => (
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
          <div className="ide-open">
            {tabs.map((t) => (
              <span key={t} className={`ide-tab${t === file ? " is-on" : ""}`}>
                <button type="button" onClick={() => setFile(t)}>{t}</button>
                {tabs.length > 1 && <button type="button" aria-label={`Close ${t}`} onClick={() => closeTab(t)}>&#10005;</button>}
              </span>
            ))}
          </div>
          <div>
            {web && <button type="button" onClick={() => setPreview((p) => !p)} aria-pressed={preview}>Preview</button>}
            <button type="button" onClick={() => change(start[file] ?? "")} disabled={!(file in start)} title="Restore this file">Reset</button>
            <button type="button" onClick={() => run(false)} disabled={!!busy} title="Ctrl+Enter">{busy === "run" ? "Running..." : "▶ Run"}</button>
            {withGit ? (
              <span className="ide-prwrap">
                <button type="button" className="is-primary" onClick={() => { setPr((p) => ({ ...p, title: p.title || git.commits.at(-1)?.msg || "" })); setPanel("pr"); }} disabled={!!busy || !!blocker} aria-disabled={!!blocker} aria-describedby={blocker ? "ide-prtip" : undefined}>Pull request</button>
                {blocker && (
                  <span className="ide-prtip" id="ide-prtip" role="tooltip">
                    <b>First send your code with Git.</b> {blocker}
                    {next && <>Type in the Terminal: <code>{next}</code></>}
                  </span>
                )}
              </span>
            ) : (
              <button type="button" className="is-primary" onClick={() => run(true)} disabled={!!busy} title="Ctrl+Shift+Enter">{busy === "submit" ? "Checking..." : "Submit"}</button>
            )}
          </div>
        </div>
        {upload && <p className="ide-upload">First upload your work to Git. Paste in the terminal: <code>{upload}</code></p>}
        {withGit && blocker && !upload && <p className="ide-upload">Change the code first, then upload it to Git.</p>}
        <div className="ide-split">
        <div className="ide-scroll">
          <pre className="ide-lines" aria-hidden="true">{code.split("\n").map((_, i) => i + 1).join("\n")}</pre>
          <Editor className="ide-code" value={code} onValueChange={change} readOnly={readme} highlight={(c) => Prism.highlight(c, grammar, lang)} tabSize={py ? 4 : 2} padding={{ top: 10, bottom: 10, left: 10, right: 20 }} />
        </div>
        {web && preview && <iframe className="ide-preview" title="Preview" sandbox="allow-scripts" srcDoc={buildPage(files)} />}
        </div>
        <div className="ide-panel">
          <div className="ide-tabs">
            <span className="ide-saved">{work.state}</span>
            {[["output", "Output"], ["tests", "Tests"], ["terminal", "Terminal"], ...(team ? [["review", "Pull request"]] : [])].map(([id, label]) => (
              <button type="button" key={id} className={panel === id ? "is-on" : ""} onClick={() => setPanel(id)}>{label}</button>
            ))}
          </div>
          <div className="ide-panel-body">
            {!busy && panel === "pr" && (
              <form className="ide-pr" onSubmit={(e) => { e.preventDefault(); run(true); }}>
                <input value={pr.title} onChange={(e) => setPr({ ...pr, title: e.target.value })} placeholder="Pull request title" aria-label="Pull request title" />
                <textarea rows={3} value={pr.body} onChange={(e) => setPr({ ...pr, body: e.target.value })} placeholder="What did you change and why?" aria-label="Description" />
                <button type="submit" disabled={!!blocker || pr.title.trim().length < 5 || pr.body.trim().length < 10}>Open pull request and run checks</button>
                {blocker && <p>{blocker}{next && <> Type in the Terminal: <code>{next}</code></>}</p>}
              </form>
            )}
            {busy && <p className="ide-dim">{busy === "team" ? "Your teammates are reviewing the pull request..." : `Running... ${py ? "The first Python run can take a minute while modules load." : ""}`}</p>}
            {!busy && panel === "review" && team && (
              <>
                <p className={team.approved ? "is-ok" : "is-err"}>{team.approved ? "Approved" : "Changes requested"}</p>
                {team.comments.map((c, i) => (
                  <div className="ide-comment" key={i}>
                    <b>{c.author}</b> <span className="ide-dim">{c.file}</span>
                    <p>{c.text}</p>
                  </div>
                ))}
              </>
            )}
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
        {!task.solved_at && !task.urgent && !task.extended && new Date(task.due_at).getTime() > stamp() && (
          <button type="button" className="ide-extend" onClick={extend}>+24h for 50 coins</button>
        )}
        {notice && <p className="ch-error" role="alert">{notice}</p>}
        <h3>{task.task.title}</h3>
        <small>{CATEGORIES[task.task.category]} &middot; {LEVELS[task.task.difficulty]} &middot; from {task.from_name}, {task.task.role}</small>
        {passed && <p className="os-solved" role="status">Task solved. Your report was sent to {task.from_name}.{task.verified_at ? "" : " The server check is queued."}</p>}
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
        {!task.solved_at &&
          (problem === null ? (
            <button type="button" onClick={() => setProblem({ text: "", error: "" })}>There is a problem with this task</button>
          ) : (
            <form
              className="ide-problem"
              onSubmit={async (e) => {
                e.preventDefault();
                const { error } = await supabase.rpc("sim_skip", { p_mail: task.id, p_reason: problem.text });
                if (error) setProblem({ ...problem, error: error.message });
                else await box.reload();
              }}
            >
              <textarea rows={3} value={problem.text} maxLength={500} placeholder="What is wrong with it?" aria-label="Problem" onChange={(e) => setProblem({ ...problem, text: e.target.value })} />
              <button type="submit" disabled={problem.text.trim().length < 10}>Report and close task</button>
              <button type="button" onClick={() => setProblem(null)}>Cancel</button>
              {problem.error && <p className="ch-error" role="alert">{problem.error}</p>}
            </form>
          ))}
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

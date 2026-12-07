import "./Sims.css";
import "./PyLab.css";
import { useEffect, useState } from "react";
import { runPy, warmupPy } from "./pyClient.js";

export default function PyLab({ step, value, onChange }) {
  const st = value || { code: step.starter || "", ran: false };
  const [busy, setBusy] = useState(false);
  const [figs, setFigs] = useState([]);

  useEffect(() => {
    warmupPy();
  }, []);

  async function run() {
    if (busy) return;
    setBusy(true);
    const r = await runPy({
      code: st.code,
      files: step.files || {},
      checks: step.checks || [],
    });
    setBusy(false);
    setFigs(r.images || []);
    onChange({
      ...st,
      ran: true,
      ranCode: st.code,
      stdout: r.stdout,
      error: r.error,
      failed: r.failed,
    });
  }
  function key(e) {
    if (e.key === "Tab") {
      e.preventDefault();
      const t = e.target;
      const s = t.selectionStart;
      const code = st.code.slice(0, s) + "    " + st.code.slice(t.selectionEnd);
      onChange({ ...st, code });
      requestAnimationFrame(() => {
        t.selectionStart = t.selectionEnd = s + 4;
      });
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  }
  const files = Object.keys(step.files || {});
  return (
    <div className="sim sim-py">
      <div className="sim-bar">
        <span className="sim-tag">Python</span>
        <span className="sim-dim">
          {files.length
            ? "Files in the working folder: " + files.join(", ")
            : "Ctrl+Enter runs the code"}
        </span>
        <button
          type="button"
          className="sim-btn"
          onClick={() => {
            setFigs([]);
            onChange({ code: step.starter || "", ran: false });
          }}
        >
          Reset code
        </button>
        <button
          type="button"
          className="sim-btn is-pri"
          onClick={run}
          disabled={busy}
        >
          {busy ? "Running..." : "Run code"}
        </button>
        {step.solution && (
          <button
            type="button"
            className="sim-btn"
            onClick={() => {
              if (
                window.confirm("Replace your code with the reference solution?")
              ) {
                setFigs([]);
                onChange({ code: step.solution, ran: false });
              }
            }}
          >
            Show solution
          </button>
        )}
      </div>
      <textarea
        className="py-editor"
        value={st.code}
        spellCheck={false}
        onChange={(e) => onChange({ ...st, code: e.target.value })}
        onKeyDown={key}
        aria-label="Python code"
      />
      <div className="py-out">
        <div className="py-out-h">Output</div>
        {!st.ran && (
          <pre className="py-dim">
            {busy
              ? "Loading Python... the first run takes a few seconds."
              : "Press Run code to see the output."}
          </pre>
        )}
        {st.ran && st.stdout && <pre>{st.stdout}</pre>}
        {st.ran && st.error && <pre className="py-err">{st.error}</pre>}
        {st.ran &&
          figs.map((b, i) => (
            <img
              key={i}
              className="py-fig"
              src={"data:image/png;base64," + b}
              alt={"Figure " + (i + 1)}
            />
          ))}
        {st.ran && !st.stdout && !st.error && !figs.length && (
          <pre className="py-dim">(no output)</pre>
        )}
      </div>
    </div>
  );
}
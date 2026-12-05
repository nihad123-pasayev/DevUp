import "./Sims.css";
import { useEffect, useRef, useState } from "react";
import { initShell, runShell, shellPrompt } from "./shellEngine.js";

export default function Shell({ step, value, onChange }) {
  const st = value || initShell(step);
  const [input, setInput] = useState("");
  const [hi, setHi] = useState(-1);
  const logRef = useRef(null);
  const inRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [st.log.length]);

  function exec() {
    const p = shellPrompt(st, step);
    const r = runShell(st, step, input);
    const log = r.clear ? [] : [...st.log, { p, in: input, out: r.out, err: r.err }].slice(-300);
    onChange({ ...r.state, log });
    setInput("");
    setHi(-1);
  }
  function key(e) {
    const h = st.cmds;
    if (e.key === "Enter") exec();
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!h.length) return;
      const n = hi < 0 ? h.length - 1 : Math.max(0, hi - 1);
      setHi(n);
      setInput(h[n]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hi < 0) return;
      if (hi + 1 >= h.length) {
        setHi(-1);
        setInput("");
      } else {
        setHi(hi + 1);
        setInput(h[hi + 1]);
      }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      onChange({ ...st, log: [] });
    }
  }
  return (
    <div className="sim sim-shell">
      <div className="sim-bar">
        <span className="sim-tag">Terminal · {step.host || "lab"}</span>
        <span className="sim-dim">Type help for the command list</span>
        <button type="button" className="sim-btn" onClick={() => onChange(initShell(step))}>
          Reset machine
        </button>
      </div>
      <div className="sh-log" ref={logRef} role="log" onClick={() => inRef.current?.focus()}>
        {step.motd && <pre className="sh-motd">{step.motd}</pre>}
        {st.log.map((e, i) => (
          <div key={i}>
            <div>
              <span className="sh-p">{e.p}</span> {e.in}
            </div>
            {e.out && <pre className={e.err ? "is-err" : ""}>{e.out}</pre>}
          </div>
        ))}
        <div className="sh-in">
          <span className="sh-p">{shellPrompt(st, step)}</span>
          <input ref={inRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={key} spellCheck="false" autoComplete="off" aria-label="Terminal input" />
        </div>
      </div>
    </div>
  );
}

import "./Sims.css";
import "./SqlLab.css";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";
import { runSql, warmupSql } from "./sqlEngine.js";

const cache = new Map();

async function loadSetup(step) {
  let base = "";
  if (step.dataset && step.dataset !== "blank") {
    if (!cache.has(step.dataset)) {
      const { data, error } = await supabase.from("sql_datasets").select("setup").eq("key", step.dataset).maybeSingle();
      if (error || !data) throw new Error("Could not load the dataset '" + step.dataset + "'.");
      cache.set(step.dataset, data.setup);
    }
    base = cache.get(step.dataset);
  }
  return base + "\n" + (step.setup || "");
}

function Grid({ main }) {
  return (
    <div className="sql-grid">
      <table>
        <thead>
          <tr>
            {main.cols.map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {main.rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={v === null ? "is-null" : typeof v === "number" || /^-?\d+(\.\d+)?$/.test(v) ? "is-num" : ""}>
                  {v === null ? "NULL" : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SqlLab({ step, value, onChange }) {
  const st = value || { code: step.starter || "-- Write your SQL here and press Run\n", ran: false };
  const [busy, setBusy] = useState(false);
  const [tables, setTables] = useState(st.tables || []);
  const [prev, setPrev] = useState(null);
  const [loadErr, setLoadErr] = useState("");
  const setupRef = useRef(null);

  useEffect(() => {
    warmupSql();
    let alive = true;
    (async () => {
      try {
        setupRef.current = await loadSetup(step);
        const r = await runSql({ setup: setupRef.current, code: st.ranCode || "" });
        if (alive) {
          setTables(r.tables || []);
          if (r.error) setLoadErr(r.error);
        }
      } catch (e) {
        if (alive) setLoadErr(String(e.message || e));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run() {
    if (busy) return;
    setBusy(true);
    setPrev(null);
    try {
      if (setupRef.current === null) setupRef.current = await loadSetup(step);
      const r = await runSql({ setup: setupRef.current, code: st.code, checks: step.checks || [] });
      setTables(r.tables || []);
      onChange({ ...st, ran: true, ranCode: st.code, main: r.main, info: r.info, error: r.error, failed: r.failed, tables: r.tables });
    } catch (e) {
      onChange({ ...st, ran: true, ranCode: st.code, main: null, info: [], error: String(e.message || e), failed: [] });
    }
    setBusy(false);
  }
  async function preview(name) {
    if (busy) return;
    setBusy(true);
    try {
      if (setupRef.current === null) setupRef.current = await loadSetup(step);
      const r = await runSql({ setup: setupRef.current, code: st.ranCode || "", preview: name });
      setPrev({ name, main: r.main, error: r.error });
    } catch (e) {
      setPrev({ name, main: null, error: String(e.message || e) });
    }
    setBusy(false);
  }
  function key(e) {
    if (e.key === "Tab") {
      e.preventDefault();
      const t = e.target;
      const s = t.selectionStart;
      onChange({ ...st, code: st.code.slice(0, s) + "  " + st.code.slice(t.selectionEnd) });
      requestAnimationFrame(() => {
        t.selectionStart = t.selectionEnd = s + 2;
      });
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  }

  const shown = prev ? prev.main : st.ran ? st.main : null;
  const err = prev ? prev.error : st.ran ? st.error : null;
  return (
    <div className="sim sim-sql">
      <div className="sim-bar">
        <span className="sim-tag">SQL &middot; PostgreSQL</span>
        <span className="sim-dim">Ctrl+Enter runs the code</span>
        <button type="button" className="sim-btn" onClick={() => onChange({ code: step.starter || "-- Write your SQL here and press Run\n", ran: false })}>
          Reset code
        </button>
        {step.solution && (
          <button
            type="button"
            className="sim-btn"
            onClick={() => {
              if (window.confirm("Replace your code with the reference solution?")) {
                setPrev(null);
                onChange({ code: step.solution, ran: false });
              }
            }}
          >
            Show solution
          </button>
        )}
        <button type="button" className="sim-btn is-pri" onClick={run} disabled={busy}>
          {busy ? "Running..." : "Run"}
        </button>
      </div>
      <details className="sql-tables" open>
        <summary>
          Database tables ({tables.length}) <span className="sim-dim">click a table name to preview its rows</span>
        </summary>
        <div className="sql-tlist">
          {tables.length === 0 && <span className="sim-dim">{loadErr || "Loading the database... the first start takes a few seconds."}</span>}
          {tables.map((t) => (
            <div className="sql-t" key={t.name}>
              <button type="button" className="sql-tn" onClick={() => preview(t.name)}>
                {t.name}
              </button>
              <span className="sim-dim">{t.rows} rows</span>
              {t.cols.map((c) => (
                <div className="sql-c" key={c.name}>
                  <b>{c.name}</b>
                  <i>{c.type}</i>
                  {c.pk && <em>PK</em>}
                  {c.fk && <em title={"references " + c.fk}>FK &rarr; {c.fk}</em>}
                </div>
              ))}
            </div>
          ))}
        </div>
      </details>
      <textarea className="sql-editor" value={st.code} spellCheck={false} onChange={(e) => onChange({ ...st, code: e.target.value })} onKeyDown={key} aria-label="SQL code" />
      <div className="sql-out">
        <div className="sql-out-h">{prev ? "Preview: " + prev.name + " (first 20 rows)" : "Result"}</div>
        {!shown && !err && <pre className="sql-dim">{busy ? "Working..." : st.ran ? (st.info || []).join("\n") || "(no result table)" : "Press Run to see the result."}</pre>}
        {err && <pre className="sql-err">{err}</pre>}
        {shown && (
          <>
            <Grid main={shown} />
            <div className="sql-foot">
              {shown.total} row{shown.total === 1 ? "" : "s"}
              {shown.total > shown.rows.length ? " (showing the first " + shown.rows.length + ")" : ""}
            </div>
          </>
        )}
        {!prev && st.ran && !err && st.info && st.info.length > 0 && shown && <pre className="sql-dim">{st.info.join("\n")}</pre>}
      </div>
    </div>
  );
}
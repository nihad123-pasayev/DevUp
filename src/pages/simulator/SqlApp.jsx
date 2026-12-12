import { useEffect, useRef, useState } from "react";
import { createDb, SCHEMA } from "./sqlWorker";

export default function SqlApp() {
  const db = useRef(null);
  const [sql, setSql] = useState("SELECT * FROM customers LIMIT 10;");
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(
    () => () => {
      db.current?.close();
      db.current = null;
    },
    [],
  );

  const run = async () => {
    if (busy || !sql.trim()) return;
    setBusy(true);
    db.current ||= createDb();
    const r = await db.current.run(sql);
    if (r.dead) db.current = null;
    setOut(r);
    setBusy(false);
  };
  const reset = () => {
    db.current?.close();
    db.current = null;
    setOut(null);
  };

  return (
    <div className="tool">
      <div className="tool-side">
        <div className="ide-label">Tables</div>
        {SCHEMA.map(([name, columns]) => (
          <button type="button" key={name} onClick={() => setSql(`SELECT * FROM ${name} LIMIT 20;`)}>
            <b>{name}</b>
            <small>{columns}</small>
          </button>
        ))}
      </div>
      <div className="tool-main">
        <textarea
          className="tool-sql"
          rows={7}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && run()}
          aria-label="SQL query"
          spellCheck="false"
        />
        <div className="tool-bar">
          <button type="button" onClick={run} disabled={busy}>{busy ? "Running..." : "Run (Ctrl+Enter)"}</button>
          <button type="button" onClick={reset}>Reset database</button>
        </div>
        <div className="tool-result">
          {out?.error && <pre className="is-err">{out.error}</pre>}
          {out && !out.error && !out.sets.length && <p>Done. {out.changed} row(s) changed.</p>}
          {out?.sets?.map((s, i) => (
            <div key={i}>
              <table>
                <thead>
                  <tr>{s.columns.map((c, j) => <th key={j}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {s.rows.map((row, r) => (
                    <tr key={r}>{row.map((v, j) => <td key={j}>{v === null ? "NULL" : String(v)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              <small>{s.total} row(s)</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

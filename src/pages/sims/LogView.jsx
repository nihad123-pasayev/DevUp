import "./Sims.css";
import { useState } from "react";

function matches(row, q, cols) {
  if (!q.trim()) return true;
  return q
    .trim()
    .split(/\s+/)
    .every((term) => {
      const neg = term.startsWith("-");
      const t = neg ? term.slice(1) : term;
      const m = t.match(/^(\w+)[:=](.+)$/);
      let hit;
      if (m && cols.some((c) => c.key === m[1])) hit = String(row[m[1]] ?? "").toLowerCase().includes(m[2].toLowerCase());
      else hit = cols.some((c) => String(row[c.key] ?? "").toLowerCase().includes(t.toLowerCase()));
      return neg ? !hit : hit;
    });
}

export default function LogView({ step, value, onChange }) {
  const st = value || { flags: [], bar: null };
  const [q, setQ] = useState("");
  const cols = step.columns || [
    { key: "time", label: "Time" },
    { key: "host", label: "Host" },
    { key: "msg", label: "Event" },
  ];
  const rows = (step.logs || []).filter((r) => matches(r, q, cols));
  const flags = new Set(st.flags);
  const toggle = (id) => onChange({ ...st, flags: flags.has(id) ? st.flags.filter((x) => x !== id) : [...st.flags, id] });
  const ch = step.chart;
  const max = ch ? Math.max(...ch.values, 1) : 1;

  return (
    <div className="sim sim-logs">
      <div className="sim-bar">
        <span className="sim-tag">{step.tool || "Log viewer"}</span>
        <span className="sim-meter">⚑ {st.flags.length} flagged</span>
      </div>
      {ch && (
        <div className="lv-chart">
          <div className="sim-dim">{ch.title}</div>
          <svg viewBox={`0 0 ${ch.values.length * 30} 120`} preserveAspectRatio="none" className="lv-svg">
            {ch.values.map((v, i) => {
              const h = (v / max) * 100;
              const on = st.bar === i;
              return (
                <g key={i} onClick={() => ch.answer != null && onChange({ ...st, bar: i })} style={{ cursor: ch.answer != null ? "pointer" : "default" }}>
                  <rect x={i * 30 + 3} y={0} width="24" height="120" fill="transparent" />
                  <rect x={i * 30 + 3} y={110 - h} width="24" height={h} rx="2" fill={on ? "var(--sim-accent)" : "#64748b"} />
                </g>
              );
            })}
          </svg>
          <div className="lv-labels" style={{ gridTemplateColumns: `repeat(${ch.values.length}, 1fr)` }}>
            {ch.labels.map((l, i) => (
              <span key={i}>{i % (ch.every || 1) === 0 ? l : ""}</span>
            ))}
          </div>
        </div>
      )}
      <div className="lv-search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={step.searchHint || 'Search... e.g. failed   src:203.0.113.5   -cron'} spellCheck="false" aria-label="Search logs" />
        <span className="sim-dim">
          {rows.length} / {(step.logs || []).length} events
        </span>
      </div>
      <div className="sim-dim lv-tip">Click a line to flag it (⚑). Click again to remove the flag.</div>
      <div className="lv-table" role="table">
        <div className="lv-row lv-head" role="row" style={{ gridTemplateColumns: `34px ${cols.map((c) => c.w || "1fr").join(" ")}` }}>
          <span />
          {cols.map((c) => (
            <span key={c.key}>{c.label}</span>
          ))}
        </div>
        {rows.map((r) => (
          <div
            key={r.id}
            role="row"
            onClick={() => toggle(r.id)}
            className={"lv-row lv-pick" + (flags.has(r.id) ? " is-flag" : "")}
            style={{ gridTemplateColumns: `34px ${cols.map((c) => c.w || "1fr").join(" ")}` }}
          >
            <button type="button" className="lv-flag" aria-label={flags.has(r.id) ? "Unflag event" : "Flag event"}>
              ⚑
            </button>
            {cols.map((c) => (
              <span key={c.key}>{r[c.key]}</span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

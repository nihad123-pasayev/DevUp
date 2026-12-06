import "./Sims.css";
import "./SheetLab.css";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  autoFmt, buildPivot, cfCells, colName, detectTable, findReplace, fmtValue, isErr, makeSheet, parseRange, rangeText,
  refKey, refsIn, removeDuplicates, shiftFormula, sheetState, sortTable, usedExtent, visibleRows,
} from "./sheetEngine.js";

const TOOLS_DEFAULT = ["format", "style", "sort", "fill"];
const FORMATS = [
  ["general", "General"],
  ["0.00", "Number (2 decimals)"],
  ["#,##0", "Number with thousands"],
  ["$#,##0.00", "Currency"],
  ["0%", "Percent"],
  ["0.0%", "Percent (1 decimal)"],
  ["date", "Date"],
];
const FILLS = ["#fde68a", "#bbf7d0", "#bfdbfe", "#fecaca"];
const OPS = [
  ["gt", "Greater than"],
  ["lt", "Less than"],
  ["ge", "Greater or equal"],
  ["le", "Less or equal"],
  ["eq", "Equal to"],
  ["between", "Between"],
  ["contains", "Text contains"],
  ["dup", "Duplicate values"],
  ["top", "Top N values"],
];
const PAL = ["#38bdf8", "#f59e0b", "#34d399", "#f472b6", "#a78bfa", "#fb7185"];

function ChartView({ sh, cfg }) {
  const g = parseRange(cfg.range || "");
  if (!g || g.r2 <= g.r1 || g.c2 <= g.c1) return <div className="sh-note">Pick a data range with a header row and at least two columns, for example A1:B7.</div>;
  const labels = [];
  for (let r = g.r1 + 1; r <= g.r2; r++) labels.push(String(sh.cell(r, g.c1) ?? ""));
  const series = [];
  for (let c = g.c1 + 1; c <= g.c2; c++) {
    const vals = [];
    for (let r = g.r1 + 1; r <= g.r2; r++) {
      const v = sh.cell(r, c);
      vals.push(typeof v === "number" ? v : 0);
    }
    series.push({ name: String(sh.cell(g.r1, c) ?? ""), vals });
  }
  const W = 560;
  const H = 260;
  const L = 48;
  const B = 44;
  const T = 30;
  const max = Math.max(1, ...series.flatMap((s) => s.vals));
  const y = (v) => H - B - (v / max) * (H - B - T);
  const n = labels.length;
  const bw = (W - L - 10) / n;
  let body;
  if (cfg.type === "pie") {
    const s = series[0];
    const tot = s.vals.reduce((a, b) => a + b, 0) || 1;
    let a0 = -Math.PI / 2;
    body = s.vals.map((v, i) => {
      const a1 = a0 + (v / tot) * Math.PI * 2;
      const big = a1 - a0 > Math.PI ? 1 : 0;
      const cx = 170;
      const cy = 140;
      const rr = 100;
      const d = `M${cx},${cy} L${cx + rr * Math.cos(a0)},${cy + rr * Math.sin(a0)} A${rr},${rr} 0 ${big} 1 ${cx + rr * Math.cos(a1)},${cy + rr * Math.sin(a1)} Z`;
      a0 = a1;
      return (
        <g key={i}>
          <path d={d} fill={PAL[i % PAL.length]} stroke="#0f172a" />
          <rect x={330} y={50 + i * 20} width={12} height={12} fill={PAL[i % PAL.length]} />
          <text x={348} y={60 + i * 20} fontSize="12" fill="#e2e8f0">{labels[i]} ({Math.round((v / tot) * 100)}%)</text>
        </g>
      );
    });
  } else if (cfg.type === "bar") {
    const bh = (H - B - T) / n;
    body = labels.map((lb, i) => (
      <g key={i}>
        <text x={L - 4} y={T + i * bh + bh / 2 + 4} fontSize="11" fill="#cbd5e1" textAnchor="end">{lb.slice(0, 8)}</text>
        {series.map((s, k) => (
          <rect key={k} x={L} y={T + i * bh + 3 + (k * (bh - 6)) / series.length} width={(s.vals[i] / max) * (W - L - 20)} height={(bh - 6) / series.length} fill={PAL[k % PAL.length]} />
        ))}
      </g>
    ));
  } else if (cfg.type === "line") {
    body = series.map((s, k) => (
      <g key={k}>
        <polyline fill="none" stroke={PAL[k % PAL.length]} strokeWidth="2.5" points={s.vals.map((v, i) => `${L + bw * i + bw / 2},${y(v)}`).join(" ")} />
        {s.vals.map((v, i) => <circle key={i} cx={L + bw * i + bw / 2} cy={y(v)} r="3.5" fill={PAL[k % PAL.length]} />)}
      </g>
    ));
  } else {
    body = series.map((s, k) => s.vals.map((v, i) => (
      <rect key={k + "-" + i} x={L + bw * i + 4 + (k * (bw - 8)) / series.length} y={y(v)} width={(bw - 8) / series.length} height={H - B - y(v)} fill={PAL[k % PAL.length]} />
    )));
  }
  const axis = cfg.type !== "pie";
  return (
    <svg className="sh-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="chart">
      <text x={W / 2} y={18} textAnchor="middle" fontSize="14" fontWeight="700" fill="#f1f5f9">{cfg.title || "Chart title"}</text>
      {axis && cfg.type !== "bar" && <line x1={L} y1={H - B} x2={W - 6} y2={H - B} stroke="#64748b" />}
      {axis && cfg.type !== "bar" && <line x1={L} y1={T} x2={L} y2={H - B} stroke="#64748b" />}
      {axis && cfg.type !== "bar" && <text x={L - 6} y={y(max) + 4} fontSize="11" fill="#cbd5e1" textAnchor="end">{String(+max.toPrecision(3))}</text>}
      {axis && cfg.type !== "bar" && labels.map((lb, i) => <text key={i} x={L + bw * i + bw / 2} y={H - B + 16} fontSize="11" fill="#cbd5e1" textAnchor="middle">{lb.slice(0, 8)}</text>)}
      {body}
      {axis && series.length > 1 && series.map((s, k) => (
        <g key={k}>
          <rect x={L + k * 110} y={H - 14} width={10} height={10} fill={PAL[k % PAL.length]} />
          <text x={L + k * 110 + 14} y={H - 5} fontSize="11" fill="#e2e8f0">{s.name}</text>
        </g>
      ))}
    </svg>
  );
}

function PivotView({ sh, source, cfg }) {
  const p = buildPivot(sh, source, cfg);
  if (!p) return <div className="sh-note">Choose a row field and a values field.</div>;
  const f = (v) => (v === null || v === undefined ? "" : String(+Number(v).toFixed(2)));
  const hasCols = !!cfg.cols;
  return (
    <div className="sh-piv">
      <table>
        <thead>
          <tr>
            <th>{(cfg.agg || "sum").toUpperCase()} of {cfg.values}</th>
            {hasCols ? <th colSpan={p.colKeys.length}>{cfg.cols}</th> : <th />}
            {hasCols && <th />}
          </tr>
          <tr>
            <th>{cfg.rows}</th>
            {hasCols ? p.colKeys.map((k) => <th key={k}>{k}</th>) : <th>Value</th>}
            {hasCols && <th>Grand Total</th>}
          </tr>
        </thead>
        <tbody>
          {p.rowKeys.map((rk) => (
            <tr key={rk}>
              <th>{rk}</th>
              {(hasCols ? p.colKeys : [""]).map((ck) => <td key={ck}>{f(p.cells[rk + "\u0001" + ck])}</td>)}
              {hasCols && <td className="sh-tot">{f(p.rowTotals[rk])}</td>}
            </tr>
          ))}
          <tr className="sh-tot">
            <th>Grand Total</th>
            {hasCols ? p.colKeys.map((ck) => <td key={ck}>{f(p.colTotals[ck])}</td>) : null}
            <td>{f(p.grand)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function SheetLab({ step, value, onChange }) {
  const st = useMemo(() => sheetState(step, value), [step, value]);
  const sh = useMemo(() => makeSheet(st.raw), [st.raw]);
  const tools = step.tools || TOOLS_DEFAULT;
  const has = (t) => tools.includes(t);
  const hist = useRef([]);
  const wrap = useRef(null);
  const [sel, setSel] = useState({ r: 0, c: 0, r2: 0, c2: 0 });
  const [edit, setEdit] = useState(null);
  const [drag, setDrag] = useState(false);
  const [panel, setPanel] = useState(null);
  const [msg, setMsg] = useState("");
  const [cfForm, setCfForm] = useState({ range: "", op: "gt", val: "", val2: "", color: FILLS[0] });
  const [fr, setFr] = useState({ find: "", rep: "" });
  const [ins, setIns] = useState(null);

  const ext = usedExtent(st.raw);
  const nRows = (step.sheet && step.sheet.nrows) || Math.max(20, ext.r2 + 6);
  const nCols = (step.sheet && step.sheet.ncols) || Math.max(8, ext.c2 + 3);
  const widths = (step.sheet && step.sheet.widths) || [];
  const rect = { r1: Math.min(sel.r, sel.r2), r2: Math.max(sel.r, sel.r2), c1: Math.min(sel.c, sel.c2), c2: Math.max(sel.c, sel.c2) };
  const single = rect.r1 === rect.r2 && rect.c1 === rect.c2;
  const activeKey = refKey(sel.r, sel.c);

  const tableAll = () => (step.table ? parseRange(step.table) : detectTable(st.raw, 0, 0));
  const tableSel = () => (step.table ? parseRange(step.table) : detectTable(st.raw, sel.r, sel.c));
  const hidden = useMemo(() => {
    const h = new Set();
    if (Object.values(st.filter || {}).some((x) => String(x).trim() !== "")) {
      const tb = step.table ? parseRange(step.table) : detectTable(st.raw, 0, 0);
      const vis = new Set(visibleRows(sh, tb, st.filter));
      for (let r = tb.r1 + 1; r <= tb.r2; r++) if (!vis.has(r + 1)) h.add(r);
    }
    return h;
  }, [st, sh, step.table]);
  const cfMap = useMemo(() => cfCells(sh, st.cf), [sh, st.cf]);

  function push(next) {
    hist.current.push(st);
    if (hist.current.length > 40) hist.current.shift();
    setMsg("");
    onChange(next);
  }
  function undo() {
    const p = hist.current.pop();
    if (p) onChange(p);
  }
  useEffect(() => {
    const up = () => setDrag(false);
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);

  function commit(text, move) {
    if (!edit) return;
    const k = refKey(edit.r, edit.c);
    const old = st.raw[k] === undefined ? "" : String(st.raw[k]);
    if (text !== old) {
      const raw = { ...st.raw };
      if (text === "") delete raw[k];
      else raw[k] = text;
      push({ ...st, raw });
    }
    setEdit(null);
    setIns(null);
    const r = Math.max(0, Math.min(nRows - 1, edit.r + (move ? move[0] : 0)));
    const c = Math.max(0, Math.min(nCols - 1, edit.c + (move ? move[1] : 0)));
    setSel({ r, c, r2: r, c2: c });
    if (wrap.current) wrap.current.focus();
  }
  function startEdit(r, c, text) {
    const k = refKey(r, c);
    setEdit({ r, c, text: text !== undefined ? text : st.raw[k] === undefined ? "" : String(st.raw[k]) });
  }
  const opEnd = (t) => t[0] === "=" && /[(+\-*/,&=<>:^;]$/.test(t);
  function cellDown(e, r, c) {
    if (edit && opEnd(edit.text) && !(edit.r === r && edit.c === c)) {
      e.preventDefault();
      const t = refKey(r, c);
      setEdit({ ...edit, text: edit.text + t });
      setIns({ at: edit.text.length, len: t.length, r, c });
      setDrag(true);
      return;
    }
    if (edit) commit(edit.text);
    if (e.shiftKey) setSel({ ...sel, r2: r, c2: c });
    else setSel({ r, c, r2: r, c2: c });
    setDrag(true);
  }
  function cellEnter(r, c) {
    if (!drag) return;
    if (ins && edit) {
      const a = refKey(ins.r, ins.c);
      const b = refKey(r, c);
      const t = a === b ? a : a + ":" + b;
      setEdit({ ...edit, text: edit.text.slice(0, ins.at) + t });
      setIns({ ...ins, len: t.length });
      return;
    }
    if (!edit) setSel((s) => ({ ...s, r2: r, c2: c }));
  }
  function move(dr, dc, extend) {
    const r = Math.max(0, Math.min(nRows - 1, (extend ? sel.r2 : sel.r) + dr));
    const c = Math.max(0, Math.min(nCols - 1, (extend ? sel.c2 : sel.c) + dc));
    setSel(extend ? { ...sel, r2: r, c2: c } : { r, c, r2: r, c2: c });
  }
  function clearSel() {
    const raw = { ...st.raw };
    refsIn(rect).forEach((k) => delete raw[k]);
    push({ ...st, raw });
  }
  function fillDown() {
    let { r1, r2 } = rect;
    if (single) {
      const lc = rect.c1 > 0 ? rect.c1 - 1 : rect.c1 + 1;
      let end = r1;
      while (st.raw[refKey(end + 1, lc)] !== undefined && st.raw[refKey(end + 1, lc)] !== "") end++;
      r2 = end;
    }
    if (r2 <= r1) {
      setMsg("Select the formula cell and the cells below it (or a single cell next to a filled column), then press Fill down.");
      return;
    }
    const raw = { ...st.raw };
    for (let c = rect.c1; c <= rect.c2; c++) {
      const src = st.raw[refKey(r1, c)];
      for (let r = r1 + 1; r <= r2; r++) {
        if (src === undefined || src === "") delete raw[refKey(r, c)];
        else raw[refKey(r, c)] = shiftFormula(src, r - r1, 0);
      }
    }
    push({ ...st, raw });
    setSel({ r: r1, c: rect.c1, r2, c2: rect.c2 });
  }
  function setFmt(f) {
    const fmt = { ...(st.fmt || {}) };
    refsIn(rect).forEach((k) => (f === "general" ? delete fmt[k] : (fmt[k] = f)));
    push({ ...st, fmt });
  }
  function setStyle(patch) {
    const style = { ...(st.style || {}) };
    refsIn(rect).forEach((k) => {
      const s = { ...(style[k] || {}), ...patch };
      if (!s.b) delete s.b;
      if (!s.bg) delete s.bg;
      if (Object.keys(s).length) style[k] = s;
      else delete style[k];
    });
    push({ ...st, style });
  }
  const boldNow = !!((st.style || {})[activeKey] || {}).b;
  function doSort(dir) {
    const tb = tableSel();
    if (tb.r2 - tb.r1 < 2) {
      setMsg("Click a cell inside the table you want to sort first.");
      return;
    }
    push(sortTable(st, tb, sel.c, dir));
  }
  function onKey(e) {
    if (edit) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") return e.preventDefault(), undo();
    if (mod && e.key.toLowerCase() === "d") return e.preventDefault(), fillDown();
    if (mod && e.key.toLowerCase() === "b" && has("style")) return e.preventDefault(), setStyle({ b: !boldNow });
    if (e.key === "ArrowDown") return e.preventDefault(), move(1, 0, e.shiftKey);
    if (e.key === "ArrowUp") return e.preventDefault(), move(-1, 0, e.shiftKey);
    if (e.key === "ArrowLeft") return e.preventDefault(), move(0, -1, e.shiftKey);
    if (e.key === "ArrowRight") return e.preventDefault(), move(0, 1, e.shiftKey);
    if (e.key === "Tab") return e.preventDefault(), move(0, e.shiftKey ? -1 : 1, false);
    if (e.key === "Enter" || e.key === "F2") return e.preventDefault(), startEdit(sel.r, sel.c);
    if (e.key === "Delete" || e.key === "Backspace") return e.preventDefault(), clearSel();
    if (e.key.length === 1 && !mod && !e.altKey) {
      e.preventDefault();
      startEdit(sel.r, sel.c, e.key);
    }
  }
  function editKey(e) {
    e.stopPropagation();
    if (e.key === "Enter") return e.preventDefault(), commit(edit.text, [1, 0]);
    if (e.key === "Tab") return e.preventDefault(), commit(edit.text, [0, e.shiftKey ? -1 : 1]);
    if (e.key === "Escape") {
      setEdit(null);
      setIns(null);
      if (wrap.current) wrap.current.focus();
    }
  }

  // panels
  const heads = (src) => {
    const g = parseRange(src);
    if (!g) return [];
    const o = [];
    for (let c = g.c1; c <= g.c2; c++) o.push({ c, name: String(sh.cell(g.r1, c) ?? "") });
    return o;
  };
  const pvSource = (step.pivot && step.pivot.source) || step.table || "";
  const pv = st.pivot || { rows: "", cols: "", values: "", agg: "sum" };
  const ch = st.chart || { type: "column", range: "", title: "" };
  const fHeads = (() => {
    const tb = tableAll();
    return tb ? heads(rangeText(tb)) : [];
  })();

  const cols = Array.from({ length: nCols }, (_, i) => i);
  const rows = Array.from({ length: nRows }, (_, i) => i);
  const bar = edit ? edit.text : st.raw[activeKey] === undefined ? "" : String(st.raw[activeKey]);
  const nameBox = single ? activeKey : rangeText(rect);

  return (
    <div className="sim sim-sheet">
      <div className="sim-bar sh-bar">
        <span className="sim-tag">Spreadsheet</span>
        {has("format") && (
          <select className="sh-sel" aria-label="Number format" value="" onChange={(e) => e.target.value && setFmt(e.target.value)}>
            <option value="">Format...</option>
            {FORMATS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        )}
        {has("style") && (
          <>
            <button type="button" className={"sim-btn sh-b" + (boldNow ? " is-on" : "")} title="Bold (Ctrl+B)" onClick={() => setStyle({ b: !boldNow })}>B</button>
            {FILLS.map((f) => <button key={f} type="button" className="sh-sw" style={{ background: f }} title="Fill color" onClick={() => setStyle({ bg: f })} />)}
            <button type="button" className="sim-btn" title="Clear fill" onClick={() => setStyle({ bg: "" })}>No fill</button>
          </>
        )}
        {has("sort") && (
          <>
            <button type="button" className="sim-btn" onClick={() => doSort("asc")} title="Sort the table by the selected column">Sort A&rarr;Z</button>
            <button type="button" className="sim-btn" onClick={() => doSort("desc")} title="Sort the table by the selected column">Sort Z&rarr;A</button>
          </>
        )}
        {has("fill") && <button type="button" className="sim-btn" onClick={fillDown} title="Copy the top cell down (Ctrl+D)">Fill down</button>}
        {has("filter") && <button type="button" className={"sim-btn" + (panel === "filter" ? " is-on" : "")} onClick={() => setPanel(panel === "filter" ? null : "filter")}>Filter</button>}
        {has("cf") && <button type="button" className={"sim-btn" + (panel === "cf" ? " is-on" : "")} onClick={() => setPanel(panel === "cf" ? null : "cf")}>Conditional format</button>}
        {has("dedupe") && (
          <button
            type="button"
            className="sim-btn"
            onClick={() => {
              const r = removeDuplicates(st, tableSel());
              push(r.state);
              setMsg(r.removed + " duplicate row" + (r.removed === 1 ? "" : "s") + " removed.");
            }}
          >
            Remove duplicates
          </button>
        )}
        {has("replace") && <button type="button" className={"sim-btn" + (panel === "replace" ? " is-on" : "")} onClick={() => setPanel(panel === "replace" ? null : "replace")}>Find &amp; replace</button>}
        {has("pivot") && <button type="button" className={"sim-btn" + (panel === "pivot" ? " is-on" : "")} onClick={() => setPanel(panel === "pivot" ? null : "pivot")}>Pivot table</button>}
        {has("chart") && <button type="button" className={"sim-btn" + (panel === "chart" ? " is-on" : "")} onClick={() => setPanel(panel === "chart" ? null : "chart")}>Chart</button>}
        <button type="button" className="sim-btn" onClick={undo}>Undo</button>
        <button
          type="button"
          className="sim-btn"
          onClick={() => {
            hist.current = [];
            setEdit(null);
            onChange(sheetState({ ...step }, null));
          }}
        >
          Reset sheet
        </button>
      </div>

      {panel === "filter" && (
        <div className="sh-panel">
          <b>Filter rows</b>
          <span className="sim-dim">Type a condition for a column: a value (Baku), a comparison (&gt;500, &lt;=20, &lt;&gt;Baku) or a pattern (*book*). Rows that do not match are hidden.</span>
          <div className="sh-fgrid">
            {fHeads.map((h) => (
              <label key={h.c}>
                {h.name || colName(h.c)}
                <input value={(st.filter || {})[colName(h.c)] || ""} placeholder="no filter" onChange={(e) => push({ ...st, filter: { ...(st.filter || {}), [colName(h.c)]: e.target.value } })} />
              </label>
            ))}
          </div>
          <button type="button" className="sim-btn" onClick={() => push({ ...st, filter: {} })}>Clear all filters</button>
        </div>
      )}
      {panel === "cf" && (
        <div className="sh-panel">
          <b>Conditional formatting</b>
          <span className="sim-dim">Choose a range, a rule and a color. Matching cells are highlighted automatically.</span>
          <div className="sh-row">
            <input value={cfForm.range} placeholder={"Range, e.g. " + (single ? activeKey : rangeText(rect))} onChange={(e) => setCfForm({ ...cfForm, range: e.target.value.toUpperCase() })} />
            <button type="button" className="sim-btn" onClick={() => setCfForm({ ...cfForm, range: rangeText(rect) })}>Use selection</button>
            <select value={cfForm.op} onChange={(e) => setCfForm({ ...cfForm, op: e.target.value })}>
              {OPS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
            {!["dup"].includes(cfForm.op) && <input className="sh-s" value={cfForm.val} placeholder="value" onChange={(e) => setCfForm({ ...cfForm, val: e.target.value })} />}
            {cfForm.op === "between" && <input className="sh-s" value={cfForm.val2} placeholder="and" onChange={(e) => setCfForm({ ...cfForm, val2: e.target.value })} />}
            {FILLS.map((f) => <button key={f} type="button" className={"sh-sw" + (cfForm.color === f ? " is-on" : "")} style={{ background: f }} onClick={() => setCfForm({ ...cfForm, color: f })} />)}
            <button
              type="button"
              className="sim-btn is-pri"
              onClick={() => {
                if (!parseRange(cfForm.range)) return setMsg("Enter a valid range such as C2:C21.");
                push({ ...st, cf: [...(st.cf || []), { ...cfForm }] });
              }}
            >
              Add rule
            </button>
          </div>
          {(st.cf || []).map((r, i) => (
            <div key={i} className="sh-rule">
              <span className="sh-sw" style={{ background: r.color }} /> {r.range}: {(OPS.find((o) => o[0] === r.op) || [])[1]} {r.val} {r.op === "between" ? "and " + r.val2 : ""}
              <button type="button" className="sim-btn" onClick={() => push({ ...st, cf: st.cf.filter((_, j) => j !== i) })}>Delete</button>
            </div>
          ))}
        </div>
      )}
      {panel === "replace" && (
        <div className="sh-panel">
          <b>Find &amp; replace</b>
          <div className="sh-row">
            <input value={fr.find} placeholder="Find" onChange={(e) => setFr({ ...fr, find: e.target.value })} />
            <input value={fr.rep} placeholder="Replace with" onChange={(e) => setFr({ ...fr, rep: e.target.value })} />
            <button
              type="button"
              className="sim-btn is-pri"
              onClick={() => {
                const r = findReplace(st, fr.find, fr.rep);
                push(r.state);
                setMsg(r.n + " replacement" + (r.n === 1 ? "" : "s") + " made.");
              }}
            >
              Replace all
            </button>
          </div>
        </div>
      )}
      {panel === "pivot" && (
        <div className="sh-panel">
          <b>Pivot table</b>
          <span className="sim-dim">Source data: {pvSource}. Choose the fields, the table is built for you.</span>
          <div className="sh-row">
            {[["rows", "Rows"], ["cols", "Columns (optional)"], ["values", "Values"]].map(([k, n]) => (
              <label key={k}>
                {n}
                <select value={pv[k] || ""} onChange={(e) => push({ ...st, pivot: { ...pv, [k]: e.target.value } })}>
                  <option value="">-</option>
                  {heads(pvSource).map((h) => <option key={h.c} value={h.name}>{h.name}</option>)}
                </select>
              </label>
            ))}
            <label>
              Summarize by
              <select value={pv.agg || "sum"} onChange={(e) => push({ ...st, pivot: { ...pv, agg: e.target.value } })}>
                {["sum", "count", "average", "min", "max"].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
          </div>
        </div>
      )}
      {panel === "chart" && (
        <div className="sh-panel">
          <b>Chart</b>
          <span className="sim-dim">Select the data range including the header row. The first column gives the labels, the other columns are the series.</span>
          <div className="sh-row">
            <select value={ch.type} onChange={(e) => push({ ...st, chart: { ...ch, type: e.target.value } })}>
              {[["column", "Column"], ["bar", "Bar"], ["line", "Line"], ["pie", "Pie"]].map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
            <input value={ch.range} placeholder="Range, e.g. A1:B7" onChange={(e) => push({ ...st, chart: { ...ch, range: e.target.value.toUpperCase() } })} />
            <button type="button" className="sim-btn" onClick={() => push({ ...st, chart: { ...ch, range: rangeText(rect) } })}>Use selection</button>
            <input value={ch.title} placeholder="Chart title" onChange={(e) => push({ ...st, chart: { ...ch, title: e.target.value } })} />
          </div>
        </div>
      )}

      <div className="sh-fbar">
        <span className="sh-name">{nameBox}</span>
        <span className="sh-fx">fx</span>
        <input
          className="sh-input"
          value={bar}
          spellCheck={false}
          aria-label="Formula bar"
          onFocus={() => !edit && startEdit(sel.r, sel.c)}
          onChange={(e) => setEdit({ r: sel.r, c: sel.c, text: e.target.value })}
          onKeyDown={editKey}
        />
      </div>

      <div className="sh-wrap" ref={wrap} tabIndex={0} onKeyDown={onKey}>
        <table className="sh-t">
          <thead>
            <tr>
              <th className="sh-corner" />
              {cols.map((c) => (
                <th key={c} style={{ minWidth: widths[c] || 92 }} className={c >= rect.c1 && c <= rect.c2 ? "is-sel" : ""}>{colName(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              if (hidden.has(r)) return null;
              return (
                <tr key={r}>
                  <th className={r >= rect.r1 && r <= rect.r2 ? "is-sel" : ""}>{r + 1}</th>
                  {cols.map((c) => {
                    const k = refKey(r, c);
                    const v = sh.cell(r, c);
                    const f = (st.fmt || {})[k] || autoFmt(st.raw[k]);
                    const sty = (st.style || {})[k] || {};
                    const inSel = r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;
                    const active = r === sel.r && c === sel.c;
                    const editing = edit && edit.r === r && edit.c === c;
                    const bg = sty.bg || cfMap[k];
                    const cls = ["sh-c", inSel ? "in-sel" : "", active ? "is-active" : "", isErr(v) ? "is-err" : typeof v === "number" ? "is-num" : typeof v === "boolean" ? "is-bool" : ""].join(" ");
                    return (
                      <td key={c} className={cls} style={{ background: bg || undefined, fontWeight: sty.b ? 800 : undefined }} onMouseDown={(e) => cellDown(e, r, c)} onMouseEnter={() => cellEnter(r, c)} onDoubleClick={() => startEdit(r, c)}>
                        {editing ? (
                          <input className="sh-cell-in" autoFocus value={edit.text} spellCheck={false} onChange={(e) => setEdit({ ...edit, text: e.target.value })} onKeyDown={editKey} onBlur={() => edit && !ins && commit(edit.text)} />
                        ) : (
                          fmtValue(v, f)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="sh-hint sim-dim">
        Click a cell and type. Formulas start with =. Enter confirms, Esc cancels, arrows move, drag selects a range. While typing a formula, click a cell to insert its address.
        {msg && <b className="sh-msg"> {msg}</b>}
      </div>
      {st.pivot && st.pivot.rows && st.pivot.values && has("pivot") && <PivotView sh={sh} source={pvSource} cfg={st.pivot} />}
      {st.chart && st.chart.range && has("chart") && <ChartView sh={sh} cfg={st.chart} />}
    </div>
  );
}

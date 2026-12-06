import "./Sims.css";
import { useEffect, useRef, useState } from "react";
import { initNet, linkUp, prompt, runIOS, runPC } from "./netEngine.js";

const CABLES = [
  ["straight", "Straight-through"],
  ["crossover", "Crossover"],
];

const W = 640;
const H = 300;
const HIT = 32;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function Icon({ type, on }) {
  const stroke = on ? "var(--sim-accent)" : "var(--sim-line)";
  if (type === "router")
    return (
      <g>
        <circle r="20" fill="var(--sim-dev)" stroke={stroke} strokeWidth="2.5" />
        <path d="M-9 -4 L9 -4 M5 -8 L9 -4 L5 0 M9 4 L-9 4 M-5 0 L-9 4 L-5 8" stroke="var(--sim-ink)" strokeWidth="2" fill="none" />
      </g>
    );
  if (type === "switch")
    return (
      <g>
        <rect x="-24" y="-14" width="48" height="28" rx="5" fill="var(--sim-dev)" stroke={stroke} strokeWidth="2.5" />
        <path d="M-12 -4 L12 -4 M8 -8 L12 -4 L8 0 M12 5 L-12 5 M-8 1 L-12 5 L-8 9" stroke="var(--sim-ink)" strokeWidth="2" fill="none" />
      </g>
    );
  return (
    <g>
      <rect x="-18" y="-16" width="36" height="24" rx="3" fill="var(--sim-dev)" stroke={stroke} strokeWidth="2.5" />
      <rect x="-6" y="9" width="12" height="4" fill="var(--sim-line)" />
      <rect x="-12" y="13" width="24" height="3" rx="1" fill="var(--sim-line)" />
    </g>
  );
}

export default function NetLab({ step, value, onChange }) {
  const state = value || initNet(step);
  const wiringMode = !!step.wiring;
  const links = wiringMode ? state.links || [] : step.links || [];
  const devices = step.devices || [];
  const presetNames = new Set((step.links || []).flat().map((k) => k.split(":")[0]));
  const placed = state.placed || {};
  const pos = {};
  devices.forEach((dv) => {
    if (!wiringMode) pos[dv.name] = { x: (dv.x / 100) * W, y: (dv.y / 100) * H };
    else if (placed[dv.name]) pos[dv.name] = placed[dv.name];
    else if (placed[dv.name] !== false && presetNames.has(dv.name)) pos[dv.name] = { x: (dv.x / 100) * W, y: (dv.y / 100) * H };
  });
  const trayDevs = wiringMode ? devices.filter((dv) => !pos[dv.name]) : [];
  const [input, setInput] = useState("");
  const [hist, setHist] = useState([]);
  const [hi, setHi] = useState(-1);
  const logRef = useRef(null);
  const svgRef = useRef(null);
  const trayRef = useRef(null);
  const cur = state.cur;
  const d = state.devs[cur];
  const locked = (step.locked || []).includes(cur);
  const [cable, setCable] = useState(null); // selected cable tool
  const [drag, setDrag] = useState(null); // {name,x,y,sx,sy,moved,fromTray}
  const [wire, setWire] = useState(null); // {from,x,y}
  const [pending, setPending] = useState(null); // {a,b,pa,pb}
  const usedPorts = new Set(links.flatMap((l) => [l[0], l[1]]));

  const live = useRef({});
  useEffect(() => {
    live.current = { state, links, pos, drag, wire, cable, onChange };
  });

  function freePorts(name) {
    const dv = state.devs[name];
    if (!dv) return [];
    const all = dv.type === "router" ? dv.ports : dv.type === "switch" ? dv.portList : dv.ports || [];
    return (all || []).filter((p) => !usedPorts.has(name + ":" + p));
  }

  function svgPoint(e) {
    const r = svgRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * W) / r.width,
      y: ((e.clientY - r.top) * H) / r.height,
      inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom,
    };
  }

  function clickDev(name) {
    onChange({ ...state, cur: name });
  }

  function downDev(e, name) {
    if (!wiringMode) return;
    e.preventDefault();
    const p = svgPoint(e);
    if (cable) setWire({ from: name, x: p.x, y: p.y });
    else setDrag({ name, x: pos[name].x, y: pos[name].y, sx: e.clientX, sy: e.clientY, moved: false, fromTray: false });
  }

  function downTray(e, name) {
    e.preventDefault();
    const p = svgPoint(e);
    setDrag({ name, x: p.x, y: p.y, sx: e.clientX, sy: e.clientY, moved: true, fromTray: true });
  }

  const active = !!drag || !!wire;
  useEffect(() => {
    if (!active) return undefined;
    function move(e) {
      const p = svgPoint(e);
      const L = live.current;
      if (L.drag) {
        const moved = L.drag.moved || Math.hypot(e.clientX - L.drag.sx, e.clientY - L.drag.sy) > 4;
        setDrag((x) => (x ? { ...x, x: p.x, y: p.y, moved } : x));
      }
      if (L.wire) setWire((x) => (x ? { ...x, x: p.x, y: p.y } : x));
    }
    function up(e) {
      const L = live.current;
      const p = svgPoint(e);
      if (L.drag) {
        const dr = L.drag;
        const tr = trayRef.current?.getBoundingClientRect();
        const overTray = tr && e.clientX >= tr.left && e.clientX <= tr.right && e.clientY >= tr.top && e.clientY <= tr.bottom;
        if (p.inside) {
          if (dr.moved) {
            L.onChange({ ...L.state, cur: dr.name, placed: { ...(L.state.placed || {}), [dr.name]: { x: clamp(p.x, 30, W - 30), y: clamp(p.y, 30, H - 40) } } });
          } else {
            L.onChange({ ...L.state, cur: dr.name });
          }
        } else if (overTray && !dr.fromTray) {
          const key = (k) => k.split(":")[0] !== dr.name;
          L.onChange({ ...L.state, placed: { ...(L.state.placed || {}), [dr.name]: false }, links: L.links.filter((l) => key(l[0]) && key(l[1])), path: null });
        }
        setDrag(null);
      }
      if (L.wire) {
        const from = L.wire.from;
        const hit = Object.keys(L.pos).find((n) => n !== from && Math.hypot(L.pos[n].x - p.x, L.pos[n].y - p.y) < HIT);
        if (hit) {
          const fp = (n) => {
            const dv = L.state.devs[n];
            const all = dv.type === "router" ? dv.ports : dv.type === "switch" ? dv.portList : dv.ports || [];
            const used = new Set(L.links.flatMap((l) => [l[0], l[1]]));
            return (all || []).filter((q) => !used.has(n + ":" + q));
          };
          setPending({ a: from, b: hit, pa: fp(from)[0] || "", pb: fp(hit)[0] || "" });
        }
        setWire(null);
      }
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [active]);

  function connect() {
    if (!pending || !pending.pa || !pending.pb) return;
    onChange({ ...state, cur: pending.a, links: [...links, [pending.a + ":" + pending.pa, pending.b + ":" + pending.pb, cable]], path: null });
    setPending(null);
  }
  function removeLink(i) {
    onChange({ ...state, links: links.filter((_, j) => j !== i), path: null });
  }

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [state, cur]);

  function save(next) {
    onChange(next);
  }

  function exec(line) {
    if (!d) return;
    if (line.trim().toLowerCase() === "cls" || line.trim().toLowerCase() === "clear") {
      save({ ...state, logs: { ...state.logs, [cur]: [] } });
      return;
    }
    const p = prompt(d);
    const r = d.type === "pc" || d.type === "server" ? runPC(state, links, cur, line) : runIOS(state, links, cur, line);
    const entry = { p, in: line, out: r.out };
    save({
      ...state,
      devs: r.devs,
      logs: { ...state.logs, [cur]: [...(state.logs[cur] || []), entry].slice(-200) },
      cmds: { ...state.cmds, [cur]: [...(state.cmds?.[cur] || []), line.trim()] },
      path: r.path && r.path.length > 1 ? r.path : state.path,
    });
    if (line.trim()) setHist((h) => [...h, line]);
    setHi(-1);
  }

  function key(e) {
    if (e.key === "Enter") {
      exec(input);
      setInput("");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!hist.length) return;
      const n = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1);
      setHi(n);
      setInput(hist[n]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hi < 0) return;
      const n = hi + 1;
      if (n >= hist.length) {
        setHi(-1);
        setInput("");
      } else {
        setHi(n);
        setInput(hist[n]);
      }
    }
  }

  function setPc(field, v) {
    const devs = structuredClone(state.devs);
    devs[cur][field] = v.trim();
    save({ ...state, devs });
  }

  const pathEdges = new Set();
  if (state.path) for (let i = 0; i < state.path.length - 1; i++) pathEdges.add(state.path[i] + ">" + state.path[i + 1]);
  const onPath = (a, b) => pathEdges.has(a + ">" + b) || pathEdges.has(b + ">" + a);

  return (
    <div className="sim sim-net">
      <div className="sim-bar">
        <span className="sim-tag">NetLab</span>
        <span className="sim-dim">Click a device to open its console</span>
        <button
          type="button"
          className="sim-btn"
          onClick={() => {
            if (!window.confirm("Reset this lab? Everything you did in this step since your last save will be lost.")) return;
            onChange(initNet(step));
            setHist([]);
          }}
        >
          Reset lab
        </button>
      </div>

      {wiringMode && (
        <>
          <div className="net-tools">
            <span className="sim-dim">Cable:</span>
            {CABLES.map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={"sim-btn" + (cable === k ? " is-on" : "")}
                onClick={() => {
                  setCable(cable === k ? null : k);
                  setPending(null);
                }}
              >
                {label}
              </button>
            ))}
            <span className="sim-dim">{cable ? "Drag from one device to another, then choose the ports." : "Select a cable, then drag between two devices. Without a cable, drag devices to move them."}</span>
          </div>
          {pending && (
            <div className="net-ports">
              <span className="sim-dim">{pending.a}</span>
              <select value={pending.pa} onChange={(e) => setPending({ ...pending, pa: e.target.value })} aria-label={"Port on " + pending.a}>
                {freePorts(pending.a).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <span className="sim-dim">↔ {pending.b}</span>
              <select value={pending.pb} onChange={(e) => setPending({ ...pending, pb: e.target.value })} aria-label={"Port on " + pending.b}>
                {freePorts(pending.b).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <button type="button" className="sim-btn is-on" disabled={!pending.pa || !pending.pb} onClick={connect}>Connect</button>
              <button type="button" className="sim-btn" onClick={() => setPending(null)}>Cancel</button>
            </div>
          )}
          {links.length > 0 && (
            <div className="net-cablelist">
              {links.map((l, i) => (
                <span key={i} className="net-chip">
                  {l[0]} ↔ {l[1]} {l[2] ? `(${l[2] === "straight" ? "straight" : "cross"})` : ""}
                  <button type="button" aria-label="Remove cable" onClick={() => removeLink(i)}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </>
      )}

      <svg ref={svgRef} className="net-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Network topology">
        {links.map((l, i) => {
          const a = l[0].split(":");
          const b = l[1].split(":");
          const pa = pos[a[0]];
          const pb = pos[b[0]];
          if (!pa || !pb) return null;
          const up = linkUp(state.devs, l);
          const hot = onPath(a[0], b[0]);
          const t = (k) => ({ x: pa.x + (pb.x - pa.x) * k, y: pa.y + (pb.y - pa.y) * k });
          const la = t(0.22);
          const lb = t(0.78);
          return (
            <g key={i}>
              <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={hot ? "var(--sim-accent)" : "var(--sim-line)"} strokeWidth={hot ? 4 : 2} strokeDasharray={l[2] === "crossover" ? "7 5" : undefined} />
              <circle cx={la.x} cy={la.y} r="5" fill={up ? "var(--sim-ok)" : "var(--sim-bad)"} />
              <circle cx={lb.x} cy={lb.y} r="5" fill={up ? "var(--sim-ok)" : "var(--sim-bad)"} />
              <text x={la.x} y={la.y - 9} className="net-port">{a[1]}</text>
              <text x={lb.x} y={lb.y - 9} className="net-port">{b[1]}</text>
            </g>
          );
        })}
        {wiringMode && Object.keys(pos).length === 0 && !drag && (
          <text x={W / 2} y={H / 2} className="net-empty">Drag the devices from the tray below onto the map</text>
        )}
        {wire && pos[wire.from] && <line x1={pos[wire.from].x} y1={pos[wire.from].y} x2={wire.x} y2={wire.y} stroke="var(--sim-accent)" strokeWidth="3" strokeDasharray={cable === "crossover" ? "7 5" : undefined} />}
        {devices.map((dv) => {
          let p = pos[dv.name];
          if (drag && drag.name === dv.name && drag.moved) p = drag.fromTray && !p ? { x: drag.x, y: drag.y } : { x: drag.x, y: drag.y };
          if (!p) return null;
          const ds = state.devs[dv.name];
          const sub = ds && (ds.type === "pc" || ds.type === "server") ? ds.ip || "no IP" : ds?.hostname !== dv.name ? ds?.hostname : "";
          return (
            <g
              key={dv.name}
              transform={`translate(${p.x},${p.y})`}
              className={"net-dev" + (wiringMode ? " is-wiring" : "")}
              onClick={wiringMode ? undefined : () => clickDev(dv.name)}
              onPointerDown={(e) => downDev(e, dv.name)}
              tabIndex={0}
              role="button"
              aria-label={"Open " + dv.name}
              onKeyDown={(e) => e.key === "Enter" && clickDev(dv.name)}
            >
              <Icon type={dv.type} on={cur === dv.name} />
              <text y="36" className="net-name">{dv.name}</text>
              {sub && <text y="50" className="net-sub">{sub}</text>}
            </g>
          );
        })}
      </svg>

      {wiringMode && (
        <div className="net-tray" ref={trayRef}>
          <span className="sim-dim">Devices</span>
          {trayDevs.length === 0 && <span className="sim-dim">All devices are on the map. Drag one back here to remove it.</span>}
          {trayDevs.map((dv) => (
            <div key={dv.name} className="net-tray-item" onPointerDown={(e) => downTray(e, dv.name)} role="button" tabIndex={0} aria-label={"Drag " + dv.name}>
              <svg viewBox="-30 -24 60 48" width="46" height="38"><Icon type={dv.type} on={false} /></svg>
              <span>{dv.name}</span>
            </div>
          ))}
        </div>
      )}

      {d && (
        <div className="net-console">
          <div className="net-con-head">
            <strong>{cur}</strong>
            <span className="sim-dim">{d.type === "pc" || d.type === "server" ? "Command Prompt" : "Console (Cisco IOS)"}</span>
          </div>
          {(d.type === "pc" || d.type === "server") && (
            <div className="net-pcform">
              <label>
                IPv4 address
                <input key={cur + "ip"} defaultValue={d.ip} disabled={locked} onBlur={(e) => setPc("ip", e.target.value)} placeholder="e.g. 192.168.1.10" />
              </label>
              <label>
                Subnet mask
                <input key={cur + "mask"} defaultValue={d.mask} disabled={locked} onBlur={(e) => setPc("mask", e.target.value)} placeholder="255.255.255.0" />
              </label>
              <label>
                Default gateway
                <input key={cur + "gw"} defaultValue={d.gw} disabled={locked} onBlur={(e) => setPc("gw", e.target.value)} />
              </label>
            </div>
          )}
          <div className="net-log" ref={logRef} role="log">
            {(state.logs[cur] || []).map((e, i) => (
              <div key={i}>
                <div>
                  <span className="net-p">{e.p}</span>
                  {e.in}
                </div>
                {e.out && <pre>{e.out}</pre>}
              </div>
            ))}
            <div className="net-in">
              <span className="net-p">{prompt(d)}</span>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={key}
                disabled={locked && d.type !== "pc"}
                spellCheck="false"
                autoComplete="off"
                aria-label={"Console input for " + cur}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
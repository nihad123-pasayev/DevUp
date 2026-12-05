import "./Sims.css";
import { useEffect, useRef, useState } from "react";
import { initNet, linkUp, prompt, runIOS, runPC } from "./netEngine.js";

const CABLES = [
  ["straight", "Straight-through"],
  ["crossover", "Crossover"],
];

const W = 640;
const H = 300;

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
  const links = step.wiring ? state.links || [] : step.links || [];
  const devices = step.devices || [];
  const pos = Object.fromEntries(devices.map((d) => [d.name, { x: (d.x / 100) * W, y: (d.y / 100) * H }]));
  const [input, setInput] = useState("");
  const [hist, setHist] = useState([]);
  const [hi, setHi] = useState(-1);
  const logRef = useRef(null);
  const cur = state.cur;
  const d = state.devs[cur];
  const locked = (step.locked || []).includes(cur);
  const [cable, setCable] = useState(null); // cable type while connecting
  const [pend, setPend] = useState(null); // first end "PC1:eth0"
  const [pickDev, setPickDev] = useState(null);
  const usedPorts = new Set(links.flatMap((l) => [l[0], l[1]]));

  function clickDev(name) {
    if (cable) setPickDev(name);
    onChange({ ...state, cur: name });
  }
  function pickPort(port) {
    const key = pickDev + ":" + port;
    if (!pend) {
      setPend(key);
      setPickDev(null);
      return;
    }
    if (pend.split(":")[0] === pickDev) return;
    onChange({ ...state, cur: pickDev, links: [...links, [pend, key, cable]], path: null });
    setPend(null);
    setPickDev(null);
    setCable(null);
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
            onChange(initNet(step));
            setHist([]);
          }}
        >
          Reset lab
        </button>
      </div>

      {step.wiring && (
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
                  setPend(null);
                  setPickDev(null);
                }}
              >
                {label}
              </button>
            ))}
            {cable && <span className="sim-dim">{pend ? `From ${pend}. Now click the second device.` : "Click the first device."}</span>}
          </div>
          {cable && pickDev && (
            <div className="net-ports">
              <span className="sim-dim">Port on {pickDev}:</span>
              {(state.devs[pickDev]?.type === "router" ? state.devs[pickDev].ports : state.devs[pickDev]?.type === "switch" ? state.devs[pickDev].portList : state.devs[pickDev]?.ports || [])
                .filter((p) => !usedPorts.has(pickDev + ":" + p))
                .map((p) => (
                  <button key={p} type="button" className="sim-btn" onClick={() => pickPort(p)}>
                    {p}
                  </button>
                ))}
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

      <svg className="net-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Network topology">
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
        {devices.map((dv) => {
          const p = pos[dv.name];
          const ds = state.devs[dv.name];
          const sub = ds && (ds.type === "pc" || ds.type === "server") ? ds.ip || "no IP" : ds?.hostname !== dv.name ? ds?.hostname : "";
          return (
            <g key={dv.name} transform={`translate(${p.x},${p.y})`} className="net-dev" onClick={() => clickDev(dv.name)} tabIndex={0} role="button" aria-label={"Open " + dv.name} onKeyDown={(e) => e.key === "Enter" && clickDev(dv.name)}>
              <Icon type={dv.type} on={cur === dv.name} />
              <text y="36" className="net-name">{dv.name}</text>
              {sub && <text y="50" className="net-sub">{sub}</text>}
            </g>
          );
        })}
      </svg>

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

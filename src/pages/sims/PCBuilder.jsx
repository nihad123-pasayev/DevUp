import "./Sims.css";
import { useState } from "react";
import { PC_CATALOG, PLUGS, SLOTS, plugFits, pcTotals, powerOn, sockets, specLine } from "./pcEngine.js";

function Cables({ catalog, build, cables, onSet }) {
  const [plug, setPlug] = useState(null);
  const [note, setNote] = useState("");
  const socks = sockets(catalog, build);
  const rows = Math.max(PLUGS.length, socks.length);
  const RH = 40;
  const Wd = 620;
  const yOf = (i) => 20 + i * RH;
  function pickSocket(s) {
    if (!plug) {
      setNote("First click a cable on the left.");
      return;
    }
    if (!plugFits(plug, s)) {
      setNote("It does not fit: the connector has a different shape.");
      return;
    }
    const next = { ...cables };
    for (const k in next) if (next[k] === s.id) delete next[k];
    next[plug] = s.id;
    onSet(next);
    setPlug(null);
    setNote("");
  }
  function unplug(id) {
    const next = { ...cables };
    delete next[id];
    onSet(next);
  }
  return (
    <div className="pc-cables">
      <p className="sim-dim pc-cab-tip">Click a cable on the left, then the socket where it goes. Click a connected cable again to unplug it.</p>
      <svg viewBox={`0 0 ${Wd} ${rows * RH + 10}`} className="pc-cab-svg">
        {PLUGS.map((p, i) => {
          const si = socks.findIndex((s) => s.id === cables[p.id]);
          if (si < 0) return null;
          return <path key={p.id} d={`M230 ${yOf(i) + 14} C 310 ${yOf(i) + 14}, 310 ${yOf(si) + 14}, 390 ${yOf(si) + 14}`} stroke="var(--sim-accent)" strokeWidth="3" fill="none" />;
        })}
        {PLUGS.map((p, i) => {
          const on = plug === p.id;
          const used = !!cables[p.id];
          return (
            <g key={p.id} className="pc-cab-item" onClick={() => (used && !on ? unplug(p.id) : setPlug(on ? null : p.id))}>
              <rect x="0" y={yOf(i)} width="230" height="28" rx="6" fill={on ? "rgba(79,157,255,.25)" : "var(--sim-card)"} stroke={on ? "var(--sim-accent)" : used ? "var(--sim-ok)" : "var(--sim-line)"} />
              <text x="10" y={yOf(i) + 18} className="pc-cab-t">{p.name}</text>
            </g>
          );
        })}
        {socks.map((s, i) => {
          const used = Object.values(cables).includes(s.id);
          return (
            <g key={s.id} className="pc-cab-item" onClick={() => pickSocket(s)}>
              <rect x="390" y={yOf(i)} width="230" height="28" rx="6" fill="var(--sim-card)" stroke={used ? "var(--sim-ok)" : "var(--sim-line)"} />
              <text x="400" y={yOf(i) + 18} className="pc-cab-t">{s.name}</text>
            </g>
          );
        })}
      </svg>
      {note && <p className="pc-cab-note">{note}</p>}
    </div>
  );
}

export default function PCBuilder({ step, value, onChange }) {
  const catalog = step.catalog || PC_CATALOG;
  const build = value?.build || step.start || {};
  const cables = value?.cables || step.startCables || {};
  const partsLocked = !!step.lockParts;
  const [tab, setTab] = useState(partsLocked && step.cables ? "cables" : "cpu");
  const [screen, setScreen] = useState(null);
  const { price, watts } = pcTotals(catalog, build);
  const budget = step.goal?.budget;

  function save(next) {
    onChange({ build, cables, tested: false, ...next });
    setScreen(null);
  }
  function set(cat, id) {
    save({ build: { ...build, [cat]: id } });
  }
  function press() {
    const r = powerOn(catalog, build, step.cables ? cables : null);
    setScreen(r);
    onChange({ build, cables, tested: true });
  }

  return (
    <div className="sim sim-pc">
      <div className="sim-bar">
        <span className="sim-tag">PC Builder</span>
        <span className={"sim-meter" + (budget && price > budget ? " is-bad" : "")}>
          ${price}
          {budget ? ` / $${budget}` : ""}
        </span>
        <span className="sim-meter">≈ {watts} W load</span>
        <button type="button" className="sim-btn" onClick={() => save({ build: step.start || {}, cables: step.startCables || {} })}>
          Reset
        </button>
      </div>

      <div className="pc-slots">
        {SLOTS.map(([cat, label]) => {
          const p = build[cat] ? (catalog[cat] || []).find((x) => x.id === build[cat]) : null;
          return (
            <button key={cat} type="button" className={"pc-slot" + (tab === cat ? " is-on" : "") + (p ? " is-full" : "")} onClick={() => setTab(cat)}>
              <span className="pc-slot-k">{label}</span>
              <span className="pc-slot-v">{p ? p.name : "empty"}</span>
            </button>
          );
        })}
        {step.cables && (
          <button type="button" className={"pc-slot pc-slot-cab" + (tab === "cables" ? " is-on" : "")} onClick={() => setTab("cables")}>
            <span className="pc-slot-k">Cables</span>
            <span className="pc-slot-v">{Object.keys(cables).length} connected</span>
          </button>
        )}
      </div>

      {tab === "cables" ? (
        <Cables catalog={catalog} build={build} cables={cables} onSet={(c) => save({ cables: c })} />
      ) : (
        <div className="pc-list">
          {(catalog[tab] || []).map((p) => {
            const on = build[tab] === p.id;
            return (
              <div key={p.id} className={"pc-part" + (on ? " is-on" : "")}>
                <div>
                  <div className="pc-part-n">{p.name}</div>
                  <div className="pc-part-s">{specLine(tab, p)}</div>
                </div>
                <div className="pc-part-r">
                  <span>${p.price}</span>
                  {partsLocked ? null : on ? (
                    <button type="button" className="sim-btn" onClick={() => set(tab, null)}>
                      Remove
                    </button>
                  ) : (
                    <button type="button" className="sim-btn is-pri" onClick={() => set(tab, p.id)}>
                      Install
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="pc-power">
        <button type="button" className="pc-pwr" onClick={press} aria-label="Power on">
          ⏻ Power on
        </button>
        <div className={"pc-screen" + (screen ? (screen.ok ? " is-ok" : " is-bad") : "")} role="log">
          {screen ? screen.lines.map((l, i) => <div key={i}>{l}</div>) : <div className="pc-dim">Install the parts, then press Power on.</div>}
        </div>
      </div>
    </div>
  );
}

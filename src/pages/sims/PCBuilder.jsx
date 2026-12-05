import "./Sims.css";
import { useState } from "react";
import { PC_CATALOG, SLOTS, specLine, pcTotals, powerOn } from "./pcEngine.js";

export default function PCBuilder({ step, value, onChange }) {
  const catalog = step.catalog || PC_CATALOG;
  const build = value?.build || step.start || {};
  const [tab, setTab] = useState("cpu");
  const [screen, setScreen] = useState(null);
  const { price, watts } = pcTotals(catalog, build);
  const budget = step.goal?.budget;

  function set(cat, id) {
    onChange({ build: { ...build, [cat]: id }, tested: false });
    setScreen(null);
  }
  function press() {
    const r = powerOn(catalog, build);
    setScreen(r);
    onChange({ build, tested: true });
  }

  return (
    <div className="sim sim-pc">
      <div className="sim-bar">
        <span className="sim-tag">PC Builder</span>
        <span className={"sim-meter" + (budget && price > budget ? " is-bad" : "")}>
          ${price}{budget ? ` / $${budget}` : ""}
        </span>
        <span className="sim-meter">≈ {watts} W load</span>
        <button type="button" className="sim-btn" onClick={() => { onChange({ build: step.start || {}, tested: false }); setScreen(null); }}>Reset</button>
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
      </div>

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
                {on ? (
                  <button type="button" className="sim-btn" onClick={() => set(tab, null)}>Remove</button>
                ) : (
                  <button type="button" className="sim-btn is-pri" onClick={() => set(tab, p.id)}>Install</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pc-power">
        <button type="button" className="pc-pwr" onClick={press} aria-label="Power on">⏻ Power on</button>
        <div className={"pc-screen" + (screen ? (screen.ok ? " is-ok" : " is-bad") : "")} role="log">
          {screen ? screen.lines.map((l, i) => <div key={i}>{l}</div>) : <div className="pc-dim">Install the parts, then press Power on.</div>}
        </div>
      </div>
    </div>
  );
}

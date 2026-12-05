import "./Sims.css";
import { useState } from "react";
import { shuffledIds } from "./simEval.js";

export default function Board({ step, value, onChange }) {
  const items = Object.fromEntries((step.items || []).map((i) => [i.id, i]));
  const [sel, setSel] = useState(null);
  const [drag, setDrag] = useState(null);

  if (step.mode === "order") {
    const order = value?.order || shuffledIds(step);
    const move = (from, to) => {
      if (to < 0 || to >= order.length || from === to) return;
      const o = [...order];
      const [x] = o.splice(from, 1);
      o.splice(to, 0, x);
      onChange({ order: o });
    };
    return (
      <div className="sim sim-board">
        <div className="sim-bar">
          <span className="sim-tag">Put in order</span>
          <span className="sim-dim">Drag the cards or use the arrows. Top = first.</span>
        </div>
        <ol className="bd-order">
          {order.map((id, i) => (
            <li
              key={id}
              draggable
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (drag != null) move(drag, i);
                setDrag(null);
              }}
              className="bd-card"
            >
              <span className="bd-num">{i + 1}</span>
              <span className="bd-text">{items[id]?.text}</span>
              <span className="bd-arrows">
                <button type="button" className="sim-btn" aria-label="Move up" onClick={() => move(i, i - 1)}>
                  ↑
                </button>
                <button type="button" className="sim-btn" aria-label="Move down" onClick={() => move(i, i + 1)}>
                  ↓
                </button>
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const place = value?.place || {};
  const put = (id, b) => {
    const next = { ...place };
    if (b) next[id] = b;
    else delete next[id];
    onChange({ place: next });
    setSel(null);
  };
  const pool = shuffledIds(step).filter((id) => !place[id]);
  const Zone = ({ id, name, list }) => (
    <div
      className={"bd-zone" + (sel ? " is-target" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => drag && put(drag, id)}
      onClick={() => sel && put(sel, id)}
    >
      <div className="bd-zone-h">{name}</div>
      {list.map((iid) => (
        <button
          key={iid}
          type="button"
          draggable
          onDragStart={() => setDrag(iid)}
          className={"bd-card bd-chip" + (sel === iid ? " is-sel" : "")}
          onClick={(e) => {
            e.stopPropagation();
            setSel(sel === iid ? null : iid);
          }}
        >
          {items[iid]?.text}
        </button>
      ))}
    </div>
  );
  return (
    <div className="sim sim-board">
      <div className="sim-bar">
        <span className="sim-tag">Sort the cards</span>
        <span className="sim-dim">Drag a card into a group, or click a card and then a group.</span>
      </div>
      <div className="bd-pool" onDragOver={(e) => e.preventDefault()} onDrop={() => drag && put(drag, null)} onClick={() => sel && place[sel] && put(sel, null)}>
        {pool.length === 0 ? <span className="sim-dim">All cards are placed.</span> : null}
        {pool.map((iid) => (
          <button
            key={iid}
            type="button"
            draggable
            onDragStart={() => setDrag(iid)}
            className={"bd-card bd-chip" + (sel === iid ? " is-sel" : "")}
            onClick={(e) => {
              e.stopPropagation();
              setSel(sel === iid ? null : iid);
            }}
          >
            {items[iid]?.text}
          </button>
        ))}
      </div>
      <div className="bd-zones" style={{ gridTemplateColumns: `repeat(${Math.min((step.buckets || []).length, 3)}, minmax(0, 1fr))` }}>
        {(step.buckets || []).map((b) => (
          <Zone key={b.id} id={b.id} name={b.name} list={Object.keys(place).filter((k) => place[k] === b.id)} />
        ))}
      </div>
    </div>
  );
}

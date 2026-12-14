export function Avatar({ name, online }) {
  return (
    <span className="ad-av" aria-hidden="true">
      {(name || "?").trim().charAt(0).toUpperCase()}
      {online && <i />}
    </span>
  );
}

export function Chips({ label, items, value, onChange }) {
  return (
    <div className="ad-chips" role="group" aria-label={label}>
      {items.map(([v, text, count]) => (
        <button type="button" key={v} className={value === v ? "on" : ""} aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
          {count !== undefined && <span>{count}</span>}
        </button>
      ))}
    </div>
  );
}

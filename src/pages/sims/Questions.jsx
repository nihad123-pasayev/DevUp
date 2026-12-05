export default function Questions({ step, value, onChange }) {
  if (!step.questions?.length) return null;
  return (
    <div className="sim-qs">
      <div className="sim-qs-h">Your findings</div>
      {step.questions.map((q) => (
        <label key={q.id} className="sim-q">
          <span>{q.label}</span>
          <input
            value={value?.[q.id] ?? ""}
            placeholder={q.placeholder || ""}
            onChange={(e) => onChange({ ...(value || {}), [q.id]: e.target.value })}
            spellCheck="false"
            autoComplete="off"
          />
        </label>
      ))}
    </div>
  );
}

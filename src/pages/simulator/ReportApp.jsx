import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../supabaseclient";
import { askManager } from "./ai";

const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);

export default function ReportApp({ onSent }) {
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    () => supabase.rpc("sim_report_list").then(({ data: d, error: e }) => (e ? setError("Could not load your reports.") : setData(d))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <p className="os-empty">{error || "Loading..."}</p>;
  const sent = data.reports.find((r) => r.day === data.today);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await askManager({ mode: "report", text });
    if (r.error) setError(r.error);
    else {
      setText("");
      await load();
      onSent();
    }
    setBusy(false);
  };

  return (
    <div className="ap">
      <h3>End of day report</h3>
      <p>Today: {data.solved.length} solved, {data.assigned} assigned.</p>
      {!sent && (
        <form className="os-form" onSubmit={submit}>
          <textarea rows={7} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} aria-label="Report" placeholder="What did you finish? What blocked you? What will you do tomorrow?" />
          <button type="submit" disabled={busy || text.trim().length < 30}>{busy ? "Your manager is reading..." : "Send to manager"}</button>
        </form>
      )}
      {error && <p className="ch-error" role="alert">{error}</p>}
      {data.reports.map((r) => (
        <div className="ap-card" key={r.day}>
          <b>{r.day === data.today ? "Today" : r.day}</b>
          <span className="ap-stars" aria-label={`${r.rating} of 5`}>{stars(r.rating)}</span>
          <p>{r.body}</p>
          <p className="ap-feedback">{r.feedback}</p>
        </div>
      ))}
    </div>
  );
}

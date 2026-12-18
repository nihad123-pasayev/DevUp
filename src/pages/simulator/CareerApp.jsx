import { useEffect, useState } from "react";
import { supabase } from "../../supabaseclient";
import { certificatePdf } from "./certificate";
import useStanding from "./useStanding";

// must match public.sim_rank in the database
const RANKS = [["Intern", 0, 0], ["Junior", 25, 0], ["Middle", 75, 60], ["Senior", 150, 70], ["Lead", 300, 80]];
const CERT_AT = 50;

export default function CareerApp({ box, company }) {
  const [c, setC] = useState(null);
  const [error, setError] = useState("");
  const standing = useStanding(box);
  const solved = (box.mails || []).filter((m) => m.task && m.solved_at).length;

  useEffect(() => {
    supabase.rpc("sim_career").then(({ data, error: e }) => (e ? setError("Could not load your results.") : setC(data)));
  }, [solved, standing?.reputation]);

  if (!c) return <p className="os-empty">{error || "Loading..."}</p>;
  const next = RANKS[RANKS.findIndex((r) => r[0] === c.rank) + 1];
  const max = Math.max(1, ...c.days.map((d) => d.solved));

  const download = async () => {
    setError("");
    const { data, error: e } = await supabase.rpc("sim_certificate");
    if (e) return setError(e.message);
    await certificatePdf({ ...data, review: c.review }, company).catch(() => setError("Could not create the PDF."));
  };

  return (
    <div className="ap">
      <div className="cr-rank">
        {RANKS.map(([name]) => (
          <span key={name} className={name === c.rank ? "is-on" : ""}>{name}</span>
        ))}
      </div>
      {standing && (
        <div className="cr-standing">
          <div>
            <span>Reputation</span>
            <b>{standing.reputation}</b>
            <small>/ 1000</small>
          </div>
          <progress value={standing.reputation} max="1000" />
          <div>
            <span>Coins</span>
            <b>{standing.coins}</b>
          </div>
        </div>
      )}
      {standing?.plan != null && <p className="cr-plan" role="status">Performance plan: {standing.plan}/5 tasks on time. Missing a deadline lowers your level.</p>}
      {standing?.demotion > 0 && <p className="ch-error">Your level is {standing.demotion} below what your tasks earned. Pass a performance plan to get it back.</p>}
      {c.units != null && (
        <p>
          Finished units in your field: <b>{c.units}</b>.{" "}
          {c.units < 5 && "5 units: Junior level and urgent incidents. "}
          {c.units < 8 && "8 units: Middle level, hard tasks and big bug jobs. "}
          {c.units < 10 && "10 units: Senior and Lead levels."}
        </p>
      )}
      {c.raw_rank && c.raw_rank !== c.rank && (
        <p className="cr-plan" role="status">Your tasks already earned {c.raw_rank}. Finish more units in your field to get that level.</p>
      )}
      {next && (
        <p>
          Next level: <b>{next[0]}</b>. Solve {next[1]} tasks ({c.solved}/{next[1]})
          {next[2] ? ` with at least ${next[2]}% on time (now ${c.rate}%)` : ""}.
        </p>
      )}
      <div className="cr-tiles">
        {[["Solved", `${c.solved}/${c.total}`], ["On time", `${c.rate}%`], ["Streak", `${c.streak} d`], ["Verified", c.verified], ["Overdue", c.overdue], ["Incidents", c.incidents], ["Code review", c.review ? `${c.review}/10` : "-"]].map(([label, value]) => (
          <div key={label}>
            <b>{value}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <h3>Last 14 days</h3>
      <div className="cr-bars">
        {c.days.map((d) => (
          <div key={d.day} title={`${d.day}: ${d.solved} solved`}>
            <i style={{ height: `${(d.solved / max) * 100}%` }} />
            <small>{Number(d.day.slice(8))}</small>
          </div>
        ))}
      </div>
      <h3>Certificate</h3>
      {c.verified < CERT_AT ? (
        <p>A PDF record of your simulated work experience needs {CERT_AT} server-verified tasks ({c.verified}/{CERT_AT}).</p>
      ) : (
        <button type="button" className="ap-btn" onClick={download}>Download certificate (PDF)</button>
      )}
      {error && <p className="ch-error" role="alert">{error}</p>}
    </div>
  );
}

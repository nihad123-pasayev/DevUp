import { useEffect, useState } from "react";
import { supabase } from "../../supabaseclient";

const RANKS = [["Intern", 0, 0], ["Junior", 5, 0], ["Middle", 20, 60], ["Senior", 50, 70], ["Lead", 100, 80]];
const CERT_AT = 20;

// Drawn on a canvas so names in any alphabet print correctly
async function certificatePdf(c, company) {
  const { jsPDF } = await import("jspdf");
  const canvas = document.createElement("canvas");
  canvas.width = 1684;
  canvas.height = 1190;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 1684, 1190);
  g.strokeStyle = "#005fb8";
  g.lineWidth = 8;
  g.strokeRect(56, 56, 1572, 1078);
  g.textAlign = "center";
  const line = (text, y, size, style = "", color = "#282828") => {
    g.font = `${style} ${size}px Arial, Helvetica, sans-serif`;
    g.fillStyle = color;
    g.fillText(text, 842, y, 1440);
  };
  line("DevUp Simulator", 200, 32, "bold", "#5a5a5a");
  line("Certificate of Simulated Work Experience", 300, 56, "bold");
  line("This certifies that", 400, 26);
  line(c.name, 480, 60, "bold");
  line(`completed ${c.solved} practice work tasks in ${c.field} in a simulated company environment (${company}),`, 570, 26);
  line(`reaching the ${c.rank} level with ${c.rate}% of tasks delivered on time.`, 610, 26);
  line("This is a training record. It does not confirm employment at a real company.", 720, 22, "italic", "#6e6e6e");
  line(`${c.date}   |   ${c.code}`, 840, 24, "", "#5a5a5a");
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
  pdf.save("DevUp - Simulator certificate.pdf");
}

export default function CareerApp({ box, company }) {
  const [c, setC] = useState(null);
  const [error, setError] = useState("");
  const solved = (box.mails || []).filter((m) => m.task && m.solved_at).length;

  useEffect(() => {
    supabase.rpc("sim_career").then(({ data, error: e }) => (e ? setError("Could not load your results.") : setC(data)));
  }, [solved]);

  if (!c) return <p className="os-empty">{error || "Loading..."}</p>;
  const next = RANKS[RANKS.findIndex((r) => r[0] === c.rank) + 1];
  const max = Math.max(1, ...c.days.map((d) => d.solved));

  const download = async () => {
    setError("");
    const { data, error: e } = await supabase.rpc("sim_certificate");
    if (e) return setError(e.message);
    await certificatePdf(data, company).catch(() => setError("Could not create the PDF."));
  };

  return (
    <div className="ap">
      <div className="cr-rank">
        {RANKS.map(([name]) => (
          <span key={name} className={name === c.rank ? "is-on" : ""}>{name}</span>
        ))}
      </div>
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

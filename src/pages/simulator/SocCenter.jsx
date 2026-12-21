import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../supabaseclient";
import LiveIncident from "./LiveIncident";

const STEPS = ["Alerts", "Logs", "Respond", "Report"];

async function call(body) {
  const { data, error } = await supabase.functions.invoke("soc", { body });
  if (!error) return data;
  let message = "SOC Center did not answer. Try again.";
  try {
    message = (await error.context.json()).error || message;
  } catch {
    /* not a JSON answer */
  }
  return { error: message };
}

function Result({ r, view, onNext }) {
  const res = r.result;
  return (
    <div className="ap soc">
      <h3>Case closed: {res.score}/100</h3>
      <p className="soc-reward">
        {r.rewarded ? `Reputation ${r.rep >= 0 ? "+" : ""}${r.rep}, +${r.coins} coins.` : "Daily reward limit reached, so no reputation or coins this time."}
      </p>
      <div className="soc-parts">
        {Object.entries(res.parts).map(([k, [got, max]]) => (
          <div className="ap-card" key={k}>
            <b>{k[0].toUpperCase() + k.slice(1)}</b>
            <span>{got}/{max}</span>
          </div>
        ))}
      </div>
      <h3>What happened</h3>
      <div className="ap-card"><p>{res.story}</p></div>
      <h3>Alerts</h3>
      {view.alerts.map((a) => (
        <div className="ap-card" key={a.id}>
          <b>{res.wrong.alerts.includes(a.id) ? "✗" : "✓"} {a.title} — {res.alerts[a.id] === "real" ? "real attack" : "false alarm"}</b>
          <p>{res.why[a.id]}</p>
        </div>
      ))}
      <h3>Investigation</h3>
      <div className="ap-card">
        <p>
          Attacker IP: {res.answers.ip}{"\n"}Target: {res.answers.target}{"\n"}Vector: {res.answers.vector}{"\n"}Time: {res.answers.time}
          {"\n\n"}Correct actions:{"\n"}{res.answers.actions.map((x) => `• ${x}`).join("\n")}
        </p>
      </div>
      {!res.ruleOk && <p className="ch-error">Your firewall rule did not block the attacker IP. Example: deny from {res.answers.ip}</p>}
      {res.reportNotes.map((n) => <p className="ch-error" key={n}>{n}</p>)}
      <button type="button" className="ap-btn" onClick={onNext}>Next case</button>
    </div>
  );
}

function Case({ open, onDone }) {
  const view = open.view;
  const [step, setStep] = useState(0);
  const [al, setAl] = useState({});
  const [ans, setAns] = useState({});
  const [acts, setActs] = useState([]);
  const [rule, setRule] = useState("");
  const [report, setReport] = useState("");
  const [q, setQ] = useState("");
  const [src, setSrc] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const sources = useMemo(() => [...new Set(view.logs.map((l) => l.source))], [view]);
  const rows = view.logs.filter((l) => (src === "all" || l.source === src) && (!q.trim() || `${l.msg} ${l.host}`.toLowerCase().includes(q.trim().toLowerCase())));
  const toggle = (a) => setActs((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a]));

  if (result) return <Result r={result} view={view} onNext={onDone} />;

  const submit = async () => {
    setBusy(true);
    setError("");
    const r = await call({ action: "grade", id: open.id, answers: { alerts: al, ...ans, actions: acts, rule, report } });
    setBusy(false);
    if (r.error) setError(r.error);
    else setResult(r);
  };
  const ready = [
    view.alerts.every((a) => al[a.id]),
    view.questions.every((x) => ans[x.id]),
    acts.length > 0 && rule.trim().length > 3,
    report.trim().length >= 40,
  ];

  return (
    <div className="soc">
      <div className="soc-head">
        <b>{view.title}</b>
        <span className="soc-tier">Tier {view.tier}</span>
      </div>
      <div className="soc-steps" role="tablist">
        {STEPS.map((s, i) => (
          <button type="button" role="tab" aria-selected={step === i} className={step === i ? "on" : ready[i] ? "ok" : ""} key={s} onClick={() => setStep(i)}>
            {i + 1}. {s}
          </button>
        ))}
      </div>
      <div className="soc-body">
        {step === 0 && (
          <>
            <p className="soc-hint">Decide for every alert: is it a real attack or a false alarm? Read the details.</p>
            {view.alerts.map((a) => (
              <div className="ap-card soc-alert" key={a.id}>
                <span className={`soc-sev soc-${a.sev.toLowerCase()}`}>{a.sev}</span>
                <b>{a.title}</b>
                <small>{a.time}</small>
                <p>{a.detail}</p>
                <div className="soc-choice">
                  {[["real", "Real attack"], ["false", "False alarm"]].map(([v, l]) => (
                    <button type="button" key={v} className={al[a.id] === v ? "on" : ""} onClick={() => setAl((x) => ({ ...x, [a.id]: v }))}>{l}</button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
        {step === 1 && (
          <>
            <p className="soc-hint">One alert is a real incident. Search the logs, then answer the four questions below.</p>
            <div className="soc-tools">
              <input type="search" placeholder="Search logs (IP, user, word)" aria-label="Search logs" value={q} onChange={(e) => setQ(e.target.value)} />
              <select aria-label="Source" value={src} onChange={(e) => setSrc(e.target.value)}>
                <option value="all">All sources</option>
                {sources.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <small>{rows.length} of {view.logs.length} lines</small>
            </div>
            <div className="soc-logs">
              {rows.map((l, i) => (
                <div key={i}><time>{l.time}</time> <em>{l.source}</em> <span>{l.msg}</span></div>
              ))}
            </div>
            <div className="soc-q">
              {view.questions.map((x) => (
                <label key={x.id}>
                  {x.label}
                  <select value={ans[x.id] ?? ""} onChange={(e) => setAns((a) => ({ ...a, [x.id]: e.target.value }))}>
                    <option value="">Choose...</option>
                    {x.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <p className="soc-hint">Pick every action you would take now. Wrong actions cost points.</p>
            {view.actions.map((a) => (
              <label className="soc-act" key={a}>
                <input type="checkbox" checked={acts.includes(a)} onChange={() => toggle(a)} /> {a}
              </label>
            ))}
            <label className="soc-rule">
              Firewall rule to block the attacker
              <input value={rule} onChange={(e) => setRule(e.target.value)} placeholder="deny from <attacker IP>" maxLength={120} />
            </label>
          </>
        )}
        {step === 3 && (
          <>
            <p className="soc-hint">Write a short incident report for your manager: who attacked, what was hit, what you did.</p>
            <textarea rows={8} maxLength={3000} aria-label="Incident report" value={report} onChange={(e) => setReport(e.target.value)} placeholder="Summary, attacker IP, affected account or endpoint, actions taken." />
            {error && <p className="ch-error" role="alert">{error}</p>}
            <button type="button" className="ap-btn" disabled={busy || !ready.every(Boolean)} onClick={submit}>
              {busy ? "Checking..." : "Close the case"}
            </button>
            {!ready.every(Boolean) && <p className="soc-hint">Finish all four steps first (the tabs turn green when a step is done).</p>}
          </>
        )}
      </div>
      <div className="soc-nav">
        <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        {step < 3 && <button type="button" onClick={() => setStep(step + 1)}>Next</button>}
      </div>
    </div>
  );
}

export default function SocCenter() {
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(null);
  const [inCase, setInCase] = useState(false);

  const load = useCallback(async () => {
    const r = await call({ action: "state" });
    if (r.error) setError(r.error);
    else {
      setState(r);
      setOpen(r.open);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const start = async () => {
    setBusy(true);
    const r = await call({ action: "new" });
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setOpen(r.open);
      setInCase(true);
    }
  };

  const startLive = async () => {
    setBusy(true);
    const r = await call({ action: "live_new" });
    setBusy(false);
    if (r.error) setError(r.error);
    else setLive(r.live);
  };

  if (error) return <p className="os-empty">{error}</p>;
  if (!state) return <p className="os-empty">Loading...</p>;
  if (live) return <LiveIncident key={live.id} live={live} onBack={() => { setLive(null); load(); }} />;
  if (open && inCase) return <Case key={open.id} open={open} onDone={() => { setOpen(null); setInCase(false); load(); }} />;
  return (
    <div className="ap soc">
      <h3>SOC Center</h3>
      <p>You are a security analyst. Rewarded incidents today: {state.rewarded_today}/{state.limit}.</p>
      <div className="soc-modes">
        <button type="button" className="ap-btn soc-live" disabled={busy} onClick={startLive}>{busy ? "Preparing..." : "Live incident"}</button>
        <button type="button" className="ap-btn" disabled={busy} onClick={start}>{open ? "Continue analysis case" : "Analysis case"}</button>
      </div>
      <p className="soc-hint">Live incident: a real-time attack. You have 5 minutes to find and stop it. Analysis case: a calm investigation with logs and a report.</p>
      {state.history.length > 0 && <h3>Recent cases</h3>}
      {state.history.map((h) => (
        <div className="ap-card" key={h.id}>
          <b>{h.title}</b>
          <span>{h.kind === "live" ? "Live · " : ""}Tier {h.tier} · {h.score}/100 · rep {h.rep >= 0 ? "+" : ""}{h.rep} · +{h.coins} coins</span>
        </div>
      ))}
    </div>
  );
}

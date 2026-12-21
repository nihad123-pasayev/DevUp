import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";
import { runJob } from "./jobsRun";
import { buildJob } from "./jobsGen";
import { createDb } from "./sqlWorker";

// One block of a brief: "## Title", a list ("- " lines) or a paragraph
function Brief({ blocks }) {
  return blocks.map((p, i) => {
    if (p.startsWith("## ")) return <h5 key={i} className="fl-bh">{p.slice(3)}</h5>;
    if (p.startsWith("- ")) return <ul key={i} className="fl-bl">{p.split("\n").map((l, k) => <li key={k}>{l.replace(/^- /, "")}</li>)}</ul>;
    return <p key={i}>{p}</p>;
  });
}

async function call(body) {
  const { data, error } = await supabase.functions.invoke("jobs", { body });
  if (!error) return data;
  let message = "Freelance did not answer. Try again.";
  try {
    message = (await error.context.json()).error || message;
  } catch {
    /* not a JSON answer */
  }
  return { error: message };
}

const KIND = { html: "Web page", js: "JavaScript functions", sql: "SQL query", config: "Config file" };
const ini = (name) => name.split(" ").map((x) => x[0]).join("").slice(0, 2);
const draftKey = (id) => `fl-draft-${id}`;
const loadDraft = (id) => { try { return localStorage.getItem(draftKey(id)); } catch { return null; } };
const saveDraft = (id, v) => { try { localStorage.setItem(draftKey(id), v); } catch { /* storage unavailable */ } };

function feedback(passed, total, rejected) {
  const rate = total ? passed / total : 0;
  if (rate === 1) return "This is exactly what I asked for. Thank you, I will gladly send you more work!";
  if (rate >= 0.8) return "Very good work. One or two small things are missing, but I am happy with it.";
  if (!rejected) return "It works in parts and I accept it, but some points of my list are missing. Please read the list more carefully next time.";
  return "I am sorry, I cannot accept this. Too many points of my list are missing, so I will look for someone else.";
}

function Stat({ label, value }) {
  return (
    <div><b>{value}</b><small>{label}</small></div>
  );
}

function Preview({ job, code }) {
  const [out, setOut] = useState(null);
  if (job.kind === "html") {
    return <iframe className="fl-frame" title="Preview" sandbox="allow-scripts" srcDoc={code} />;
  }
  if (job.kind === "sql") {
    const run = async () => {
      setOut({ busy: true });
      const db = createDb();
      const r = await db.run(code);
      db.close();
      setOut(r);
    };
    return (
      <div className="fl-sql">
        <button type="button" className="fl-small" onClick={run}>Run my query</button>
        {out?.busy && <p>Running...</p>}
        {out?.error && <pre className="fl-err">{out.error}</pre>}
        {out?.sets?.slice(-1).map((s, i) => (
          <div className="fl-tablewrap" key={i}>
            <table>
              <thead><tr>{s.columns.map((c, j) => <th key={j}>{c}</th>)}</tr></thead>
              <tbody>{s.rows.slice(0, 30).map((row, r) => <tr key={r}>{row.map((v, j) => <td key={j}>{v === null ? "NULL" : String(v)}</td>)}</tr>)}</tbody>
            </table>
            <small>{s.total} row(s)</small>
          </div>
        ))}
        <p className="fl-hint">Tables: customers(id, name, city, joined), products(id, name, category, price), orders(id, customer_id, status, created), order_items(order_id, product_id, quantity)</p>
      </div>
    );
  }
  return <p className="fl-hint">{job.kind === "js" ? "Your functions are tested by the checklist. Use \"Run checks\" to see which points pass." : "The text is checked line by line against the checklist."}</p>;
}

function Workspace({ id, onBack, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [res, setRes] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [peek, setPeek] = useState(null);
  const [final, setFinal] = useState(null);
  const dirty = useRef(true);

  useEffect(() => {
    let live = true;
    call({ action: "job", id }).then((d) => {
      if (!live) return;
      if (d.error) return setError(d.error);
      setData(d);
      setCode(d.status === "open" ? loadDraft(id) ?? d.job.starter : d.code ?? "");
    });
    return () => { live = false; };
  }, [id]);

  const job = data?.job;
  const open = data?.status === "open";
  const edit = (v) => { setCode(v); dirty.current = true; saveDraft(id, v); };
  const byId = useMemo(() => Object.fromEntries((res?.results || []).map((r) => [r.id, r])), [res]);

  const check = useCallback(async () => {
    setBusy(true);
    setNote("");
    const r = await runJob(job, code);
    setRes(r);
    dirty.current = false;
    setNote(r.error || "");
    setBusy(false);
    return r;
  }, [job, code]);

  const deliver = async () => {
    setError("");
    const r = dirty.current || !res ? await check() : res;
    const passedIds = r.results.filter((x) => x.ok).map((x) => x.id);
    setBusy(true);
    const d = await call({ action: "submit", id, code, passed: passedIds });
    setBusy(false);
    if (d.error) return setError(d.error);
    setFinal(d);
    onChanged();
  };

  if (error && !data) return <div className="ap"><button type="button" className="fl-back" onClick={onBack}>&larr; Back</button><p className="ch-error">{error}</p></div>;
  if (!data) return <p className="os-empty">Loading...</p>;

  if (final) {
    return (
      <div className="ap fl-done">
        <h3>{final.status === "done" ? "Delivered and paid" : "Delivery rejected"}</h3>
        <div className="fl-client">
          <span className="fl-av">{ini(job.client.name)}</span>
          <div><b>{job.client.name}</b><small>{job.client.role}</small><p>{feedback(final.passed, final.total, final.status !== "done")}</p></div>
        </div>
        <div className="fl-stats">
          <Stat label="Points done" value={`${final.passed}/${final.total}`} />
          <Stat label="Coins" value={`+${final.coins}`} />
          <Stat label="Reputation" value={`${final.rep >= 0 ? "+" : ""}${final.rep}`} />
        </div>
        <h4>Checklist</h4>
        <ul className="fl-reqs">{job.reqs.map((q) => <li key={q.id} className={final.passedIds.includes(q.id) ? "ok" : "no"}><b>{final.passedIds.includes(q.id) ? "✔" : "✖"}</b> {q.text}</li>)}</ul>
        <button type="button" className="ap-btn" onClick={onBack}>Back to jobs</button>
      </div>
    );
  }

  const passedCount = res ? res.results.filter((r) => r.ok).length : 0;
  return (
    <div className="fl-work">
      <div className="fl-brief">
        <button type="button" className="fl-back" onClick={onBack}>&larr; Back</button>
        <div className="fl-client">
          <span className="fl-av">{ini(job.client.name)}</span>
          <div><b>{job.client.name}</b><small>{job.client.role}{job.client.biz ? `, ${job.client.biz}` : ""}</small></div>
        </div>
        <h3>{job.title}</h3>
        <Brief blocks={job.brief} />
        <h4>The checklist {res && <span className="fl-count">{passedCount}/{job.reqs.length}</span>}</h4>
        <ul className="fl-reqs">
          {job.reqs.map((q) => {
            const r = byId[q.id];
            return (
              <li key={q.id} className={r ? (r.ok ? "ok" : "no") : ""}>
                <b>{r ? (r.ok ? "✔" : "✖") : "•"}</b> {q.text}
                {r && !r.ok && r.note && <small>{r.note}</small>}
              </li>
            );
          })}
        </ul>
        <p className="fl-hint">Payment: {job.reward.coins} coins and {job.reward.rep} reputation. You need at least 40% of the points to be paid, and a perfect delivery earns a bonus.</p>
      </div>
      <div className="fl-edit">
        <div className="fl-bar">
          <span>{job.file} · {KIND[job.kind]}</span>
          {open && (
            <span>
              <button type="button" className="fl-small" onClick={check} disabled={busy}>{busy ? "Working..." : "Run checks"}</button>
              <button type="button" className="ap-btn" onClick={deliver} disabled={busy}>Deliver to client</button>
            </span>
          )}
        </div>
        <textarea
          value={code}
          readOnly={!open}
          spellCheck={false}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Tab") {
              e.preventDefault();
              const t = e.target, s = t.selectionStart;
              edit(code.slice(0, s) + "  " + code.slice(t.selectionEnd));
              requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 2; });
            }
          }}
          onKeyUp={(e) => e.stopPropagation()}
          aria-label="Your solution"
        />
        {note && <p className="ch-error">{note}</p>}
        {error && <p className="ch-error">{error}</p>}
        {!open && <p className="fl-hint">This job is closed. Result: {data.passed}/{data.total} points, +{data.coins} coins.</p>}
        <div className="fl-preview"><Preview job={job} code={code} /></div>
      </div>
    </div>
  );
}

export default function Freelance({ onChanged = () => {} }) {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState("offers");
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await call({ action: "state" });
    if (d.error) setError(d.error);
    else { setS(d); setError(""); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const accept = async (slot) => {
    setBusy(true);
    const d = await call({ action: "accept", slot });
    setBusy(false);
    if (d.error) return setError(d.error);
    setError("");
    setPeek(null);
    setOpenId(d.id);
    load();
  };

  if (openId) return <Workspace id={openId} onBack={() => { setOpenId(null); load(); }} onChanged={() => { load(); onChanged(); }} />;
  if (!s) return <p className="os-empty">{error || "Loading..."}</p>;
  const left = s.limit - s.used;

  return (
    <div className="ap fl">
      <div className="fl-head">
        <span className="fl-av big">{(s.field || "?")[0]}</span>
        <div><b>Freelance profile</b><small>{s.field} · this week {s.used}/{s.limit} jobs taken</small></div>
      </div>
      <div className="fl-stats">
        <Stat label="Jobs delivered" value={s.stats.jobs} />
        <Stat label="Paid jobs" value={s.stats.paid} />
        <Stat label="Coins earned" value={s.stats.coins} />
        <Stat label="Quality" value={s.stats.quality == null ? "-" : `${s.stats.quality}%`} />
      </div>
      <div className="fl-tabs">
        <button type="button" className={tab === "offers" ? "on" : ""} onClick={() => setTab("offers")}>Job offers</button>
        <button type="button" className={tab === "orders" ? "on" : ""} onClick={() => setTab("orders")}>My orders ({s.history.length})</button>
      </div>
      {error && <p className="ch-error" role="alert">{error}</p>}
      {tab === "offers" ? (
        <div className="fl-offers">
          <p className="fl-hint">{left > 0 ? `You can take ${left} more job${left === 1 ? "" : "s"} this week. New offers arrive every Monday.` : "You took all your jobs for this week. New offers arrive on Monday."}</p>
          {s.offers.map(({ slot, taken, offer }) => taken ? (
            <div className="fl-offer taken" key={slot}>
              <b>Job accepted</b>
              <button type="button" className="fl-small" onClick={() => setOpenId(taken.id)}>{taken.status === "open" ? "Continue" : "View"}</button>
            </div>
          ) : (
            <div className="fl-offer" key={slot}>
              <span className="fl-av">{ini(offer.client.name)}</span>
              <div className="fl-offer-main">
                <b>{offer.title}</b>
                <small>{offer.client.name} · {offer.client.role} · {KIND[offer.kind]} · {offer.reqs} points</small>
                <p>{(buildJob(s.field, offer.seed, offer.tpl)?.brief[0]) || offer.intro}</p>
              </div>
              <div className="fl-offer-side">
                <span>{offer.reward.coins} coins</span>
                <span>+{offer.reward.rep} rep</span>
                <button type="button" className="fl-small" onClick={() => setPeek({ slot, offer, job: buildJob(s.field, offer.seed, offer.tpl) })}>View brief</button>
                <button type="button" className="ap-btn" disabled={busy || left <= 0} onClick={() => accept(slot)}>Accept</button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="fl-orders">
          {!s.history.length && <p className="os-empty">No orders yet. Accept a job offer to start.</p>}
          {s.history.map((j) => (
            <button type="button" className="fl-order" key={j.id} onClick={() => setOpenId(j.id)}>
              <span className={`fl-status ${j.status}`}>{j.status === "open" ? "In progress" : j.status === "done" ? "Paid" : "Rejected"}</span>
              <span><b>{j.title}</b><small>{j.client_name} · {new Date(j.accepted_at).toLocaleDateString()}</small></span>
              <span className="fl-order-r">{j.status === "open" ? "" : `${j.passed}/${j.total} · ${j.coins > 0 ? `+${j.coins}` : "0"} coins`}</span>
            </button>
          ))}
        </div>
      )}
      {peek && peek.job && (
        <div className="fl-modal" onClick={() => setPeek(null)}>
          <div className="fl-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fl-client">
              <span className="fl-av">{ini(peek.job.client.name)}</span>
              <div><b>{peek.job.client.name}</b><small>{peek.job.client.role}{peek.job.client.biz ? `, ${peek.job.client.biz}` : ""}</small></div>
            </div>
            <h3>{peek.job.title}</h3>
            <div className="fl-modal-body">
              <Brief blocks={peek.job.brief} />
              <h4>The checklist</h4>
              <ul className="fl-reqs">{peek.job.reqs.map((q) => <li key={q.id}>{q.text}</li>)}</ul>
            </div>
            <p className="fl-hint">Payment: {peek.job.reward.coins} coins and {peek.job.reward.rep} reputation. Read it carefully, you can take only {left} more job{left === 1 ? "" : "s"} this week.</p>
            <div className="fl-modal-act">
              <button type="button" className="fl-small" onClick={() => setPeek(null)}>Close</button>
              <button type="button" className="ap-btn" disabled={busy || left <= 0} onClick={() => accept(peek.slot)}>Accept this job</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

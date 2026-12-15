import { useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";

const TABS = [
  ["pending", "Waiting for review"],
  ["reported", "Reported"],
  ["published", "Published"],
  ["rejected", "Rejected"],
  ["all", "All"],
];

export default function Articles() {
  const [status, setStatus] = useState("pending");
  const [open, setOpen] = useState(null);
  const state = useRpc("admin_articles", { p_status: status });

  async function act(a, action, reason) {
    const r = await runRpc("admin_review_article", { p_id: a.id, p_action: action, p_reason: reason ?? null });
    if (r.ok) state.reload();
  }

  function reject(a) {
    const reason = window.prompt("Why is it rejected? The author will see this.", "");
    if (reason === null) return;
    act(a, "reject", reason);
  }

  function remove(a) {
    if (window.confirm(`Delete "${a.title}" for good? Comments and likes go with it.`)) act(a, "delete");
  }

  return (
    <Page
      title="Articles"
      text="Articles written by learners. Approve, reject, feature or remove them."
      state={{ error: state.error }}
    >
      <div className="ad-tools">
        {TABS.map(([v, l]) => (
          <button type="button" key={v} className={status === v ? "on" : ""} onClick={() => setStatus(v)}>
            {l}
          </button>
        ))}
      </div>

      {(state.data ?? []).map((a) => (
        <article className="ad-card" key={a.id}>
          <h3 style={{ margin: "0 0 6px" }}>
            {a.title} {a.featured && <small>(featured)</small>}
          </h3>
          <p className="ad-mute">
            <Link to={`/users/${a.user_id}`}>{a.author}</Link> · {a.field || "No field"} · {a.status}
            {a.submitted_at ? ` · sent ${when(a.submitted_at)}` : ""} · {a.views} views · {a.likes} likes · {a.comments} comments
          </p>
          {a.tags?.length > 0 && <p className="ad-mute">#{a.tags.join(" #")}</p>}
          {a.external_url && (
            <p className="ad-mute">
              Written on {a.source}:{" "}
              <a href={a.external_url} target="_blank" rel="noreferrer noopener">
                {a.external_url}
              </a>
            </p>
          )}
          <p className="ad-mute">
            {a.live_url && (
              <a href={a.live_url} target="_blank" rel="noreferrer noopener">
                Live link
              </a>
            )}
            {a.live_url && a.repo_url && " · "}
            {a.repo_url && (
              <a href={a.repo_url} target="_blank" rel="noreferrer noopener">
                GitHub
              </a>
            )}
          </p>
          {a.reports > 0 && (
            <p className="ad-error" role="alert">
              {a.reports} report{a.reports > 1 ? "s" : ""}
              {a.report_reasons?.length ? `: ${a.report_reasons.join("; ")}` : ""}
            </p>
          )}
          {a.reject_reason && <p className="ad-mute">Reject reason: {a.reject_reason}</p>}
          <p className="ad-mute">{a.summary}</p>
          <div className="ad-tools">
            {!a.external_url && (
              <button type="button" onClick={() => setOpen(open === a.id ? null : a.id)}>
                {open === a.id ? "Hide text" : "Read text"}
              </button>
            )}
            {a.status !== "published" && (
              <button type="button" onClick={() => act(a, "approve")}>
                Approve
              </button>
            )}
            {a.status !== "rejected" && (
              <button type="button" onClick={() => reject(a)}>
                Reject
              </button>
            )}
            {a.status === "published" && (
              <button type="button" onClick={() => act(a, a.featured ? "unfeature" : "feature")}>
                {a.featured ? "Remove from featured" : "Feature"}
              </button>
            )}
            {a.reports > 0 && (
              <button type="button" onClick={() => act(a, "clear_reports")}>
                Clear reports
              </button>
            )}
            <button type="button" className="ad-danger" onClick={() => remove(a)}>
              Delete
            </button>
          </div>
          {open === a.id && <pre className="ad-pre" style={{ whiteSpace: "pre-wrap", marginTop: 10 }}>{a.body}</pre>}
        </article>
      ))}
      {state.data && !state.data.length && <p className="ad-mute">Nothing here.</p>}
    </Page>
  );
}

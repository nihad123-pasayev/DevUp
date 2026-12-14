import { useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";
import { Chips } from "../ui";

const KINDS = [
  ["all", "Everything"],
  ["lesson", "Lesson mistakes"],
  ["vote", "Thumbs down"],
  ["message", "Message reports"],
  ["post", "Post reports"],
  ["comment", "Comment reports"],
  ["feedback", "Feedback"],
  ["resource", "Resource suggestions"],
];
const STATUS = [
  ["new", "New"],
  ["reviewing", "In review"],
  ["done", "Done"],
];

export default function Inbox() {
  const state = useRpc("admin_inbox");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("new");
  const rows = (state.data ?? []).filter(
    (r) => (kind === "all" || r.kind === kind) && r.status === status,
  );

  async function mark(r, next) {
    const res = await runRpc("admin_set_status", { p_kind: r.kind, p_ref: r.ref, p_status: next });
    if (res.ok) state.reload();
  }

  return (
    <Page title="Inbox" text="Reports, feedback and suggestions in one place." state={state}>
      <Chips
        label="Status"
        value={status}
        onChange={setStatus}
        items={STATUS.map(([v, l]) => [v, l, (state.data ?? []).filter((r) => r.status === v).length])}
      />
      <div className="ad-tools">
        <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map(([v, l]) => (
            <option value={v} key={v}>
              {l} ({(state.data ?? []).filter((r) => r.status === status && (v === "all" || r.kind === v)).length})
            </option>
          ))}
        </select>
      </div>
      {rows.map((r) => (
        <article className="ad-card" key={r.kind + r.ref}>
          <h2>{r.title}</h2>
          <p className="ad-pre">{r.body}</p>
          {/^https?:\/\//i.test(r.link ?? "") && (
            <a href={r.link} target="_blank" rel="noreferrer">
              {r.link}
            </a>
          )}
          <p className="ad-mute">
            {r.user_id ? <Link to={`/users/${r.user_id}`}>{r.who || "User"}</Link> : "Deleted user"} ·{" "}
            {when(r.created_at)}
          </p>
          <div className="ad-tools">
            {STATUS.filter(([v]) => v !== r.status).map(([v, l]) => (
              <button type="button" key={v} onClick={() => mark(r, v)}>
                Mark as {l.toLowerCase()}
              </button>
            ))}
          </div>
        </article>
      ))}
      {!rows.length && <p className="ad-mute">Nothing here.</p>}
    </Page>
  );
}

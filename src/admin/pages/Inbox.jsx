import { useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";
import { Chips } from "../ui";
import { callAdmin } from "../actions";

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

function Reply({ row, onSent }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setNote("");
    const { data, error } = await callAdmin(
      { userId: row.user_id, subject: `DevUp: ${row.title}`.slice(0, 150), message: text },
      "admin-send-mail",
    );
    setBusy(false);
    if (error || !data.sent) return setNote(error ?? "The email could not be sent.");
    setText("");
    setOpen(false);
    setNote("Reply sent by email.");
    onSent?.();
  }

  return (
    <>
      {open ? (
        <form className="ad-form" onSubmit={send}>
          <textarea rows={4} required minLength={3} maxLength={5000} aria-label="Reply" placeholder="Your reply (sent to the user by email)" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="ad-tools">
            <button type="submit" className="ad-primary" disabled={busy}>
              {busy ? "Sending..." : "Send reply"}
            </button>
            <button type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="ad-tools">
          <button type="button" onClick={() => setOpen(true)}>
            Reply
          </button>
        </div>
      )}
      {note && <p role="status">{note}</p>}
    </>
  );
}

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
          {r.kind === "resource" && r.status !== "done" && <Link to="/resources">Add it on the Resources page</Link>}
          {r.user_id && <Reply row={r} />}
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

import { Link, useParams } from "react-router-dom";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";

export default function UserPage() {
  const { id } = useParams();
  const state = useRpc("admin_user", { p_id: id });
  const u = state.data;

  async function act(action, value = null) {
    const r = await runRpc("admin_user_action", { p_id: id, p_action: action, p_value: value });
    if (r.ok) state.reload();
  }

  if (!u) return <Page title="User" state={state}><p>User not found.</p></Page>;

  return (
    <Page title={u.full_name || u.username || "No name"} text={u.email} state={state}>
      <div className="ad-tools">
        <Link className="ad-mute" to="/users">
          Back to users
        </Link>
        <Link className="ad-mute" to={`/mails?to=${u.id}`}>
          Send an email
        </Link>
      </div>
      <div className="ad-stats">
        {[
          ["Lessons done", u.completed],
          ["Study minutes", u.minutes],
          ["Coins", u.coins],
          ["Joined", when(u.created_at)],
          ["Last active", when(u.last_active)],
        ].map(([label, value]) => (
          <div className="ad-card ad-stat" key={label}>
            <b>{value}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <section className="ad-card">
        <h2>Progress</h2>
        {u.progress.map((p) => (
          <p key={p.title}>
            {p.title}: <b>{p.done}</b> completed
          </p>
        ))}
        {!u.progress.length && <p className="ad-mute">Nothing completed yet.</p>}
      </section>

      <section className="ad-card">
        <h2>Certificates</h2>
        {u.certificates.map((c) => (
          <p key={c.code}>
            {c.title} · {c.recipient_name} · {c.code} · {when(c.issued_at)}
          </p>
        ))}
        {!u.certificates.length && <p className="ad-mute">No certificates.</p>}
      </section>

      <section className="ad-card">
        <h2>Actions</h2>
        <div className="ad-tools">
          <button
            type="button"
            onClick={() => {
              const name = window.prompt("New name (profile and certificates)", u.full_name ?? "");
              if (name) act("rename", name);
            }}
          >
            Change name
          </button>
          <button
            type="button"
            onClick={() => {
              const n = window.prompt("How many coins?", "50");
              if (n && /^\d+$/.test(n)) act("coins", n);
            }}
          >
            Give coins
          </button>
          <button
            type="button"
            disabled={!u.exam_tries}
            onClick={() => window.confirm("Reset the exam wait for this user?") && act("reset_exam")}
          >
            Reset exam tries
          </button>
          {u.blocked ? (
            <button type="button" onClick={() => act("unblock")}>
              Unblock
            </button>
          ) : (
            <button
              type="button"
              className="ad-danger"
              onClick={() => window.confirm(`Block ${u.email}?`) && act("block")}
            >
              Block
            </button>
          )}
        </div>
        <p className="ad-mute">A blocked user can keep browsing for up to one hour, until the session expires.</p>
      </section>
    </Page>
  );
}

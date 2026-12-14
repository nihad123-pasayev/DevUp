import Page from "../Page";
import { useRpc, when } from "../useRpc";

export default function System() {
  const state = useRpc("admin_system");
  const d = state.data;
  return (
    <Page title="System" text="Problems and the admin action log." state={state}>
      <section className="ad-card">
        <h2>Daily challenge bank</h2>
        {d?.alerts.map((a) => (
          <p key={a.field + a.difficulty}>
            {a.field}, level {a.difficulty}: {a.status}, {a.min_left} left
          </p>
        ))}
        {!d?.alerts.length && <p className="ad-mute">No alerts.</p>}
      </section>
      <section className="ad-card">
        <h2>Failed emails</h2>
        <p>{d?.failed_mails ?? 0}</p>
        <p className="ad-mute">Edge function errors are in the Supabase dashboard, under Logs.</p>
      </section>
      <section className="ad-card">
        <h2>Admin actions</h2>
        {d?.audit.map((a) => (
          <div className="ad-row" key={a.id}>
            <span>
              {a.action.replaceAll("_", " ")}
              <small>{JSON.stringify(a.detail)?.slice(0, 160)}</small>
            </span>
            <span>{when(a.created_at)}</span>
          </div>
        ))}
        {!d?.audit.length && <p className="ad-mute">No actions yet.</p>}
      </section>
    </Page>
  );
}

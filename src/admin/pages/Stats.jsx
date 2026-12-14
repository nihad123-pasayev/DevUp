import Page from "../Page";
import { useRpc } from "../useRpc";

export default function Stats() {
  const state = useRpc("admin_stats");
  const blocks = [
    ["Users by field", state.data?.fields],
    ["Questions answered wrong most often", state.data?.questions],
    ["Lessons opened but not finished", state.data?.stuck],
  ];
  return (
    <Page title="Statistics" state={state}>
      {blocks.map(([title, rows]) => (
        <section className="ad-card" key={title}>
          <h2>{title}</h2>
          {(rows ?? []).map((r) => (
            <div className="ad-row" key={r.name}>
              <span>{r.name}</span>
              <b>{r.n}</b>
            </div>
          ))}
          {!rows?.length && <p className="ad-mute">No data yet.</p>}
        </section>
      ))}
    </Page>
  );
}

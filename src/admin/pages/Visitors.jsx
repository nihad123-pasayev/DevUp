import { Link } from "react-router-dom";
import Page from "../Page";
import { useRpc, when } from "../useRpc";

export default function Visitors() {
  const state = useRpc("admin_visits");
  const d = state.data;
  const numbers = [
    ["Visitors today", d?.today],
    ["Last 7 days", d?.week],
    ["Last 30 days", d?.month],
    ["Guests, last 7 days", d?.guests],
  ];
  const blocks = [
    ["Most opened pages (7 days)", d?.pages],
    ["Where they came from (7 days)", d?.sources],
  ];
  return (
    <Page title="Visitors" text="Everyone who opened the site, signed in or not. Your own admin account is not counted while signed in." state={state}>
      <div className="ad-stats">
        {numbers.map(([label, n]) => (
          <div className="ad-card ad-stat" key={label}>
            <b>{n ?? 0}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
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
      <section className="ad-card">
        <h2>Latest visitors</h2>
        {(d?.recent ?? []).map((v) => (
          <div className="ad-row" key={v.visitor}>
            <span>
              {v.user_id ? <Link to={"/users/" + v.user_id}>{v.name || "User"}</Link> : <b>Guest {v.visitor.slice(0, 4)}</b>}
              <br />
              <small className="ad-mute">
                {[v.device, v.timezone, v.source && "from " + v.source].filter(Boolean).join(" · ")}
                <br />
                {v.paths.join("  ←  ")}
              </small>
            </span>
            <span>
              <small className="ad-mute">
                {when(v.last)}
                <br />
                {v.views} {v.views === 1 ? "page" : "pages"}
              </small>
            </span>
          </div>
        ))}
        {!d?.recent?.length && <p className="ad-mute">No data yet.</p>}
      </section>
    </Page>
  );
}

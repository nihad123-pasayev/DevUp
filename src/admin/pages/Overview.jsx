import { Link } from "react-router-dom";
import { LuActivity, LuArrowRight, LuAward, LuCalendarDays, LuInbox, LuMoon, LuRadio, LuUserPlus, LuUserX, LuUsers } from "react-icons/lu";
import Page from "../Page";
import { useRpc, when } from "../useRpc";
import { FILTERS, nameOf, useAllUsers, useOnline } from "../useAllUsers";
import { Avatar } from "../ui";

function Signups({ users }) {
  const days = [...Array(14)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const key = d.toDateString();
    return {
      key,
      label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      n: users.filter((u) => new Date(u.created_at).toDateString() === key).length,
    };
  });
  const max = Math.max(1, ...days.map((d) => d.n));
  return (
    <section className="ad-card">
      <header className="ad-card-head">
        <h2>New users, last 14 days</h2>
        <b>{days.reduce((s, d) => s + d.n, 0)}</b>
      </header>
      <ol className="ad-bars">
        {days.map((d) => (
          <li key={d.key} title={`${d.label}: ${d.n}`} aria-label={`${d.label}: ${d.n}`}>
            <span style={{ height: `${(d.n / max) * 100}%` }} />
          </li>
        ))}
      </ol>
      <p className="ad-bars-ends">
        <span>{days[0].label}</span>
        <span>{days[13].label}</span>
      </p>
    </section>
  );
}

export default function Overview() {
  const overview = useRpc("admin_overview");
  const inbox = useRpc("admin_inbox");
  const users = useAllUsers();
  const online = useOnline();
  const d = overview.data ?? {};
  const count = (id) => {
    const test = FILTERS.find((f) => f[0] === id)[2];
    return users.loading ? "-" : users.data.filter((u) => test(u, online)).length;
  };
  const list = (id) => `/users?filter=${id}`;

  const main = [
    ["Users", d.users, "/users", LuUsers, "Everyone with an account"],
    ["Online now", count("online"), list("online"), LuRadio, "On the site right now"],
    ["New in inbox", d.inbox, "/inbox", LuInbox, "Reports and feedback to read"],
    ["Certificates", d.certificates, "/certificates", LuAward, "Issued so far"],
  ];
  const groups = [
    ["Joined", LuUserPlus, [["Today", "new_day"], ["This week", "new_week"], ["This month", "new_month"]]],
    ["Active", LuActivity, [["Today", "active_day"], ["This week", "active_week"], ["This month", "active_month"]]],
    ["Away", LuMoon, [["7+ days", "inactive7"], ["30+ days", "inactive30"], ["Blocked", "blocked"]]],
  ];
  const newest = users.data.slice(0, 5);
  const waiting = (inbox.data ?? []).filter((r) => r.status === "new").slice(0, 5);

  return (
    <Page title="Overview" text="What is happening on DevUp right now." state={overview}>
      {d.has_2fa === false && (
        <p className="ad-error">Two-factor authentication is off for this account. Turn it on in Settings on the main site.</p>
      )}
      <div className="ad-kpis">
        {main.map(([label, value, to, Icon, hint]) => (
          <Link className="ad-card ad-kpi" to={to} key={label}>
            <span className="ad-ico">
              <Icon />
            </span>
            <span className="ad-kpi-label">{label}</span>
            <b>{value ?? "-"}</b>
            <span className="ad-mute">{hint}</span>
            <LuArrowRight className="ad-go" aria-hidden="true" />
          </Link>
        ))}
      </div>

      <div className="ad-cols three">
        {groups.map(([title, Icon, rows]) => (
          <section className="ad-card" key={title}>
            <h2>
              <Icon aria-hidden="true" /> {title}
            </h2>
            {rows.map(([label, id]) => (
              <Link className="ad-line" to={list(id)} key={id}>
                <span>{label}</span>
                <b>{count(id)}</b>
                <LuArrowRight aria-hidden="true" />
              </Link>
            ))}
          </section>
        ))}
      </div>

      <Signups users={users.data} />

      <div className="ad-cols">
        <section className="ad-card">
          <header className="ad-card-head">
            <h2>
              <LuCalendarDays aria-hidden="true" /> Newest users
            </h2>
            <Link to="/users">View all</Link>
          </header>
          {newest.map((u) => (
            <Link className="ad-line" to={`/users/${u.id}`} key={u.id}>
              <Avatar name={nameOf(u)} online={online.has(u.id)} />
              <span>
                {nameOf(u)}
                <small>Joined {when(u.created_at)}</small>
              </span>
              <LuArrowRight aria-hidden="true" />
            </Link>
          ))}
        </section>
        <section className="ad-card">
          <header className="ad-card-head">
            <h2>
              <LuInbox aria-hidden="true" /> Waiting for you
            </h2>
            <Link to="/inbox">Open inbox</Link>
          </header>
          {waiting.map((r) => (
            <Link className="ad-line" to="/inbox" key={r.kind + r.ref}>
              <span>
                {r.title}
                <small>{r.body || r.who}</small>
              </span>
              <LuArrowRight aria-hidden="true" />
            </Link>
          ))}
          {!waiting.length && <p className="ad-mute">Nothing new.</p>}
        </section>
      </div>
      <p className="ad-mute">
        <Link to="/left">
          <LuUserX aria-hidden="true" /> Deleted accounts: {d.left ?? "-"}
        </Link>
      </p>
    </Page>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { useRpc } from "../useRpc";
import { getOnline, subscribeOnline } from "../../presence";

export default function Overview() {
  const state = useRpc("admin_overview");
  const [online, setOnline] = useState(() => getOnline().size);
  useEffect(() => subscribeOnline(() => setOnline(getOnline().size)), []);
  const d = state.data ?? {};
  const cards = [
    ["Users", d.users, "/users"],
    ["Online now", online, "/users"],
    ["New today", d.new_day, "/users?filter=new"],
    ["New this week", d.new_week, "/users?filter=new"],
    ["New this month", d.new_month, "/users"],
    ["Active today", d.active_day, "/users"],
    ["Active this week", d.active_week, "/users"],
    ["Active this month", d.active_month, "/users"],
    ["Inactive 7+ days", d.inactive, "/users?filter=inactive7"],
    ["Deleted accounts", d.left, "/left"],
    ["Certificates", d.certificates, "/mails"],
    ["New in inbox", d.inbox, "/inbox"],
  ];
  return (
    <Page title="Overview" text="What is happening on DevUp right now." state={state}>
      {d.has_2fa === false && (
        <p className="ad-error">
          Two-factor authentication is off for this account. Turn it on in Settings on the main site.
        </p>
      )}
      <div className="ad-stats">
        {cards.map(([label, value, to]) => (
          <Link className="ad-card ad-stat" to={to} key={label}>
            <b>{value ?? "-"}</b>
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </Page>
  );
}

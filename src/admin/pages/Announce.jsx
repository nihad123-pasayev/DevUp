import { useCallback, useEffect, useState } from "react";
import Page from "../Page";
import { when } from "../useRpc";
import { callAdmin } from "../actions";
import { useAllUsers } from "../useAllUsers";
import { supabase } from "../../supabaseclient";

const GROUPS = [
  ["all", "Everyone"],
  ["inactive7", "Not active for 7+ days"],
  ["new_week", "Joined this week"],
];
const groupName = (v) => GROUPS.find((g) => g[0] === v)?.[1] ?? String(v ?? "Everyone").replace("field:", "Learning ");

function Banner() {
  const [message, setMessage] = useState("");
  const [active, setActive] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    supabase
      .from("site_banner")
      .select("message, active")
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setNote("The maintenance table is missing. Run the SQL first.");
        setMessage(data?.message ?? "");
        setActive(!!data?.active);
      });
  }, []);

  async function save(next) {
    const { error } = await callAdmin({ action: "banner", message, active: next });
    if (!error) setActive(next);
    setNote(error ?? (next ? "Maintenance mode is on. The whole site is closed." : "Maintenance mode is off."));
  }

  return (
    <form
      className="ad-card ad-form"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      <h2>
        Maintenance mode <span className={"ad-badge" + (active ? " good" : "")}>{active ? "On" : "Off"}</span>
      </h2>
      <input required maxLength={200} aria-label="Maintenance message" placeholder="For example: The site is under maintenance" value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className="ad-tools">
        <button type="submit" className="ad-primary">
          Close the site
        </button>
        <button type="button" disabled={!active} onClick={() => save(false)}>
          Turn off
        </button>
      </div>
      {note && <p role="status">{note}</p>}
    </form>
  );
}

export default function Announce() {
  const users = useAllUsers();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [audience, setAudience] = useState("all");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const fields = [...new Set(users.data.flatMap((u) => u.fields ?? []))].sort();

  const load = useCallback(() => callAdmin({ action: "history" }).then(({ data }) => setHistory(data?.rows ?? [])), []);
  useEffect(() => {
    load();
  }, [load]);

  async function send(e) {
    e.preventDefault();
    if (!window.confirm(`Send this notification to: ${groupName(audience)}?`)) return;
    setBusy(true);
    setNote("");
    const { data, error } = await callAdmin({ action: "announce", title, body, link, audience });
    setBusy(false);
    if (error) return setNote(error);
    setNote(`Sent to ${data.sent}.`);
    setTitle("");
    setBody("");
    setLink("");
    load();
  }

  return (
    <Page title="Announcements" text="Notifications and maintenance mode.">
      <form className="ad-card ad-form" onSubmit={send}>
        <h2>New notification</h2>
        <label>
          Who gets it
          <select value={audience} onChange={(e) => setAudience(e.target.value)}>
            {GROUPS.map(([v, l]) => (
              <option value={v} key={v}>
                {l}
              </option>
            ))}
            {fields.map((f) => (
              <option value={`field:${f}`} key={f}>
                Learning {f}
              </option>
            ))}
          </select>
        </label>
        <input placeholder="Title" aria-label="Title" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea placeholder="Message" aria-label="Message" rows={4} required maxLength={400} value={body} onChange={(e) => setBody(e.target.value)} />
        <input placeholder="Page to open, for example /lessons (optional)" aria-label="Link" value={link} onChange={(e) => setLink(e.target.value)} />
        <button type="submit" className="ad-primary" disabled={busy}>
          {busy ? "Sending..." : "Send"}
        </button>
        {note && <p role="status">{note}</p>}
      </form>

      <Banner />

      <section className="ad-card">
        <h2>Sent before</h2>
        {history.map((h) => (
          <div className="ad-row" key={h.id}>
            <span>
              <b>{h.detail?.title}</b>
              <small>{h.detail?.body}</small>
              <small>
                {groupName(h.detail?.audience)} · {h.detail?.users} people
              </small>
            </span>
            <small>{when(h.created_at)}</small>
          </div>
        ))}
        {!history.length && <p className="ad-mute">Nothing sent yet.</p>}
      </section>
    </Page>
  );
}

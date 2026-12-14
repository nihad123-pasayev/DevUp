import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import Page from "../Page";
import { useRpc, when } from "../useRpc";
import { supabase } from "../../supabaseclient";

export default function Mails() {
  const state = useRpc("admin_mails");
  const [params] = useSearchParams();
  const [userId, setUserId] = useState(params.get("to") ?? "");
  const [search, setSearch] = useState("");
  const found = useRpc("admin_users", { p_search: search, p_filter: "all", p_offset: 0 });
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(e) {
    e.preventDefault();
    const who = userId ? "this user" : "ALL users";
    if (!window.confirm(`Send this email to ${who}?`)) return;
    setBusy(true);
    setResult("");
    const { data, error } = await supabase.functions.invoke("admin-send-mail", {
      body: { userId: userId || null, subject, message },
    });
    setBusy(false);
    if (error) {
      const body = await error.context?.json?.().catch(() => null);
      setResult(body?.error ?? error.message);
      return;
    }
    setResult(`Sent: ${data.sent}, failed: ${data.failed}`);
    setSubject("");
    setMessage("");
    state.reload();
  }

  return (
    <Page title="Mails" text="Sent mails and new messages." state={state}>
      <form className="ad-card ad-form" onSubmit={send}>
        <h2>Write an email</h2>
        <input
          type="search"
          placeholder="Find a user"
          aria-label="Find a user"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Recipient" value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">All users</option>
          {(found.data?.rows ?? []).map((u) => (
            <option value={u.id} key={u.id}>
              {u.full_name || u.username || "No name"} ({u.email})
            </option>
          ))}
        </select>
        <input placeholder="Subject" aria-label="Subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
        <textarea placeholder="Message" aria-label="Message" rows={6} required value={message} onChange={(e) => setMessage(e.target.value)} />
        <button type="submit" className="ad-primary" disabled={busy}>
          {busy ? "Sending..." : "Send email"}
        </button>
        {result && <p role="status">{result}</p>}
      </form>

      <p>
        Incoming mail is read in Gmail:{" "}
        <a href="https://mail.google.com/mail/u/?authuser=devup.team.az@gmail.com" target="_blank" rel="noreferrer">
          team inbox
        </a>
        {" · "}
        <a href="https://mail.google.com/mail/u/?authuser=devup.support.az@gmail.com" target="_blank" rel="noreferrer">
          support inbox
        </a>
      </p>

      <div className="ad-card ad-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>To</th>
              <th>Subject</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(state.data ?? []).map((m, i) => (
              <tr key={i}>
                <td>{when(m.created_at)}</td>
                <td>{m.to_email}</td>
                <td>{m.subject}</td>
                <td title={m.error ?? ""}>{m.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}

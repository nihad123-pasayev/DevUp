import { useState } from "react";
import Page from "../Page";
import { runRpc } from "../useRpc";

export default function Announce() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");

  async function send(e) {
    e.preventDefault();
    if (!window.confirm("Send this notification to every user?")) return;
    const r = await runRpc("admin_announce", { p_title: title, p_body: body, p_link: link || null });
    if (!r.ok) return;
    setNote(`Sent to ${r.data} users.`);
    setTitle("");
    setBody("");
    setLink("");
  }

  return (
    <Page title="Announcements" text="Appears in the notification bell of every user.">
      <form className="ad-card ad-form" onSubmit={send}>
        <input placeholder="Title" aria-label="Title" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea placeholder="Message" aria-label="Message" rows={4} required maxLength={400} value={body} onChange={(e) => setBody(e.target.value)} />
        <input placeholder="Page to open, for example /lessons (optional)" aria-label="Link" value={link} onChange={(e) => setLink(e.target.value)} />
        <button type="submit" className="ad-primary">
          Send to everyone
        </button>
        {note && <p role="status">{note}</p>}
      </form>
    </Page>
  );
}

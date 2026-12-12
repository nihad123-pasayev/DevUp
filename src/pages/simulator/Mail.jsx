import { useState } from "react";
import { supabase } from "../../supabaseclient";
import Countdown from "./Countdown";
import { CATEGORIES, LEVELS, mailTime } from "./mailData";

const FOLDERS = [
  ["inbox", "Inbox"],
  ["starred", "Starred"],
  ["sent", "Sent"],
  ["trash", "Trash"],
];

const inFolder = (m, f) => (f === "starred" ? m.starred && m.folder !== "trash" : m.folder === f);

export default function Mail({ box, selected, onSelect, onOpenTask, onChat }) {
  const [folder, setFolder] = useState("inbox");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const all = box.mails || [];
  const q = query.trim().toLowerCase();
  const list = all.filter(
    (m) => inFolder(m, folder) && (!q || `${m.from_name} ${m.subject} ${m.body}`.toLowerCase().includes(q)),
  );
  const mail = all.find((m) => m.id === selected && inFolder(m, folder)) || null;
  const unread = all.filter((m) => m.folder === "inbox" && !m.is_read).length;

  const openMail = (m) => {
    setDraft(null);
    setNote("");
    onSelect(m.id);
    if (!m.is_read) box.act(m.id, "read");
  };
  const goFolder = (f) => {
    setFolder(f);
    setDraft(null);
    setNote("");
    onSelect(null);
  };
  const reply = (m) =>
    setDraft({
      to: m.folder === "sent" || m.kind === "note" ? (m.folder === "sent" ? m.to_email : m.from_email) : m.from_email,
      subject: m.subject.startsWith("Re: ") ? m.subject : `Re: ${m.subject}`,
      body: "",
    });

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    const { error } = await supabase.rpc("sim_send", { p_to: draft.to.trim(), p_subject: draft.subject, p_body: draft.body });
    setSending(false);
    if (error) return setNote(error.message);
    setDraft(null);
    setNote("Message sent.");
    box.reload();
  };

  const contacts = [...new Map(all.filter((m) => m.folder !== "sent").map((m) => [m.from_email, m.from_name])).entries()];

  return (
    <div className="ml">
      <div className="ml-side">
        <button type="button" className="ml-compose" onClick={() => { setNote(""); setDraft({ to: "", subject: "", body: "" }); }}>
          New mail
        </button>
        {FOLDERS.map(([id, label]) => (
          <button type="button" key={id} className={`ml-folder${folder === id ? " is-on" : ""}`} onClick={() => goFolder(id)}>
            <span>{label}</span>
            {id === "inbox" && unread > 0 && <b>{unread}</b>}
          </button>
        ))}
      </div>

      <div className="ml-list">
        <input className="ml-search" type="search" placeholder="Search mail" aria-label="Search mail" value={query} onChange={(e) => setQuery(e.target.value)} />
        {!box.mails && <p className="ml-empty">{box.error || "Loading..."}</p>}
        {box.mails && !list.length && <p className="ml-empty">{q ? "No mail matches your search." : "Nothing here."}</p>}
        {list.map((m) => (
          <div key={m.id} className={`ml-row${m.id === mail?.id ? " is-on" : ""}${m.is_read ? "" : " is-new"}`}>
            <button type="button" className="ml-open" onClick={() => openMail(m)}>
              <span className="ml-from">{m.folder === "sent" ? `To: ${m.to_email}` : m.from_name}</span>
              <time>{mailTime(m.created_at)}</time>
              <span className="ml-subject">{m.subject}</span>
              <span className="ml-preview">{m.task ? <Countdown mail={m} /> : m.body.replace(/\s+/g, " ").slice(0, 80)}</span>
            </button>
            <button type="button" className={`ml-star${m.starred ? " is-on" : ""}`} aria-label={m.starred ? "Remove star" : "Add star"} onClick={() => box.act(m.id, "star")}>
              {m.starred ? "★" : "☆"}
            </button>
          </div>
        ))}
      </div>

      <div className="ml-read">
        {note && <p className="ml-note" role="status">{note}</p>}
        {draft ? (
          <form className="ml-form" onSubmit={send}>
            <label>
              To
              <input list="ml-contacts" required value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
              <datalist id="ml-contacts">
                {contacts.map(([email, name]) => (
                  <option key={email} value={email}>{name}</option>
                ))}
              </datalist>
            </label>
            <label>
              Subject
              <input maxLength={200} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
            </label>
            <label className="ml-grow">
              Message
              <textarea required maxLength={4000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </label>
            <div className="ml-actions">
              <button type="submit" className="is-primary" disabled={sending}>Send</button>
              <button type="button" onClick={() => setDraft(null)}>Discard</button>
            </div>
          </form>
        ) : mail ? (
          <div className="ml-mail">
            <h3>{mail.subject}</h3>
            <div className="ml-head">
              <span className="ml-av">{mail.from_name[0].toUpperCase()}</span>
              <div>
                <b>{mail.from_name}</b> <small>&lt;{mail.from_email}&gt;</small>
                <small className="ml-to">To: {mail.to_email} &middot; {new Date(mail.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</small>
              </div>
            </div>
            <div className="ml-actions">
              <button type="button" onClick={() => reply(mail)}>Reply</button>
              <button type="button" onClick={() => box.act(mail.id, "unread").then(() => onSelect(null))}>Mark unread</button>
              {mail.folder === "trash" ? (
                <>
                  <button type="button" onClick={() => box.act(mail.id, "restore")}>Restore</button>
                  {(mail.kind === "note" || mail.kind === "solved") && (
                    <button type="button" onClick={() => box.act(mail.id, "delete")}>Delete forever</button>
                  )}
                </>
              ) : (
                <button type="button" onClick={() => box.act(mail.id, "trash")}>Delete</button>
              )}
            </div>
            {mail.task && (
              <div className={`ml-task${mail.solved_at ? " is-done" : ""}`}>
                <div>
                  <b>{mail.task.title}</b>
                  <small>{CATEGORIES[mail.task.category]} &middot; {LEVELS[mail.task.difficulty]}</small>
                  <Countdown mail={mail} full />
                </div>
                <button type="button" className="ml-ask" onClick={() => onChat(mail.id)}>Ask {mail.from_name.split(" ")[0]}</button>
                <button type="button" onClick={() => onOpenTask(mail.id)}>{mail.solved_at ? "View solution" : "Open in Code Editor"}</button>
              </div>
            )}
            <div className="ml-body">{mail.body}</div>
          </div>
        ) : (
          <p className="ml-empty">Select a message to read it.</p>
        )}
      </div>
    </div>
  );
}

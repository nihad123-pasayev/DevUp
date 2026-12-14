import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient.js";
import { chatFileUrl, postImageUrl, prepareChatFile, removeChatFiles, uploadChatFile } from "../../uploads.js";
import { getOnline, subscribeOnline } from "../../presence.js";
import { useT } from "../../i18n/useT";

const EmojiPicker = lazy(() => import("emoji-picker-react"));
import "./Messages.css";
import { cosmeticsFor, useCosmetics } from "../../shop/cosmetics.js";

const PAGE = 40;
const MSG_COLS =
  "id, conversation_id, sender_id, kind, body, attachment_path, attachment_name, attachment_type, attachment_size, created_at, reply_to, edited_at, shared_post_id, forwarded";
const REACTIONS = ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}"];
const EDIT_WINDOW = 48 * 3600 * 1000;
const REPORT_REASONS = ["Spam", "Inappropriate content", "Harassment", "Something else"];

/* ---------- small helpers ---------- */
function Icon({ children, size = 18 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function Avatar({ url, name, size = 44, group = false, online = false }) {
  const initial = (name || "?").trim()[0]?.toUpperCase() || "?";
  return (
    <div className={`mg-avatar${group ? " group" : ""}${online ? " is-online" : ""}`} style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {url ? (
        <img src={url} alt="" />
      ) : group ? (
        <Icon size={size * 0.5}>
          <path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8zM21 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
        </Icon>
      ) : (
        initial
      )}
    </div>
  );
}

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();
const clock = (d) => d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

function listTime(iso) {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(d, now)) return clock(d);
  if (now - d < 6 * 864e5) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function dayLabel(d, t) {
  const now = new Date();
  if (sameDay(d, now)) return t("Today");
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return t("Yesterday");
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

function fileSize(n) {
  if (!n) return "";
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const convName = (c) => (c.kind === "group" ? c.title : c.other_full_name || c.other_username || "Deleted user");
const personName = (p) => p.full_name || p.username;
const friendly = (msg, fallback) => (msg && msg.length < 90 ? msg : fallback);
const URL_RE = /https?:\/\/[^\s<>"']+/g;
const cleanUrl = (u) => u.replace(/[.,;:!?)\]]+$/, "");

/* ---------- Find people (used by new chat, new group, add members) ---------- */
function PersonPicker({ onPick, exclude = [], placeholder, autoFocus = false, meUsername = null }) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [following, setFollowing] = useState([]);

  useEffect(() => {
    if (!meUsername) return;
    let off = false;
    supabase.rpc("get_follow_list", { p_username: meUsername, p_kind: "following" }).then(({ data }) => {
      if (!off) setFollowing(data ?? []);
    });
    return () => {
      off = true;
    };
  }, [meUsername]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc("search_profiles", { p_q: term });
      if (!stale) setResults(data ?? []);
    }, 280);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [q]);

  const searching = q.trim().length >= 2;
  const list = (searching ? results : following).filter((r) => !exclude.includes(r.username));
  const pick = (r) => {
    onPick(r);
    setQ("");
    setResults([]);
  };
  return (
    <div className="mg-picker">
      <input
        type="search"
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setQ(e.target.value)}
        maxLength={40}
      />
      {(searching || following.length > 0) && (
        <>
          {!searching && <p className="mg-muted mg-suggest">{t("People you follow")}</p>}
          <div className="mg-picker-list">
            {list.length === 0 ? (
              <p className="mg-muted">{t("No people found.")}</p>
            ) : (
              list.map((r) => (
                <button key={r.username} type="button" onClick={() => pick(r)}>
                  <Avatar url={r.avatar_url} name={personName(r)} size={34} />
                  <span>
                    <b>{personName(r)}</b>
                    <small>@{r.username}</small>
                  </span>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- New chat / new group ---------- */
function NewChatModal({ mode, meUsername, onClose, onOpen }) {
  const { t } = useT();
  useEscape(onClose);
  const tab = mode;
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function startDirect(p) {
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.rpc("start_direct_chat", { p_username: p.username });
    setBusy(false);
    if (err) setError(err.message);
    else onOpen(data);
  }

  async function createGroup(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.rpc("create_group", {
      p_title: title,
      p_usernames: chosen.map((c) => c.username),
    });
    setBusy(false);
    if (err) setError(err.message);
    else onOpen(data);
  }

  return (
    <div className="mg-modal-bg" onClick={onClose}>
      <div className="mg-modal" role="dialog" aria-modal="true" aria-labelledby="mg-new-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="mg-new-title">{tab === "direct" ? t("New chat") : t("New group")}</h2>
        {tab === "direct" ? (
          <>
            <PersonPicker onPick={startDirect} placeholder={t("Search by name or @username")} autoFocus meUsername={meUsername} />
            <p className="mg-muted">{t("You can message people who follow you back, unless they allow everyone.")}</p>
          </>
        ) : (
          <form onSubmit={createGroup}>
            <label className="mg-field">
              <span>{t("Group name")}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder={t("e.g. Web study group")} />
            </label>
            <div className="mg-field">
              <span>
                {t("Members")} ({chosen.length + 1}/20) <small className="mg-hint-inline">{t("You are included")}</small>
              </span>
              {chosen.length > 0 && (
                <div className="mg-chips">
                  {chosen.map((c) => (
                    <button
                      key={c.username}
                      type="button"
                      onClick={() => setChosen((l) => l.filter((x) => x.username !== c.username))}
                      aria-label={t("Remove") + " " + c.username}
                    >
                      @{c.username} ×
                    </button>
                  ))}
                </div>
              )}
              <PersonPicker
                onPick={(p) => chosen.length < 19 && setChosen((l) => [...l, p])}
                exclude={chosen.map((c) => c.username)}
                placeholder={t("Add people")}
                meUsername={meUsername}
              />
            </div>
            <div className="mg-modal-actions">
              <button type="button" className="mg-btn" onClick={onClose} disabled={busy}>
                {t("Cancel")}
              </button>
              <button type="submit" className="mg-btn primary" disabled={busy || !title.trim() || chosen.length === 0}>
                {busy ? t("Creating...") : t("Create group")}
              </button>
            </div>
          </form>
        )}
        {error && (
          <p className="mg-error" role="alert">
            {error}
          </p>
        )}
        {tab === "direct" && (
          <div className="mg-modal-actions">
            <button type="button" className="mg-btn" onClick={onClose}>
              {t("Close")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Group info ---------- */
function GroupInfoModal({ conv, members, meId, meUsername, onClose, onChanged, onLeft }) {
  const { t } = useT();
  useEscape(onClose);
  const isAdmin = conv.my_role === "admin";
  const [title, setTitle] = useState(conv.title ?? "");
  const [desc, setDesc] = useState(conv.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);

  async function run(fn) {
    setBusy(true);
    setError("");
    const { error: err } = await fn();
    setBusy(false);
    if (err) setError(err.message);
    else onChanged();
    return !err;
  }

  return (
    <div className="mg-modal-bg" onClick={onClose}>
      <div className="mg-modal" role="dialog" aria-modal="true" aria-labelledby="mg-info-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="mg-info-title">{t("Group info")}</h2>

        {isAdmin ? (
          <form
            className="mg-rename"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim() && title.trim() !== conv.title) run(() => supabase.rpc("rename_group", { p_cid: conv.id, p_title: title }));
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} aria-label={t("Group name")} />
            <button type="submit" className="mg-btn" disabled={busy || !title.trim() || title.trim() === conv.title}>
              {t("Rename")}
            </button>
          </form>
        ) : (
          <p className="mg-info-title">{conv.title}</p>
        )}

        {isAdmin ? (
          <form
            className="mg-field"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => supabase.rpc("update_group_settings", { p_cid: conv.id, p_description: desc }));
            }}
          >
            <span>{t("Description")}</span>
            <textarea
              className="mg-desc"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder={t("What is this group about?")}
            />
            <button type="submit" className="mg-btn" disabled={busy || desc.trim() === (conv.description ?? "")}>
              {t("Save description")}
            </button>
          </form>
        ) : (
          conv.description && <p className="mg-muted">{conv.description}</p>
        )}
        {isAdmin && (
          <label className="mg-check">
            <input
              type="checkbox"
              checked={!!conv.admins_only}
              disabled={busy}
              onChange={(e) => run(() => supabase.rpc("update_group_settings", { p_cid: conv.id, p_admins_only: e.target.checked }))}
            />
            <span>{t("Only admins can send messages")}</span>
          </label>
        )}

        <h3 className="mg-sub">
          {t("Members")} ({members.length})
        </h3>
        <ul className="mg-members">
          {members.map((m) => (
            <li key={m.user_id}>
              <Link to={`/u/${m.username}`} onClick={onClose}>
                <Avatar url={m.avatar_url} name={personName(m)} size={36} />
                <span>
                  <b>{personName(m)}</b>
                  <small>@{m.username}</small>
                </span>
              </Link>
              {m.role === "admin" && <em className="mg-badge">{t("Admin")}</em>}
              {isAdmin && m.user_id !== meId && (
                <>
                  <button
                    type="button"
                    className="mg-link"
                    disabled={busy}
                    onClick={() =>
                      run(() =>
                        supabase.rpc("set_member_role", {
                          p_cid: conv.id,
                          p_username: m.username,
                          p_role: m.role === "admin" ? "member" : "admin",
                        }),
                      )
                    }
                  >
                    {m.role === "admin" ? t("Remove admin") : t("Make admin")}
                  </button>
                  <button
                    type="button"
                    className="mg-link danger"
                    disabled={busy}
                    onClick={() => run(() => supabase.rpc("remove_group_member", { p_cid: conv.id, p_username: m.username }))}
                  >
                    {t("Remove")}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>

        {isAdmin && members.length < 20 && (
          <div className="mg-field">
            <span>{t("Add people")}</span>
            <PersonPicker
              exclude={members.map((m) => m.username)}
              meUsername={meUsername}
              placeholder={t("Search by name or @username")}
              onPick={(p) => run(() => supabase.rpc("add_group_members", { p_cid: conv.id, p_usernames: [p.username] }))}
            />
          </div>
        )}

        {error && (
          <p className="mg-error" role="alert">
            {error}
          </p>
        )}

        {confirmLeave ? (
          <div className="mg-confirm">
            <p>{t("Leave this group? You will stop receiving its messages.")}</p>
            <div className="mg-modal-actions">
              <button type="button" className="mg-btn" onClick={() => setConfirmLeave(false)} disabled={busy}>
                {t("Cancel")}
              </button>
              <button
                type="button"
                className="mg-btn danger"
                disabled={busy}
                onClick={async () => (await run(() => supabase.rpc("leave_conversation", { p_cid: conv.id }))) && onLeft()}
              >
                {t("Yes, leave")}
              </button>
            </div>
          </div>
        ) : (
          <div className="mg-modal-actions">
            <button type="button" className="mg-btn danger" onClick={() => setConfirmLeave(true)}>
              {t("Leave group")}
            </button>
            <button type="button" className="mg-btn primary" onClick={onClose}>
              {t("Close")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Report a message ---------- */
function ReportModal({ message, onClose, onDone }) {
  const { t } = useT();
  useEscape(onClose);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    setBusy(true);
    const { error: err } = await supabase.rpc("report_message", { p_mid: message.id, p_reason: reason });
    setBusy(false);
    if (err) setError(t("Could not send the report. Please try again."));
    else onDone();
  }

  return (
    <div className="mg-modal-bg" onClick={onClose}>
      <div className="mg-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{t("Report message")}</h2>
        <label className="mg-field">
          <span>{t("Why are you reporting this message?")}</span>
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(r)}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="mg-error">{error}</p>}
        <div className="mg-modal-actions">
          <button type="button" className="mg-btn" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </button>
          <button type="button" className="mg-btn primary" onClick={send} disabled={busy}>
            {busy ? t("Sending...") : t("Send report")}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Attachment inside a bubble ---------- */
function Attachment({ m }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let off = false;
    chatFileUrl(m.attachment_path, m.attachment_type === "pdf" ? m.attachment_name : undefined).then((u) => {
      if (!off) setUrl(u);
    });
    return () => {
      off = true;
    };
  }, [m.attachment_path, m.attachment_type, m.attachment_name]);

  if (m.attachment_type === "image") {
    return url ? (
      <a className="mg-img" href={url} target="_blank" rel="noopener noreferrer">
        <img src={url} alt={m.attachment_name || "image"} loading="lazy" />
      </a>
    ) : (
      <div className="mg-img mg-skeleton" />
    );
  }
  return (
    <a className="mg-file" href={url || undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!url}>
      <Icon size={22}>
        <path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6" />
      </Icon>
      <span>
        <b>{m.attachment_name || "document.pdf"}</b>
        <small>{fileSize(m.attachment_size)}</small>
      </span>
    </a>
  );
}

/* ---------- Forward a message ---------- */
function ForwardModal({ message, meId, convs, currentId, onClose, onDone }) {
  const { t } = useT();
  useEscape(onClose);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const shown = (convs ?? [])
    .filter((c) => !(c.kind === "group" && c.admins_only && c.my_role !== "admin"))
    .filter((c) => convName(c).toLowerCase().includes(q.trim().toLowerCase()));

  async function forward(c) {
    setBusy(c.id);
    setError("");
    const row = { conversation_id: c.id, sender_id: meId, body: message.body ?? "", forwarded: true };
    if (message.shared_post_id) row.shared_post_id = message.shared_post_id;
    if (message.attachment_path) {
      const ext = message.attachment_path.split(".").pop();
      const dst = `${c.id}/${crypto.randomUUID()}.${ext}`;
      const { error: copyErr } = await supabase.storage.from("chat-files").copy(message.attachment_path, dst);
      if (copyErr) {
        setError(t("Could not copy the file."));
        setBusy("");
        return;
      }
      Object.assign(row, {
        attachment_path: dst,
        attachment_name: message.attachment_name,
        attachment_type: message.attachment_type,
        attachment_size: message.attachment_size,
      });
    }
    const { error: err } = await supabase.from("messages").insert(row);
    if (err) {
      if (row.attachment_path) removeChatFiles([row.attachment_path]);
      setError(friendly(err.message, t("Could not forward the message.")));
      setBusy("");
      return;
    }
    setBusy("");
    onDone(c);
  }

  return (
    <div className="mg-modal-bg" onClick={onClose}>
      <div className="mg-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{t("Forward to...")}</h2>
        <div className="mg-picker">
          <input
            type="search"
            value={q}
            autoFocus
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search conversations")}
            aria-label={t("Search conversations")}
          />
        </div>
        <div className="mg-picker-list mg-forward-list">
          {shown.length === 0 ? (
            <p className="mg-muted">{t("No conversations match your search.")}</p>
          ) : (
            shown.map((c) => (
              <button key={c.id} type="button" disabled={!!busy} onClick={() => forward(c)}>
                <Avatar url={c.kind === "direct" ? c.other_avatar_url : null} name={convName(c)} group={c.kind === "group"} size={34} />
                <span>
                  <b>{convName(c)}</b>
                  <small>{c.id === currentId ? t("This chat") : busy === c.id ? t("Sending...") : ""}</small>
                </span>
              </button>
            ))
          )}
        </div>
        {error && <p className="mg-error">{error}</p>}
        <div className="mg-modal-actions">
          <button type="button" className="mg-btn" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Media, files and links of a conversation ---------- */
function MediaThumb({ m }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let off = false;
    chatFileUrl(m.attachment_path).then((u) => {
      if (!off) setUrl(u);
    });
    return () => {
      off = true;
    };
  }, [m.attachment_path]);
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      <img src={url} alt={m.attachment_name || "image"} loading="lazy" />
    </a>
  ) : (
    <span className="mg-skeleton" />
  );
}

function FileRow({ m }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let off = false;
    chatFileUrl(m.attachment_path, m.attachment_name).then((u) => {
      if (!off) setUrl(u);
    });
    return () => {
      off = true;
    };
  }, [m.attachment_path, m.attachment_name]);
  return (
    <a className="mg-file" href={url || undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!url}>
      <Icon size={22}>
        <path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6" />
      </Icon>
      <span>
        <b>{m.attachment_name || "document.pdf"}</b>
        <small>
          {fileSize(m.attachment_size)} · {listTime(m.created_at)}
        </small>
      </span>
    </a>
  );
}

function MediaModal({ conv, onClose }) {
  const { t } = useT();
  useEscape(onClose);
  const [tab, setTab] = useState("image");
  const [data, setData] = useState({});

  useEffect(() => {
    if (tab in data) return;
    let off = false;
    (async () => {
      let q = supabase
        .from("messages")
        .select("id, sender_id, body, attachment_path, attachment_name, attachment_type, attachment_size, created_at")
        .eq("conversation_id", conv.id)
        .eq("kind", "user")
        .order("created_at", { ascending: false });
      q = tab === "link" ? q.ilike("body", "%http%").limit(150) : q.eq("attachment_type", tab).limit(90);
      const { data: rows } = await q;
      if (!off) setData((d) => ({ ...d, [tab]: rows ?? [] }));
    })();
    return () => {
      off = true;
    };
  }, [tab, data, conv.id]);

  const rows = data[tab];
  const links = useMemo(() => {
    if (tab !== "link" || !rows) return [];
    const out = [];
    for (const m of rows) {
      for (const u of m.body.match(URL_RE) ?? []) out.push({ id: m.id + u, url: cleanUrl(u), at: m.created_at });
    }
    return out;
  }, [tab, rows]);

  return (
    <div className="mg-modal-bg" onClick={onClose}>
      <div className="mg-modal mg-media" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{t("Media, files and links")}</h2>
        <div className="mg-tabs" role="tablist">
          {[
            ["image", t("Photos")],
            ["pdf", t("Files")],
            ["link", t("Links")],
          ].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
        {!rows ? (
          <p className="mg-muted mg-center">{t("Loading...")}</p>
        ) : tab === "image" ? (
          rows.length === 0 ? (
            <p className="mg-muted mg-center">{t("No photos yet.")}</p>
          ) : (
            <div className="mg-grid">
              {rows.map((m) => (
                <MediaThumb key={m.id} m={m} />
              ))}
            </div>
          )
        ) : tab === "pdf" ? (
          rows.length === 0 ? (
            <p className="mg-muted mg-center">{t("No files yet.")}</p>
          ) : (
            <div className="mg-filelist">
              {rows.map((m) => (
                <FileRow key={m.id} m={m} />
              ))}
            </div>
          )
        ) : links.length === 0 ? (
          <p className="mg-muted mg-center">{t("No links yet.")}</p>
        ) : (
          <ul className="mg-links">
            {links.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow">
                  {l.url}
                </a>
                <small>{listTime(l.at)}</small>
              </li>
            ))}
          </ul>
        )}
        <div className="mg-modal-actions">
          <button type="button" className="mg-btn primary" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- A shared profile post inside a bubble ---------- */
function SharedPost({ post }) {
  const { t } = useT();
  if (post === undefined) return <div className="mg-post mg-skeleton" />;
  if (post === null) return <div className="mg-post mg-post-gone">{t("This post is not available.")}</div>;
  return (
    <Link className="mg-post" to={`/u/${post.username}?post=${post.id}`}>
      <img src={postImageUrl(post.thumb_path)} alt="" loading="lazy" />
      <span>
        <b>{post.full_name || post.username}</b>
        <small>{post.caption ? post.caption.slice(0, 90) : t("Shared a post")}</small>
      </span>
    </Link>
  );
}

/* ---------- One open conversation ---------- */
function Thread({ me, conv, convs, blocked, setBlocked, onBack, onChanged, onOpenInfo, membersRef, online }) {
  const { t } = useT();
  const [msgs, setMsgs] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [members, setMembers] = useState([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [typers, setTypers] = useState({});
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [note, setNote] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactions, setReactions] = useState([]);
  const [pickerFor, setPickerFor] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [replyCache, setReplyCache] = useState({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [searchRes, setSearchRes] = useState([]);
  const [jumpTick, setJumpTick] = useState(0);
  const [forwarding, setForwarding] = useState(null);
  const [pinData, setPinData] = useState({ cid: null, msgs: [] }); // pinned messages of one chat, oldest pin first
  const [pinIdx, setPinIdx] = useState(0);
  const pins = pinData.cid === conv.id ? pinData.msgs : [];
  const [mediaOpen, setMediaOpen] = useState(false);
  const [sharedCache, setSharedCache] = useState({});
  const taRef = useRef(null);
  const emojiRef = useRef(null);
  const jumpId = useRef(null);

  const listRef = useRef(null);
  const stick = useRef(true);
  const prevHeight = useRef(null);
  const channel = useRef(null);
  const lastTyping = useRef(0);
  const readTimer = useRef(null);

  const isGroup = conv.kind === "group";
  const partnerId = conv.other_user_id;
  const iBlocked = !isGroup && blocked.has(partnerId);
  const name = convName(conv);

  // bubble colour is the sender's choice, the background is yours
  const ownWorn = useCosmetics();
  const [worn, setWorn] = useState({});
  const senders = [...new Set((msgs || []).map((m) => m.sender_id))].filter((id) => id !== me.id).sort().join();
  useEffect(() => {
    if (senders) cosmeticsFor(senders.split(",")).then(setWorn);
  }, [senders]);

  const memberMap = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m])), [members]);
  const msgIndex = useMemo(() => Object.fromEntries((msgs ?? []).map((x) => [x.id, x])), [msgs]);
  const reactionsByMsg = useMemo(() => {
    const map = {};
    for (const r of reactions) (map[r.message_id] ||= []).push(r);
    return map;
  }, [reactions]);
  const pendingUrl = useMemo(
    () => (pending && pending.type === "image" ? URL.createObjectURL(pending.blob) : ""),
    [pending],
  );
  useEffect(
    () => () => {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
    },
    [pendingUrl],
  );

  const markRead = useCallback(() => {
    supabase.rpc("mark_conversation_read", { p_cid: conv.id }).then(() => {
      window.dispatchEvent(new Event("devup:unread"));
      onChanged();
    });
  }, [conv.id, onChanged]);

  const markReadSoon = useCallback(() => {
    clearTimeout(readTimer.current);
    readTimer.current = setTimeout(markRead, 400);
  }, [markRead]);

  const loadMembers = useCallback(async () => {
    const { data } = await supabase.rpc("get_conversation_members", { p_cid: conv.id });
    setMembers(data ?? []);
    if (membersRef) membersRef.current = data ?? [];
  }, [conv.id, membersRef]);

  const loadReactions = useCallback(async () => {
    const { data } = await supabase
      .from("message_reactions")
      .select("message_id, user_id, emoji")
      .eq("conversation_id", conv.id)
      .limit(2000);
    setReactions(data ?? []);
  }, [conv.id]);

  // First page of messages + members
  useEffect(() => {
    let off = false;
    (async () => {
      const res = await supabase
        .from("messages")
        .select(MSG_COLS)
        .eq("conversation_id", conv.id)
        .order("created_at", { ascending: false })
        .limit(PAGE);
      if (off) return;
      const rows = (res.data ?? []).slice().reverse();
      setMsgs(rows);
      setHasMore((res.data ?? []).length === PAGE);
      await Promise.all([loadMembers(), loadReactions()]);
      if (!off) markRead();
    })();
    return () => {
      off = true;
      clearTimeout(readTimer.current);
    };
  }, [conv.id, loadMembers, loadReactions, markRead]);

  // Pinned messages: load for this chat (refetched when pins change)
  const loadPins = useCallback(async () => {
    const { data: rows } = await supabase
      .from("conversation_pins")
      .select("message_id, pinned_at")
      .eq("conversation_id", conv.id)
      .order("pinned_at", { ascending: true });
    const ids = (rows ?? []).map((r) => r.message_id);
    let list = [];
    if (ids.length) {
      const { data } = await supabase.from("messages").select(MSG_COLS).in("id", ids);
      list = ids.map((id) => (data ?? []).find((x) => x.id === id)).filter(Boolean);
    }
    setPinData({ cid: conv.id, msgs: list });
  }, [conv.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPins();
  }, [loadPins]);

  // Realtime: new/deleted messages, read receipts, typing
  useEffect(() => {
    const ch = supabase
      .channel(`thread-${conv.id}`, { config: { broadcast: { self: false } } })
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conv.id}` },
        ({ new: m }) => {
          setMsgs((prev) => (prev && !prev.some((x) => x.id === m.id) ? [...prev, m] : prev));
          setTypers((p) => {
            const rest = { ...p };
            delete rest[m.sender_id];
            return rest;
          });
          if (m.sender_id !== me.id && document.visibilityState === "visible") markReadSoon();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${conv.id}` },
        ({ new: m }) => setMsgs((prev) => (prev ? prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)) : prev)),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "message_reactions", filter: `conversation_id=eq.${conv.id}` },
        ({ new: r }) =>
          setReactions((l) => [...l.filter((x) => !(x.message_id === r.message_id && x.user_id === r.user_id)), r]),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "message_reactions", filter: `conversation_id=eq.${conv.id}` },
        ({ new: r }) =>
          setReactions((l) => [...l.filter((x) => !(x.message_id === r.message_id && x.user_id === r.user_id)), r]),
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" }, ({ old }) =>
        setReactions((l) => l.filter((x) => !(x.message_id === old.message_id && x.user_id === old.user_id))),
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, ({ old }) => {
        setMsgs((prev) => (prev ? prev.filter((x) => x.id !== old.id) : prev));
      })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${conv.id}` },
        ({ new: row }) => {
          setMembers((prev) => prev.map((m) => (m.user_id === row.user_id ? { ...m, last_read_at: row.last_read_at } : m)));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${conv.id}` },
        () => loadMembers(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversation_pins", filter: `conversation_id=eq.${conv.id}` },
        () => loadPins(),
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "conversation_pins" }, () => loadPins())
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!payload || payload.uid === me.id) return;
        setTypers((p) => ({ ...p, [payload.uid]: { name: payload.name, until: Date.now() + 3500 } }));
      })
      .subscribe();
    channel.current = ch;
    return () => {
      channel.current = null;
      supabase.removeChannel(ch);
    };
  }, [conv.id, me.id, markReadSoon, loadMembers, loadPins]);

  // Expire "typing..." after a few seconds without events
  useEffect(() => {
    const timer = setInterval(() => {
      setTypers((p) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(p).filter(([, v]) => v.until > now));
        return Object.keys(next).length === Object.keys(p).length ? p : next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Messages that are quoted but not in the loaded page
  useEffect(() => {
    if (!msgs) return;
    const have = new Set(msgs.map((x) => x.id));
    const ids = [...new Set(msgs.map((x) => x.reply_to).filter((id) => id && !have.has(id) && !(id in replyCache)))];
    if (ids.length === 0) return;
    let off = false;
    supabase
      .from("messages")
      .select("id, sender_id, body, attachment_type, kind")
      .in("id", ids)
      .then(({ data }) => {
        if (off) return;
        const found = Object.fromEntries((data ?? []).map((x) => [x.id, x]));
        setReplyCache((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, found[id] ?? null])) }));
      });
    return () => {
      off = true;
    };
  }, [msgs, replyCache]);

  // Shared post cards
  useEffect(() => {
    if (!msgs) return;
    const ids = [...new Set(msgs.map((x) => x.shared_post_id).filter((id) => id && !(id in sharedCache)))];
    if (ids.length === 0) return;
    let off = false;
    supabase.rpc("get_shared_posts", { p_ids: ids }).then(({ data }) => {
      if (off) return;
      const found = Object.fromEntries((data ?? []).map((x) => [x.id, x]));
      setSharedCache((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, found[id] ?? null])) }));
    });
    return () => {
      off = true;
    };
  }, [msgs, sharedCache]);

  // Search inside this chat
  useEffect(() => {
    const term = searchQ.trim();
    if (!searchOpen || term.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const pattern = "%" + term.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
      const { data } = await supabase
        .from("messages")
        .select("id, sender_id, body, created_at")
        .eq("conversation_id", conv.id)
        .eq("kind", "user")
        .ilike("body", pattern)
        .order("created_at", { ascending: false })
        .limit(30);
      if (!stale) setSearchRes(data ?? []);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [searchQ, searchOpen, conv.id]);

  // Scroll to a message picked from search or from a quote
  useEffect(() => {
    if (!jumpId.current) return;
    const el = document.getElementById("m-" + jumpId.current);
    if (!el) return;
    jumpId.current = null;
    el.scrollIntoView({ block: "center" });
    el.classList.add("mg-flash");
    setTimeout(() => el.classList.remove("mg-flash"), 1600);
  }, [msgs, jumpTick]);

  // Close the emoji picker on outside click / Escape
  useEffect(() => {
    if (!emojiOpen) return;
    const onDown = (e) => emojiRef.current && !emojiRef.current.contains(e.target) && setEmojiOpen(false);
    const onKey = (e) => e.key === "Escape" && setEmojiOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [emojiOpen]);

  // Read again when the tab becomes visible
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && markReadSoon();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [markReadSoon]);

  // Scroll handling: stay at the bottom unless the user scrolled up
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || !msgs) return;
    if (prevHeight.current !== null) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
      prevHeight.current = null;
    } else if (stick.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [msgs, typers]);

  function onScroll(e) {
    const el = e.currentTarget;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  async function loadEarlier() {
    if (!msgs?.length || loadingMore) return;
    setLoadingMore(true);
    const res = await supabase
      .from("messages")
      .select(MSG_COLS)
      .eq("conversation_id", conv.id)
      .lt("created_at", msgs[0].created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const rows = (res.data ?? []).slice().reverse();
    prevHeight.current = listRef.current?.scrollHeight ?? null;
    setMsgs((p) => [...rows, ...p]);
    setHasMore((res.data ?? []).length === PAGE);
    setLoadingMore(false);
  }

  function onType(e) {
    setText(e.target.value);
    const now = Date.now();
    if (channel.current && now - lastTyping.current > 2500) {
      lastTyping.current = now;
      channel.current.send({ type: "broadcast", event: "typing", payload: { uid: me.id, name: me.name } });
    }
  }

  async function takeFile(file) {
    if (!file) return;
    setError("");
    try {
      setPending(await prepareChatFile(file));
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveEdit() {
    const body = text.trim();
    if (!editing || sending) return;
    if (!body && !editing.attachment_path) return;
    if (body === editing.body) {
      cancelCompose();
      return;
    }
    setSending(true);
    setError("");
    const { data, error: dbError } = await supabase
      .from("messages")
      .update({ body })
      .eq("id", editing.id)
      .select(MSG_COLS)
      .single();
    setSending(false);
    if (dbError) {
      setError(friendly(dbError.message, t("Could not edit the message.")));
      return;
    }
    setMsgs((p) => p.map((x) => (x.id === data.id ? data : x)));
    cancelCompose();
  }

  function cancelCompose() {
    setEditing(null);
    setReplyTo(null);
    setText("");
    setError("");
  }

  async function send(e) {
    e?.preventDefault();
    if (editing) return saveEdit();
    const body = text.trim();
    if ((!body && !pending) || sending || iBlocked) return;
    setSending(true);
    setError("");
    const row = { conversation_id: conv.id, sender_id: me.id, body };
    if (replyTo) row.reply_to = replyTo.id;
    if (pending) {
      try {
        const path = await uploadChatFile(conv.id, pending);
        Object.assign(row, {
          attachment_path: path,
          attachment_name: pending.name.slice(0, 120),
          attachment_type: pending.type,
          attachment_size: pending.blob.size,
        });
      } catch (err) {
        setError(err.message);
        setSending(false);
        return;
      }
    }
    const { data, error: dbError } = await supabase.from("messages").insert(row).select(MSG_COLS).single();
    if (dbError) {
      if (row.attachment_path) removeChatFiles([row.attachment_path]);
      setError(friendly(dbError.message, t("Could not send the message. Please try again.")));
      setSending(false);
      return;
    }
    stick.current = true;
    setMsgs((p) => (p.some((x) => x.id === data.id) ? p : [...p, data]));
    setText("");
    setPending(null);
    setReplyTo(null);
    setSending(false);
    onChanged();
  }

  function startEdit(m) {
    setEditing(m);
    setReplyTo(null);
    setPending(null);
    setText(m.body);
    setError("");
    taRef.current?.focus();
  }

  function startReply(m) {
    setReplyTo(m);
    setEditing(null);
    taRef.current?.focus();
  }

  async function react(m, emoji) {
    setPickerFor(null);
    const mineR = reactions.find((r) => r.message_id === m.id && r.user_id === me.id);
    const without = (l) => l.filter((r) => !(r.message_id === m.id && r.user_id === me.id));
    let err;
    if (mineR && mineR.emoji === emoji) {
      setReactions(without);
      ({ error: err } = await supabase.from("message_reactions").delete().eq("message_id", m.id).eq("user_id", me.id));
    } else {
      setReactions((l) => [...without(l), { message_id: m.id, user_id: me.id, emoji }]);
      ({ error: err } = await supabase
        .from("message_reactions")
        .upsert({ message_id: m.id, conversation_id: conv.id, user_id: me.id, emoji }, { onConflict: "message_id,user_id" }));
    }
    if (err) {
      setError(friendly(err.message, t("Could not react.")));
      loadReactions();
    }
  }

  const canPin = !(isGroup && conv.admins_only && conv.my_role !== "admin");
  const pinnedIds = pins.map((x) => x.id);
  const pinned = pins.length ? pins[pinIdx % pins.length] : null;

  async function togglePin(m) {
    const want = !pinnedIds.includes(m.id);
    if (want && pins.length >= 3) {
      setError(t("You can pin up to 3 messages. Unpin one first."));
      return;
    }
    const { error: err } = await supabase.rpc("set_message_pin", { p_cid: conv.id, p_mid: m.id, p_pin: want });
    if (err) {
      setError(t("Could not pin the message."));
      return;
    }
    loadPins();
  }

  async function jumpTo(id, createdAt) {
    setSearchOpen(false);
    if (!msgIndex[id] && msgs?.length) {
      const { data } = await supabase
        .from("messages")
        .select(MSG_COLS)
        .eq("conversation_id", conv.id)
        .gte("created_at", createdAt)
        .lt("created_at", msgs[0].created_at)
        .order("created_at", { ascending: true })
        .limit(300);
      stick.current = false;
      setMsgs((p) => [...(data ?? []), ...p]);
      setHasMore(true);
    }
    jumpId.current = id;
    setJumpTick((n) => n + 1);
  }

  function onKeyDown(e) {
    if (e.key === "Escape" && (editing || replyTo)) {
      cancelCompose();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  function addEmoji(em) {
    const el = taRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + em + text.slice(end)).slice(0, 2000);
    setText(next);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = Math.min(start + em.length, next.length);
      el.setSelectionRange(pos, pos);
    });
  }

  function onPaste(e) {
    const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
    if (f) {
      e.preventDefault();
      takeFile(f);
    }
  }

  async function deleteMessage(m) {
    const { error: err } = await supabase.from("messages").delete().eq("id", m.id);
    setConfirmDelete(null);
    if (err) {
      setError(t("Could not delete the message."));
      return;
    }
    if (m.attachment_path) removeChatFiles([m.attachment_path]);
    setMsgs((p) => p.filter((x) => x.id !== m.id));
    onChanged();
  }

  async function deleteForMe(m) {
    const { error: err } = await supabase.from("message_hidden").insert({ user_id: me.id, message_id: m.id });
    setConfirmDelete(null);
    if (err && err.code !== "23505") {
      setError(t("Could not delete the message."));
      return;
    }
    setMsgs((p) => p.filter((x) => x.id !== m.id));
    onChanged();
  }

  async function toggleBlock() {
    setMenu(false);
    if (iBlocked) {
      const { error: err } = await supabase.from("user_blocks").delete().eq("blocker_id", me.id).eq("blocked_id", partnerId);
      if (!err)
        setBlocked((s) => {
          const n = new Set(s);
          n.delete(partnerId);
          return n;
        });
    } else {
      const { error: err } = await supabase.from("user_blocks").insert({ blocker_id: me.id, blocked_id: partnerId });
      if (!err) setBlocked((s) => new Set(s).add(partnerId));
    }
  }

  // "Seen" under my last message
  const lastMine = msgs ? [...msgs].reverse().find((m) => m.sender_id === me.id && m.kind === "user") : null;
  const seenBy = lastMine
    ? members.filter((m) => m.user_id !== me.id && new Date(m.last_read_at) >= new Date(lastMine.created_at))
    : [];
  const typing = Object.values(typers);

  let seenText = "";
  if (lastMine) {
    if (!isGroup) seenText = seenBy.length ? t("Seen") : t("Sent");
    else seenText = seenBy.length ? t("Seen by {n}", { n: seenBy.length }) : t("Sent");
  }

  const actorName = (id) => {
    const m = memberMap[id];
    return m ? personName(m) : t("Someone");
  };

  return (
    <section className="mg-thread" aria-label={name}>
      <header className="mg-thread-head">
        <button type="button" className="mg-icon-btn mg-back" onClick={onBack} aria-label={t("Back")}>
          <Icon>
            <path d="M15 18l-6-6 6-6" />
          </Icon>
        </button>
        {isGroup ? (
          <button type="button" className="mg-head-id" onClick={onOpenInfo}>
            <Avatar name={name} group size={40} />
            <span>
              <b>{name}</b>
              <small>{t("{n} members", { n: conv.member_count })}</small>
            </span>
          </button>
        ) : (
          <Link className="mg-head-id" to={`/u/${conv.other_username}`}>
            <Avatar url={conv.other_avatar_url} name={name} size={40} online={online.has(partnerId)} />
            <span>
              <b>{name}</b>
              <small>{online.has(partnerId) ? t("Online") : "@" + conv.other_username}</small>
            </span>
          </Link>
        )}
        <div className="mg-head-actions">
          <button type="button" className="mg-icon-btn" onClick={() => setMediaOpen(true)} aria-label={t("Media, files and links")} title={t("Media, files and links")}>
            <Icon>
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </Icon>
          </button>
          <button
            type="button"
            className="mg-icon-btn"
            onClick={() => {
              setSearchOpen((v) => !v);
              setSearchQ("");
              setSearchRes([]);
            }}
            aria-label={t("Search in chat")}
            aria-expanded={searchOpen}
          >
            <Icon>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </Icon>
          </button>
          {isGroup ? (
            <button type="button" className="mg-icon-btn" onClick={onOpenInfo} aria-label={t("Group info")}>
              <Icon>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8h.01M11 12h1v5h1" />
              </Icon>
            </button>
          ) : (
            <div className="mg-menu-wrap">
              <button type="button" className="mg-icon-btn" onClick={() => setMenu((v) => !v)} aria-label={t("More")} aria-expanded={menu}>
                <Icon>
                  <circle cx="12" cy="5" r="1" />
                  <circle cx="12" cy="12" r="1" />
                  <circle cx="12" cy="19" r="1" />
                </Icon>
              </button>
              {menu && (
                <div className="mg-menu" onMouseLeave={() => setMenu(false)}>
                  <Link to={`/u/${conv.other_username}`}>{t("View profile")}</Link>
                  <button type="button" onClick={toggleBlock}>
                    {iBlocked ? t("Unblock user") : t("Block user")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {pinned && (
        <div className="mg-pinned">
          <button
            type="button"
            className="mg-pinned-main"
            onClick={() => {
              jumpTo(pinned.id, pinned.created_at);
              setPinIdx((n) => n + 1);
            }}
          >
            <small>
              {t("Pinned message")}
              {pins.length > 1 ? ` ${(pinIdx % pins.length) + 1}/${pins.length}` : ""} ·{" "}
              {pinned.sender_id === me.id ? t("You") : actorName(pinned.sender_id)}
            </small>
            <span>
              {pinned.body || (pinned.shared_post_id ? t("Shared a post") : t("Attachment"))}
            </span>
          </button>
          {canPin && (
            <button type="button" className="mg-pinned-x" onClick={() => togglePin(pinned)} aria-label={t("Unpin")} title={t("Unpin")}>
              ×
            </button>
          )}
        </div>
      )}

      {searchOpen && (
        <div className="mg-search">
          <input
            autoFocus
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder={t("Search messages")}
            aria-label={t("Search messages")}
            maxLength={60}
          />
          {searchQ.trim().length >= 2 && (
            <div className="mg-search-list">
              {searchRes.length === 0 ? (
                <p className="mg-muted">{t("No messages found.")}</p>
              ) : (
                searchRes.map((r) => (
                  <button key={r.id} type="button" onClick={() => jumpTo(r.id, r.created_at)}>
                    <b>{r.sender_id === me.id ? t("You") : actorName(r.sender_id)}</b>
                    <span>{r.body}</span>
                    <time>{listTime(r.created_at)}</time>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className={"mg-scroll " + (ownWorn.chatbg || "")} ref={listRef} onScroll={onScroll}>
        {msgs === null ? (
          <p className="mg-muted mg-center">{t("Loading messages...")}</p>
        ) : (
          <>
            {hasMore && (
              <button type="button" className="mg-more" onClick={loadEarlier} disabled={loadingMore}>
                {loadingMore ? t("Loading...") : t("Load earlier messages")}
              </button>
            )}
            {msgs.length === 0 && <p className="mg-muted mg-center">{t("No messages yet. Say hello!")}</p>}
            {msgs.map((m, i) => {
              const d = new Date(m.created_at);
              const prev = msgs[i - 1];
              const newDay = !prev || !sameDay(new Date(prev.created_at), d);
              const mine = m.sender_id === me.id;
              const showName = isGroup && !mine && (newDay || prev.sender_id !== m.sender_id || prev.kind === "system");
              return (
                <div key={m.id} id={`m-${m.id}`}>
                  {newDay && <div className="mg-day">{dayLabel(d, t)}</div>}
                  {m.kind === "system" ? (
                    <p className="mg-system">
                      {actorName(m.sender_id)} {m.body}
                    </p>
                  ) : (
                    <div className={`mg-row${mine ? " mine" : ""}`}>
                      <div className="mg-col">
                        {showName && <span className="mg-sender">{actorName(m.sender_id)}</span>}
                        <div className={"mg-bubble " + ((mine ? ownWorn : worn[m.sender_id])?.bubble || "")}>
                          {m.forwarded && <span className="mg-fwd">{t("Forwarded")}</span>}
                          {m.reply_to && (
                            <button type="button" className="mg-quote" onClick={() => msgIndex[m.reply_to] && jumpTo(m.reply_to, m.created_at)}>
                              {(() => {
                                const target = msgIndex[m.reply_to] ?? replyCache[m.reply_to];
                                if (target === undefined) return <span>...</span>;
                                if (target === null) return <span>{t("Message unavailable")}</span>;
                                return (
                                  <>
                                    <b>{target.sender_id === me.id ? t("You") : actorName(target.sender_id)}</b>
                                    <span>
                                      {target.body
                                        ? target.body.slice(0, 80)
                                        : target.attachment_type === "image"
                                          ? t("Photo")
                                          : t("File")}
                                    </span>
                                  </>
                                );
                              })()}
                            </button>
                          )}
                          {m.shared_post_id && <SharedPost post={sharedCache[m.shared_post_id]} />}
                          {m.attachment_path && <Attachment m={m} />}
                          {m.body && <p>{m.body}</p>}
                          <time dateTime={m.created_at}>
                            {m.edited_at && <em>{t("edited")} </em>}
                            {clock(d)}
                          </time>
                        </div>
                        {(reactionsByMsg[m.id] ?? []).length > 0 && (
                          <div className="mg-reacts">
                            {REACTIONS.map((em) => {
                              const list = (reactionsByMsg[m.id] ?? []).filter((r) => r.emoji === em);
                              if (list.length === 0) return null;
                              const mineR = list.some((r) => r.user_id === me.id);
                              return (
                                <button
                                  key={em}
                                  type="button"
                                  className={mineR ? "on" : ""}
                                  onClick={() => react(m, em)}
                                  title={list.map((r) => (r.user_id === me.id ? t("You") : actorName(r.user_id))).join(", ")}
                                >
                                  {em} {list.length}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {(
                          <span className="mg-msg-actions">
                            <span className="mg-react-wrap">
                              <button type="button" onClick={() => setPickerFor(pickerFor === m.id ? null : m.id)}>
                                {t("React")}
                              </button>
                              {pickerFor === m.id && (
                                <span className="mg-react-pop" >
                                  {REACTIONS.map((em) => (
                                    <button key={em} type="button" onClick={() => react(m, em)} aria-label={em}>
                                      {em}
                                    </button>
                                  ))}
                                </span>
                              )}
                            </span>
                            <button type="button" onClick={() => startReply(m)}>
                              {t("Reply")}
                            </button>
                            {mine && Date.now() - d.getTime() < EDIT_WINDOW && (m.body || m.attachment_path) && (
                              <button type="button" onClick={() => startEdit(m)}>
                                {t("Edit")}
                              </button>
                            )}
                            <button type="button" onClick={() => setForwarding(m)}>
                              {t("Forward")}
                            </button>
                            {canPin && (
                              <button type="button" onClick={() => togglePin(m)}>
                                {pinnedIds.includes(m.id) ? t("Unpin") : t("Pin")}
                              </button>
                            )}
                            {!mine && (
                              <button type="button" onClick={() => setReporting(m)}>
                                {t("Report")}
                              </button>
                            )}
                            <button type="button" onClick={() => setConfirmDelete(m.id)}>
                              {t("Delete")}
                            </button>
                          </span>
                        )}
                        {lastMine && m.id === lastMine.id && <span className="mg-seen">{seenText}</span>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {typing.length > 0 && (
              <p className="mg-typing" aria-live="polite">
                <span className="mg-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {typing.length === 1 ? t("{name} is typing...", { name: typing[0].name }) : t("Several people are typing...")}
              </p>
            )}
          </>
        )}
      </div>

      {note && <p className="mg-note">{note}</p>}

      {isGroup && conv.admins_only && conv.my_role !== "admin" ? (
        <div className="mg-blocked">
          <span>{t("Only admins can send messages in this group.")}</span>
        </div>
      ) : iBlocked ? (
        <div className="mg-blocked">
          <span>{t("You blocked this user.")}</span>
          <button type="button" className="mg-btn" onClick={toggleBlock}>
            {t("Unblock")}
          </button>
        </div>
      ) : (
        <form className="mg-composer" onSubmit={send}>
          {pending && (
            <div className="mg-pending">
              {pending.type === "image" ? <img src={pendingUrl} alt="" /> : <Icon size={22}><path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6" /></Icon>}
              <span>
                <b>{pending.name}</b>
                <small>{fileSize(pending.blob.size)}</small>
              </span>
              <button type="button" onClick={() => setPending(null)} aria-label={t("Remove attachment")}>
                ×
              </button>
            </div>
          )}
          {(replyTo || editing) && (
            <div className="mg-pending mg-replybar">
              <span>
                <b>
                  {editing
                    ? t("Editing message")
                    : t("Replying to {name}", { name: replyTo.sender_id === me.id ? t("yourself") : actorName(replyTo.sender_id) })}
                </b>
                <small>{(editing ?? replyTo).body?.slice(0, 80) || (replyTo?.attachment_type === "image" ? t("Photo") : t("File"))}</small>
              </span>
              <button type="button" onClick={cancelCompose} aria-label={t("Cancel")}>
                ×
              </button>
            </div>
          )}
          {error && (
            <p className="mg-error" role="alert">
              {error}
            </p>
          )}
          <div className="mg-composer-row">
            <label className="mg-icon-btn mg-attach" aria-label={t("Attach a file")}>
              <Icon>
                <path d="M21 11.5l-8.6 8.6a5 5 0 01-7.1-7.1l9-9a3.3 3.3 0 014.7 4.7l-9 9a1.7 1.7 0 01-2.4-2.4l8.3-8.3" />
              </Icon>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                hidden
                onChange={(e) => {
                  takeFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <div className="mg-emoji-wrap" ref={emojiRef}>
              <button
                type="button"
                className="mg-icon-btn"
                onClick={() => setEmojiOpen((v) => !v)}
                aria-label={t("Emoji")}
                aria-expanded={emojiOpen}
              >
                <Icon>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
                </Icon>
              </button>
              {emojiOpen && (
                <div className="mg-emoji">
                  <Suspense fallback={<p className="mg-muted mg-center">{t("Loading...")}</p>}>
                    <EmojiPicker
                      onEmojiClick={(d) => addEmoji(d.emoji)}
                      width={320}
                      height={380}
                      lazyLoadEmojis
                      previewConfig={{ showPreview: false }}
                      searchPlaceHolder={t("Search emoji")}
                    />
                  </Suspense>
                </div>
              )}
            </div>
            <textarea
              ref={taRef}
              value={text}
              onChange={onType}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              rows={Math.min(5, Math.max(1, text.split("\n").length))}
              maxLength={2000}
              placeholder={t("Write a message...")}
              aria-label={t("Write a message...")}
            />
            <button type="submit" className="mg-send" disabled={sending || (!text.trim() && !pending)} aria-label={t("Send")}>
              <Icon>
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
              </Icon>
            </button>
          </div>
        </form>
      )}

      {mediaOpen && <MediaModal conv={conv} onClose={() => setMediaOpen(false)} />}
      {confirmDelete && (() => {
        const dm = msgs.find((x) => x.id === confirmDelete);
        if (!dm) return null;
        return (
          <div className="mg-modal-bg" onClick={() => setConfirmDelete(null)}>
            <div className="mg-modal mg-del-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <h3>{t("Delete message?")}</h3>
              <p className="mg-del-text">
                {dm.sender_id === me.id
                  ? t("Delete it only for you, or for everyone in this chat.")
                  : t("It will be removed only from your view.")}
              </p>
              <div className="mg-del-actions">
                <button type="button" className="mg-btn danger" onClick={() => deleteForMe(dm)}>
                  {t("Delete for me")}
                </button>
                {dm.sender_id === me.id && (
                  <button type="button" className="mg-btn danger" onClick={() => deleteMessage(dm)}>
                    {t("Delete for everyone")}
                  </button>
                )}
                <button type="button" className="mg-btn" onClick={() => setConfirmDelete(null)}>
                  {t("Cancel")}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {forwarding && (
        <ForwardModal
          message={forwarding}
          meId={me.id}
          convs={convs}
          currentId={conv.id}
          onClose={() => setForwarding(null)}
          onDone={(c) => {
            setForwarding(null);
            setNote(t("Forwarded."));
            setTimeout(() => setNote(""), 3000);
            if (c.id === conv.id) onChanged();
          }}
        />
      )}
      {reporting && (
        <ReportModal
          message={reporting}
          onClose={() => setReporting(null)}
          onDone={() => {
            setReporting(null);
            setNote(t("Thanks. We will review this message."));
            setTimeout(() => setNote(""), 4000);
          }}
        />
      )}
    </section>
  );
}

/* ---------- Page ---------- */
export default function Messages() {
  const { t } = useT();
  const online = useSyncExternalStore(subscribeOnline, getOnline);
  const [params, setParams] = useSearchParams();
  const activeId = params.get("c");
  const toParam = params.get("to");

  const [me, setMe] = useState(null); // { id, username, name }
  const [convs, setConvs] = useState(null);
  const [blocked, setBlocked] = useState(() => new Set());
  const [filter, setFilter] = useState("");
  const [modal, setModal] = useState(null); // "new" | "info"
  const [banner, setBanner] = useState("");
  const [infoMembers, setInfoMembers] = useState([]);
  const [showArchived, setShowArchived] = useState(false);
  const [menuFor, setMenuFor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const membersRef = useRef([]);
  const reloadTimer = useRef(null);

  const loadConvs = useCallback(async () => {
    const { data, error } = await supabase.rpc("list_conversations");
    if (!error) setConvs(data ?? []);
  }, []);

  const reloadSoon = useCallback(() => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(loadConvs, 250);
  }, [loadConvs]);

  // Who am I + my conversations + my blocks
  useEffect(() => {
    let off = false;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) return;
      const [{ data: prof }, { data: blocks }] = await Promise.all([
        supabase.from("profiles").select("username, full_name").eq("id", uid).maybeSingle(),
        supabase.from("user_blocks").select("blocked_id").eq("blocker_id", uid),
      ]);
      if (off) return;
      setBlocked(new Set((blocks ?? []).map((b) => b.blocked_id)));
      setMe({
        id: uid,
        username: prof?.username ?? null,
        name: (prof?.full_name || prof?.username || "Someone").split(" ")[0],
      });
      loadConvs();
    })();
    return () => {
      off = true;
      clearTimeout(reloadTimer.current);
    };
  }, [loadConvs]);

  // Inbox realtime: any new message / membership change refreshes the list
  useEffect(() => {
    if (!me) return;
    const ch = supabase
      .channel(`inbox-${me.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, reloadSoon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversation_members" }, reloadSoon)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "conversation_members" }, reloadSoon)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [me, reloadSoon]);

  // /messages?to=username (from a profile): open or create the chat
  useEffect(() => {
    if (!me || !toParam) return;
    let off = false;
    (async () => {
      const { data, error } = await supabase.rpc("start_direct_chat", { p_username: toParam });
      if (off) return;
      if (error) setBanner(error.message);
      await loadConvs();
      setParams(error ? {} : { c: data }, { replace: true });
    })();
    return () => {
      off = true;
    };
  }, [me, toParam, loadConvs, setParams]);

  const open = useCallback(
    (id) => {
      setModal(null);
      setBanner("");
      loadConvs();
      setParams(id ? { c: id } : {});
    },
    [loadConvs, setParams],
  );

  const active = convs?.find((c) => c.id === activeId) ?? null;
  const archivedCount = (convs ?? []).filter((c) => c.archived && c.last_kind !== null).length;
  const shown = (convs ?? []).filter(
    (c) =>
      (c.last_kind !== null || c.id === activeId) &&
      (showArchived ? c.archived : !c.archived) &&
      (!filter.trim() || convName(c).toLowerCase().includes(filter.trim().toLowerCase())),
  );

  function preview(c) {
    let s;
    if (c.last_kind === "system") s = c.last_body;
    else if (c.last_has_post && !c.last_body) s = t("Shared a post");
    else if (c.last_has_attachment && !c.last_body) s = t("Sent a file");
    else s = c.last_body || "";
    if (c.last_kind === "user" && me && c.last_sender_id === me.id) s = t("You") + ": " + s;
    return s;
  }

  async function setPrefs(c, patch) {
    setMenuFor(null);
    await supabase.rpc("set_conversation_prefs", {
      p_cid: c.id,
      p_muted: patch.muted ?? null,
      p_archived: patch.archived ?? null,
    });
    await loadConvs();
    window.dispatchEvent(new Event("devup:unread"));
  }

  async function deleteChat(c) {
    await supabase.rpc("clear_conversation", { p_cid: c.id });
    setDeleting(null);
    if (activeId === c.id) setParams({});
    await loadConvs();
    window.dispatchEvent(new Event("devup:unread"));
  }

  async function openInfo() {
    setInfoMembers(membersRef.current);
    setModal("info");
  }

  return (
    <Sidebar>
      <div className={`mg-app${active ? " has-active" : ""}`}>
        <aside className="mg-list" aria-label={t("Conversations")}>
          <div className="mg-list-head">
            <h1>{t("Messages")}</h1>
            <div className="mg-head-btns">
              <button type="button" className="mg-icon-btn mg-solid" onClick={() => setModal("direct")} title={t("New chat")} aria-label={t("New chat")}>
                <Icon>
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
                </Icon>
              </button>
              <button type="button" className="mg-icon-btn mg-solid" onClick={() => setModal("group")} title={t("New group")} aria-label={t("New group")}>
                <Icon>
                  <path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8zM19 8v6M22 11h-6" />
                </Icon>
              </button>
            </div>
          </div>

          {me && !me.username && (
            <p className="mg-hint">
              {t("Choose a username in Settings so people can find you.")} <Link to="/settings">{t("Open Settings")}</Link>
            </p>
          )}
          {banner && (
            <p className="mg-banner" role="alert">
              {banner}
              <button type="button" onClick={() => setBanner("")} aria-label={t("Dismiss")}>
                ×
              </button>
            </p>
          )}

          <div className="mg-filter">
            <Icon size={16}>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </Icon>
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t("Search conversations")}
              aria-label={t("Search conversations")}
            />
          </div>

          {(archivedCount > 0 || showArchived) && (
            <button type="button" className="mg-archived-toggle" onClick={() => setShowArchived((v) => !v)}>
              {showArchived ? t("Back to chats") : t("Archived") + " (" + archivedCount + ")"}
            </button>
          )}
          <div className="mg-items">
            {convs === null ? (
              <p className="mg-muted mg-center">{t("Loading...")}</p>
            ) : shown.length === 0 ? (
              <div className="mg-empty-list">
                <p>{convs.length === 0 ? t("No conversations yet.") : t("No conversations match your search.")}</p>
                {convs.length === 0 && (
                  <button type="button" className="mg-btn primary" onClick={() => setModal("direct")}>
                    {t("Start a conversation")}
                  </button>
                )}
              </div>
            ) : (
              shown.map((c) => (
                <div key={c.id} className={`mg-item${c.id === activeId ? " on" : ""}`}>
                  <button type="button" className="mg-item-btn" onClick={() => open(c.id)}>
                    <Avatar url={c.kind === "direct" ? c.other_avatar_url : null} name={convName(c)} group={c.kind === "group"} online={c.kind === "direct" && online.has(c.other_user_id)} />
                    <span className="mg-item-main">
                      <span className="mg-item-top">
                        <b>
                          {convName(c)}
                          {c.muted && (
                            <span className="mg-muted-ico" title={t("Muted")} aria-label={t("Muted")}>
                              {" "}
                              🔕
                            </span>
                          )}
                        </b>
                        <time dateTime={c.last_message_at}>{listTime(c.last_message_at)}</time>
                      </span>
                      <span className="mg-item-bottom">
                        <span className={`mg-preview${c.unread ? " unread" : ""}`}>{preview(c)}</span>
                        {c.unread > 0 && <em className={`mg-count${c.muted ? " muted" : ""}`}>{c.unread > 99 ? "99+" : c.unread}</em>}
                      </span>
                    </span>
                  </button>
                  <div className="mg-item-menu">
                    <button
                      type="button"
                      className="mg-icon-btn"
                      aria-label={t("More")}
                      aria-expanded={menuFor === c.id}
                      onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}
                    >
                      <Icon>
                        <circle cx="12" cy="5" r="1" />
                        <circle cx="12" cy="12" r="1" />
                        <circle cx="12" cy="19" r="1" />
                      </Icon>
                    </button>
                    {menuFor === c.id && (
                      <div className="mg-menu">
                        <button type="button" onClick={() => setPrefs(c, { muted: !c.muted })}>
                          {c.muted ? t("Unmute") : t("Mute")}
                        </button>
                        <button type="button" onClick={() => setPrefs(c, { archived: !c.archived })}>
                          {c.archived ? t("Unarchive") : t("Archive")}
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => {
                            setMenuFor(null);
                            setDeleting(c);
                          }}
                        >
                          {c.kind === "group" ? t("Clear chat") : t("Delete chat")}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {active && me ? (
          <Thread
            key={active.id}
            me={me}
            conv={active}
            convs={convs}
            blocked={blocked}
            setBlocked={setBlocked}
            membersRef={membersRef}
            online={online}
            onBack={() => open(null)}
            onChanged={reloadSoon}
            onOpenInfo={openInfo}
          />
        ) : (
          <section className="mg-thread mg-placeholder">
            <Icon size={44}>
              <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" />
            </Icon>
            <h2>{t("Your messages")}</h2>
            <p>{t("Pick a conversation or start a new one.")}</p>
            <button type="button" className="mg-btn primary" onClick={() => setModal("direct")}>
              {t("New chat")}
            </button>
          </section>
        )}
      </div>

      {deleting && (
        <div className="mg-modal-bg" onClick={() => setDeleting(null)}>
          <div className="mg-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>{deleting.kind === "group" ? t("Clear this chat?") : t("Delete this chat?")}</h2>
            <p className="mg-muted">
              {t("The messages are removed for you only. The other people keep their copy. New messages will show up again.")}
            </p>
            <div className="mg-modal-actions">
              <button type="button" className="mg-btn" onClick={() => setDeleting(null)}>
                {t("Cancel")}
              </button>
              <button type="button" className="mg-btn danger" onClick={() => deleteChat(deleting)}>
                {deleting.kind === "group" ? t("Clear chat") : t("Delete chat")}
              </button>
            </div>
          </div>
        </div>
      )}
      {(modal === "direct" || modal === "group") && (
        <NewChatModal mode={modal} meUsername={me?.username ?? null} onClose={() => setModal(null)} onOpen={open} />
      )}
      {modal === "info" && active && me && (
        <GroupInfoModal
          conv={active}
          members={infoMembers}
          meId={me.id}
          meUsername={me.username}
          onClose={() => setModal(null)}
          onChanged={() => {
            reloadSoon();
            supabase.rpc("get_conversation_members", { p_cid: active.id }).then(({ data }) => {
              membersRef.current = data ?? [];
              setInfoMembers(data ?? []);
            });
          }}
          onLeft={() => open(null)}
        />
      )}
    </Sidebar>
  );
}

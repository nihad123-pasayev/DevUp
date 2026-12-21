import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Skeleton, { SkeletonList } from "../../motion/Skeleton.jsx";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Badge from "../../shop/Badge.jsx";
import Name from "../../shop/Name.jsx";
import GiftModal from "../../shop/GiftModal.jsx";
import { cosmeticsFor, useCosmetics } from "../../shop/cosmetics.js";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient.js";
import { postImageUrl, removePostImages, uploadPostImage } from "../../uploads.js";
import { useT } from "../../i18n/useT";
import ExpandText from "./ExpandText.jsx";
import ProfileSettings from "./ProfileSettings.jsx";
import "./Profile.css";

const MAX_PICK_BYTES = 15 * 1024 * 1024;
const REPORT_REASONS = ["Spam", "Inappropriate content", "Harassment", "Something else"];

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

function Avatar({ url, name, size = 112 }) {
  const initial = (name || "?").trim()[0]?.toUpperCase() || "?";
  return (
    <div className="pf-avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {url ? <img src={url} alt="" /> : initial}
    </div>
  );
}

const MENTION_RE = /(@[A-Za-z0-9_]{3,30})/g;
function renderBody(body, onNavigate) {
  return body.split(MENTION_RE).map((part, i) =>
    i % 2 === 1 ? (
      <Link key={i} className="pf-mention" to={`/u/${part.slice(1).toLowerCase()}`} onClick={onNavigate}>
        {part}
      </Link>
    ) : (
      part
    ),
  );
}

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

/* ---------- Find people ---------- */
function PeopleSearch() {
  const { t } = useT();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);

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

  useEffect(() => {
    const onDown = (e) => {
      if (wrap.current && !wrap.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function go(username) {
    setOpen(false);
    setQ("");
    setResults([]);
    navigate(`/u/${username}`);
  }

  return (
    <div className="pf-search" ref={wrap}>
      <Icon size={16}>
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </Icon>
      <input
        type="search"
        value={q}
        placeholder={t("Find people by name or @username")}
        aria-label={t("Find people")}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        maxLength={40}
      />
      {open && q.trim().length >= 2 && (
        <div className="pf-search-menu" role="listbox">
          {results.length === 0 ? (
            <p className="pf-search-empty">{t("No people found.")}</p>
          ) : (
            results.map((r) => (
              <button key={r.username} type="button" role="option" onClick={() => go(r.username)}>
                <Avatar url={r.avatar_url} name={r.full_name || r.username} size={34} />
                <span>
                  <b>{r.full_name || r.username}</b>
                  <small>@{r.username}</small>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- New post ---------- */
export function PostComposer({ userId, onClose, onCreated }) {
  const { t } = useT();
  useEscape(onClose);
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) {
      setError(t("Only PNG, JPG and WebP images are allowed."));
      return;
    }
    if (f.size > MAX_PICK_BYTES) {
      setError(t("Choose an image under 15 MB."));
      return;
    }
    setError("");
    setFile(f);
  }

  async function submit(e) {
    e.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError("");
    const id = crypto.randomUUID();
    let paths;
    try {
      paths = await uploadPostImage(userId, id, file);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    const { data, error: dbError } = await supabase
      .from("profile_posts")
      .insert({
        id,
        user_id: userId,
        caption: caption.trim(),
        image_path: paths.imagePath,
        thumb_path: paths.thumbPath,
      })
      .select("id, caption, image_path, thumb_path, created_at")
      .single();
    if (dbError) {
      await removePostImages([paths.imagePath, paths.thumbPath]);
      setError(/limit/i.test(dbError.message) ? dbError.message : t("Could not publish the post. Please try again."));
      setBusy(false);
      return;
    }
    onCreated(data);
  }

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <form
        className="pf-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pf-new-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2 id="pf-new-title">{t("New post")}</h2>
        {preview ? (
          <img className="pf-preview" src={preview} alt="" />
        ) : (
          <label className="pf-drop">
            <Icon size={28}>
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <circle cx="9" cy="10" r="2" />
              <path d="M21 16l-5-5-8 8" />
            </Icon>
            <span>{t("Choose a photo")}</span>
            <small>{t("PNG, JPG or WebP. It is resized automatically.")}</small>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} hidden />
          </label>
        )}
        <label className="pf-field">
          <span>{t("Caption (optional)")}</span>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t("Write something about this photo...")}
          />
          <small>{caption.length}/500</small>
        </label>
        {error && (
          <p className="pf-error" role="alert">
            {error}
          </p>
        )}
        <div className="pf-modal-actions">
          {preview && (
            <button
              type="button"
              className="pf-btn"
              onClick={() => setFile(null)}
              disabled={busy}
            >
              {t("Change photo")}
            </button>
          )}
          <button type="button" className="pf-btn" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </button>
          <button type="submit" className="pf-btn primary" disabled={!file || busy}>
            {busy ? t("Publishing...") : t("Post")}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- View / delete / report one post ---------- */
function PostSocial({ postId, meId, isMine, onNavigate }) {
  const { t } = useT();
  const [stats, setStats] = useState({ likes: 0, liked: false, comments: 0 });
  const [comments, setComments] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [people, setPeople] = useState([]);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: mine } = await supabase.from("profiles").select("username").eq("id", meId).maybeSingle();
      if (!mine?.username) return;
      const { data } = await supabase.rpc("get_follow_list", { p_username: mine.username, p_kind: "following" });
      if (!off) setPeople((data ?? []).filter((x) => x.username));
    })();
    return () => {
      off = true;
    };
  }, [meId]);

  useEffect(() => {
    let off = false;
    (async () => {
      const [s, c] = await Promise.all([
        supabase.rpc("get_post_social", { p_ids: [postId] }),
        supabase.rpc("list_post_comments", { p_post: postId }),
      ]);
      if (off) return;
      const row = s.data?.[0];
      if (row) setStats({ likes: row.likes, liked: row.liked, comments: row.comments });
      setComments((c.data ?? []).slice().reverse());
      setHasMore((c.data ?? []).length === 30);
    })();
    return () => {
      off = true;
    };
  }, [postId]);

  async function toggleLike() {
    if (busy) return;
    setBusy(true);
    setError("");
    const was = stats.liked;
    setStats((x) => ({ ...x, liked: !was, likes: x.likes + (was ? -1 : 1) }));
    const { error: err } = was
      ? await supabase.from("profile_post_likes").delete().eq("post_id", postId).eq("user_id", meId)
      : await supabase.from("profile_post_likes").insert({ post_id: postId, user_id: meId });
    if (err && err.code !== "23505") {
      setStats((x) => ({ ...x, liked: was, likes: x.likes + (was ? 1 : -1) }));
      setError(err.message.length < 80 ? err.message : t("Something went wrong. Please try again."));
    }
    setBusy(false);
  }

  async function loadEarlier() {
    const oldest = comments?.[0]?.created_at;
    if (!oldest) return;
    const { data } = await supabase.rpc("list_post_comments", { p_post: postId, p_before: oldest });
    setComments((c) => [...(data ?? []).slice().reverse(), ...c]);
    setHasMore((data ?? []).length === 30);
  }

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase
      .from("profile_post_comments")
      .insert({ post_id: postId, user_id: meId, body })
      .select("id, user_id, body, created_at")
      .single();
    if (err) {
      setError(err.message.length < 80 ? err.message : t("Could not send the comment."));
      setBusy(false);
      return;
    }
    const { data: prof } = await supabase.from("profiles").select("username, full_name, avatar_url").eq("id", meId).maybeSingle();
    setComments((c) => [...(c ?? []), { ...data, username: prof?.username, full_name: prof?.full_name, avatar_url: prof?.avatar_url }]);
    setStats((x) => ({ ...x, comments: x.comments + 1 }));
    setText("");
    setBusy(false);
  }

  async function remove(c) {
    const { error: err } = await supabase.from("profile_post_comments").delete().eq("id", c.id);
    if (err) {
      setError(t("Could not delete the comment."));
      return;
    }
    setComments((l) => l.filter((x) => x.id !== c.id));
    setStats((x) => ({ ...x, comments: Math.max(0, x.comments - 1) }));
  }

  async function report(c) {
    const { error: err } = await supabase.rpc("report_post_comment", { p_cid: c.id, p_reason: "Inappropriate content" });
    setNote(err ? t("Could not send the report. Please try again.") : t("Thanks. We will review this comment."));
    setTimeout(() => setNote(""), 4000);
  }

  const mentionMatch = text.match(/@([A-Za-z0-9_]*)$/);
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const mentionOptions =
    mentionQuery === null ? [] : people.filter((u) => u.username.toLowerCase().startsWith(mentionQuery)).slice(0, 6);
  function pickMention(username) {
    setText((v) => v.replace(/@[A-Za-z0-9_]*$/, "@" + username + " "));
  }

  return (
    <div className="pf-social">
      <div className="pf-social-bar">
        <button
          type="button"
          className={`pf-like${stats.liked ? " on" : ""}`}
          onClick={toggleLike}
          aria-pressed={stats.liked}
          aria-label={stats.liked ? t("Unlike") : t("Like")}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill={stats.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3 5 6.4 5c2 0 3.4 1.1 4.1 2.3h.9C12.1 6.1 13.5 5 15.5 5 19 5 20.8 8.6 21.5 11.8 19.5 16.4 12 21 12 21z" />
          </svg>
          <span>{stats.likes}</span>
        </button>
        <span className="pf-count">
          {t("Comments")}: {stats.comments}
        </span>
      </div>

      <div className="pf-comments">
        {hasMore && (
          <button type="button" className="pf-link" onClick={loadEarlier}>
            {t("Load earlier comments")}
          </button>
        )}
        {comments === null ? (
          <p className="pf-muted">{t("Loading...")}</p>
        ) : comments.length === 0 ? (
          <p className="pf-muted">{t("No comments yet.")}</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="pf-comment">
              <Avatar url={c.avatar_url} name={c.full_name || c.username || "?"} size={30} />
              <div>
                <p>
                  {c.username ? (
                    <Link to={`/u/${c.username}`} onClick={onNavigate}>
                      <b>{c.full_name || c.username}</b>
                    </Link>
                  ) : (
                    <b>{t("Deleted user")}</b>
                  )}{" "}
                  <span>{renderBody(c.body, onNavigate)}</span>
                </p>
                <small>
                  {new Date(c.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                  {c.user_id === meId || isMine ? (
                    <button type="button" onClick={() => remove(c)}>
                      {t("Delete")}
                    </button>
                  ) : null}
                  {c.user_id !== meId && (
                    <button type="button" onClick={() => report(c)}>
                      {t("Report")}
                    </button>
                  )}
                </small>
              </div>
            </div>
          ))
        )}
      </div>

      {note && <p className="pf-note">{note}</p>}
      {error && (
        <p className="pf-username-error" role="alert">
          {error}
        </p>
      )}
      {mentionQuery !== null && mentionOptions.length > 0 && (
        <div className="pf-mention-list" role="listbox" aria-label={t("Tag someone")}>
          {mentionOptions.map((u) => (
            <button key={u.username} type="button" onClick={() => pickMention(u.username)}>
              @{u.username}
            </button>
          ))}
        </div>
      )}
      <form className="pf-comment-form" onSubmit={send}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder={t("Write a comment...")}
          aria-label={t("Write a comment...")}
        />
        <button type="submit" className="pf-btn primary" disabled={busy || !text.trim()}>
          {t("Send")}
        </button>
      </form>
    </div>
  );
}

function SendPostModal({ post, meId, onClose, onSent }) {
  const { t } = useT();
  useEscape(onClose);
  const [convs, setConvs] = useState(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let off = false;
    supabase.rpc("list_conversations").then(({ data }) => {
      if (!off) setConvs(data ?? []);
    });
    return () => {
      off = true;
    };
  }, []);

  const nameOf = (c) => (c.kind === "group" ? c.title : c.other_full_name || c.other_username || "Deleted user");
  const shown = (convs ?? []).filter((c) => nameOf(c).toLowerCase().includes(q.trim().toLowerCase()));

  async function send(c) {
    setBusy(c.id);
    setError("");
    const { error: err } = await supabase
      .from("messages")
      .insert({ conversation_id: c.id, sender_id: meId, body: "", shared_post_id: post.id });
    setBusy("");
    if (err) setError(err.message.length < 90 ? err.message : t("Could not send. Please try again."));
    else onSent(c);
  }

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <div className="pf-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{t("Send in chat")}</h2>
        <input
          className="pf-username-input"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("Search conversations")}
          aria-label={t("Search conversations")}
          autoFocus
        />
        <div className="pf-send-list">
          {convs === null ? (
            <p className="pf-muted">{t("Loading...")}</p>
          ) : shown.length === 0 ? (
            <p className="pf-muted">
              {convs.length === 0 ? t("You have no conversations yet.") : t("No conversations match your search.")}
            </p>
          ) : (
            shown.map((c) => (
              <button key={c.id} type="button" disabled={!!busy} onClick={() => send(c)}>
                <Avatar url={c.kind === "direct" ? c.other_avatar_url : null} name={nameOf(c)} size={34} />
                <span>{nameOf(c)}</span>
                <em>{busy === c.id ? t("Sending...") : t("Send")}</em>
              </button>
            ))
          )}
        </div>
        {error && <p className="pf-username-error">{error}</p>}
        <div className="pf-modal-actions">
          <button type="button" className="pf-btn" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function PostViewer({ post, isMine, meId, username, onClose, onDeleted }) {
  const { t } = useT();
  useEscape(onClose);
  const [mode, setMode] = useState("view"); // view | delete | report
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  async function copyLink() {
    const url = `${window.location.origin}/u/${username}?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setNote(t("Link copied."));
    } catch {
      setNote(url);
    }
  }

  async function remove() {
    setBusy(true);
    const { error } = await supabase.from("profile_posts").delete().eq("id", post.id);
    if (error) {
      setNote(t("Could not delete the post. Please try again."));
      setBusy(false);
      return;
    }
    await removePostImages([post.image_path, post.thumb_path]);
    onDeleted(post.id);
  }

  async function report() {
    setBusy(true);
    const { error } = await supabase
      .from("profile_post_reports")
      .insert({ post_id: post.id, reporter_id: meId, reason });
    setBusy(false);
    if (error && error.code !== "23505") {
      setNote(t("Could not send the report. Please try again."));
      return;
    }
    setMode("view");
    setNote(error ? t("You already reported this post.") : t("Thanks. We will review this post."));
  }

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <div className="pf-modal pf-viewer" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <img className="pf-full" src={postImageUrl(post.image_path)} alt={post.caption || t("Post photo")} />
        {post.caption && <ExpandText className="pf-caption" text={post.caption} />}
        <p className="pf-date">{new Date(post.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</p>
        <PostSocial postId={post.id} meId={meId} isMine={isMine} onNavigate={onClose} />
        <div className="pf-share">
          <button type="button" className="pf-btn" onClick={copyLink}>
            {t("Copy link")}
          </button>
          <button type="button" className="pf-btn" onClick={() => setSending(true)}>
            {t("Send in chat")}
          </button>
        </div>
        {sending && (
          <SendPostModal
            post={post}
            meId={meId}
            onClose={() => setSending(false)}
            onSent={() => {
              setSending(false);
              setNote(t("Sent."));
            }}
          />
        )}
        {note && <p className="pf-note">{note}</p>}

        {mode === "view" && (
          <div className="pf-modal-actions">
            {isMine ? (
              <button type="button" className="pf-btn danger" onClick={() => setMode("delete")}>
                {t("Delete")}
              </button>
            ) : (
              <button type="button" className="pf-btn" onClick={() => setMode("report")}>
                {t("Report")}
              </button>
            )}
            <button type="button" className="pf-btn primary" onClick={onClose} autoFocus>
              {t("Close")}
            </button>
          </div>
        )}
        {mode === "delete" && (
          <div className="pf-confirm">
            <p>{t("Delete this post? This cannot be undone.")}</p>
            <div className="pf-modal-actions">
              <button type="button" className="pf-btn" onClick={() => setMode("view")} disabled={busy}>
                {t("Cancel")}
              </button>
              <button type="button" className="pf-btn danger" onClick={remove} disabled={busy}>
                {busy ? t("Deleting...") : t("Yes, delete")}
              </button>
            </div>
          </div>
        )}
        {mode === "report" && (
          <div className="pf-confirm">
            <label className="pf-field">
              <span>{t("Why are you reporting this post?")}</span>
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(r)}
                  </option>
                ))}
              </select>
            </label>
            <div className="pf-modal-actions">
              <button type="button" className="pf-btn" onClick={() => setMode("view")} disabled={busy}>
                {t("Cancel")}
              </button>
              <button type="button" className="pf-btn primary" onClick={report} disabled={busy}>
                {busy ? t("Sending...") : t("Send report")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Followers / following list ---------- */
function UsernameSetup({ userId, onSaved }) {
  const { t } = useT();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e) {
    e.preventDefault();
    const username = value.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      setError(t("Username must be 3–20 characters: lowercase letters, numbers and underscores."));
      return;
    }
    setBusy(true);
    setError("");
    const { error: err } = await supabase.from("profiles").update({ username }).eq("id", userId);
    setBusy(false);
    if (err) setError(err.code === "23505" ? t("That username is already taken.") : t("Could not save. Please try again."));
    else onSaved(username);
  }

  return (
    <form className="pf-state pf-card" onSubmit={save}>
      <h2>{t("Choose a username")}</h2>
      <p>{t("Write a username to create your public profile. Others will find you with it.")}</p>
      <input
        className="pf-username-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="username"
        maxLength={20}
        autoFocus
        autoCapitalize="none"
        autoComplete="off"
        aria-label={t("Username")}
      />
      {error && (
        <p className="pf-username-error" role="alert">
          {error}
        </p>
      )}
      <button className="pf-btn primary" type="submit" disabled={busy || !value.trim()}>
        {busy ? t("Saving...") : t("Save username")}
      </button>
    </form>
  );
}

function AvatarViewer({ url, name, onClose }) {
  const { t } = useT();
  useEscape(onClose);
  return (
    <div className="pf-lb-bg" onClick={onClose} role="dialog" aria-modal="true" aria-label={name}>
      <img className="pf-lb-avatar" src={url} alt={name} onClick={(e) => e.stopPropagation()} />
      <button type="button" className="pf-lb-close" onClick={onClose} aria-label={t("Close")}>
        ×
      </button>
    </div>
  );
}

function FollowRequests({ onClose, onChanged }) {
  const { t } = useT();
  useEscape(onClose);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let stale = false;
    supabase.rpc("get_follow_requests").then(({ data }) => {
      if (!stale) setRows(data ?? []);
    });
    return () => {
      stale = true;
    };
  }, []);

  async function answer(r, accept) {
    setBusy(r.id);
    const { error } = await supabase.rpc("respond_follow_request", { p_follower: r.id, p_accept: accept });
    setBusy("");
    if (error) return;
    setRows((p) => p.filter((x) => x.id !== r.id));
    onChanged(accept);
  }

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <div className="pf-modal pf-list" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{t("Follow requests")}</h2>
        {rows === null ? (
          <p className="pf-muted">{t("Loading...")}</p>
        ) : rows.length === 0 ? (
          <p className="pf-muted">{t("No pending requests.")}</p>
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.id}>
                <Link to={`/u/${r.username}`} onClick={onClose}>
                  <Avatar url={r.avatar_url} name={r.full_name || r.username} size={40} />
                  <span>
                    <b>{r.full_name || r.username}</b>
                    <small>@{r.username}</small>
                  </span>
                </Link>
                <span className="pf-li-actions">
                  <button type="button" className="pf-btn" disabled={busy === r.id} onClick={() => answer(r, false)}>
                    {t("Decline")}
                  </button>
                  <button type="button" className="pf-btn primary" disabled={busy === r.id} onClick={() => answer(r, true)}>
                    {t("Accept")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="pf-modal-actions">
          <button type="button" className="pf-btn primary" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function FollowList({ username, kind, canRemove, onRemoved, onClose }) {
  const { t } = useT();
  useEscape(onClose);
  const [rows, setRows] = useState(null);
  const [confirm, setConfirm] = useState(null);

  async function removeFollower(r) {
    const { error } = await supabase.rpc("remove_follower", { p_username: r.username });
    setConfirm(null);
    if (error) return;
    setRows((p) => p.filter((x) => x.username !== r.username));
    onRemoved?.();
  }

  useEffect(() => {
    let stale = false;
    supabase.rpc("get_follow_list", { p_username: username, p_kind: kind }).then(({ data }) => {
      if (!stale) setRows(data ?? []);
    });
    return () => {
      stale = true;
    };
  }, [username, kind]);

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <div className="pf-modal pf-list" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{kind === "followers" ? t("Followers") : t("Following")}</h2>
        {rows === null ? (
          <p className="pf-muted">{t("Loading...")}</p>
        ) : rows.length === 0 ? (
          <p className="pf-muted">{kind === "followers" ? t("No followers yet.") : t("Not following anyone yet.")}</p>
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.username}>
                <Link to={`/u/${r.username}`} onClick={onClose}>
                  <Avatar url={r.avatar_url} name={r.full_name || r.username} size={40} />
                  <span>
                    <b>{r.full_name || r.username}</b>
                    <small>@{r.username}</small>
                  </span>
                </Link>
                {canRemove && kind === "followers" &&
                  (confirm === r.username ? (
                    <span className="pf-li-actions">
                      <button type="button" className="pf-btn" onClick={() => setConfirm(null)}>
                        {t("Cancel")}
                      </button>
                      <button type="button" className="pf-btn danger" onClick={() => removeFollower(r)}>
                        {t("Remove")}
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="pf-btn" onClick={() => setConfirm(r.username)}>
                      {t("Remove")}
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
        <div className="pf-modal-actions">
          <button type="button" className="pf-btn primary" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Achievements tab ---------- */
function Achievements({ profile }) {
  const { t } = useT();
  const s = profile.stats;
  const into = s.total_xp % 500;
  const items = [
    ["Lessons completed", s.lessons_done],
    ["Quizzes passed", s.quizzes_done],
    ["Projects built", s.projects_done],
    ["Exams passed", s.exams_done],
  ];
  return (
    <div className="pf-ach">
      <div className="pf-ach-top">
        <div className="pf-stat wide">
          <span className="pf-stat-label">{t("Level")}</span>
          <b className="pf-stat-value">{s.level}</b>
          <div className="pf-bar" aria-hidden="true">
            <i style={{ width: `${(into / 500) * 100}%` }} />
          </div>
          <small>{into} / 500 XP</small>
        </div>
        <div className="pf-stat">
          <span className="pf-stat-label">{t("Total XP")}</span>
          <b className="pf-stat-value">{s.total_xp}</b>
        </div>
        <div className="pf-stat">
          <span className="pf-stat-label">{t("Streak")}</span>
          <b className="pf-stat-value pf-flame">
            <Icon size={22}>
              <path d="M12 3c.6 3.2 4.5 5 4.5 9.5a4.5 4.5 0 01-9 0c0-1.6.7-2.9 1.6-3.9.2 1.3.9 2 1.6 2.2C10.3 8.5 10.6 5.6 12 3z" />
            </Icon>
            {s.current_streak}
          </b>
          <small>
            {t("Best")}: {s.longest_streak}
          </small>
        </div>
      </div>

      <div className="pf-ach-grid">
        {items.map(([label, value]) => (
          <div className="pf-stat" key={label}>
            <span className="pf-stat-label">{t(label)}</span>
            <b className="pf-stat-value">{value}</b>
          </div>
        ))}
      </div>

      <h3 className="pf-sub">{t("Certificates")}</h3>
      {profile.certificates.length === 0 ? (
        <p className="pf-muted">{t("No certificates yet.")}</p>
      ) : (
        <ul className="pf-certs">
          {profile.certificates.map((c) => (
            <li key={c.code}>
              <Icon size={22}>
                <circle cx="12" cy="9" r="6" />
                <path d="M8.5 14.5L7 22l5-3 5 3-1.5-7.5" />
              </Icon>
              <span>
                <b>{c.title}</b>
                <small>{new Date(c.issued_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</small>
              </span>
              <Link to={`/verify/${c.code}`}>{t("Verify")}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Page ---------- */
function ProfileArticles({ username, isMe }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let off = false;
    supabase.rpc("user_articles", { p_username: username }).then(({ data }) => {
      if (!off) setRows(data ?? []);
    });
    return () => {
      off = true;
    };
  }, [username]);
  if (rows === null) return <p className="pf-muted">Loading...</p>;
  if (!rows.length)
    return (
      <div className="pf-empty pf-card">
        <p>{isMe ? "You have not published an article yet." : "No articles yet."}</p>
        {isMe && (
          <Link className="pf-btn primary" to="/articles/new">
            Write an article
          </Link>
        )}
      </div>
    );
  return (
    <div className="pf-articles">
      {rows.map((a) => (
        <Link key={a.id} className="pf-article pf-card" to={`/articles/${a.id}`}>
          <strong>{a.title}</strong>
          <span>{a.summary}</span>
          <small>
            {a.field} · {a.read_min} min · ♥ {a.likes} · 💬 {a.comments}
          </small>
        </Link>
      ))}
    </div>
  );
}

export default function Profile() {
  const { t } = useT();
  const navigate = useNavigate();
  const { username: routeName } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const postParam = searchParams.get("post");

  const [me, setMe] = useState(null); // { id, username }
  const [status, setStatus] = useState("loading"); // ready | notfound | hidden | error
  const [loadedName, setLoadedName] = useState(null);
  const loadSeq = useRef(0);
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [tab, setTab] = useState("posts");
  const [composer, setComposer] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [list, setList] = useState(null); // "followers" | "following"
  const linkedPost = postParam ? posts.find((x) => x.id === postParam) : null;
  const shown = viewing ?? linkedPost ?? null;
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) return;
      const { data } = await supabase.from("profiles").select("username").eq("id", uid).maybeSingle();
      if (!off) setMe({ id: uid, username: data?.username ?? null });
    })();
    return () => {
      off = true;
    };
  }, []);

  const target = routeName ?? me?.username ?? null;
  const noUsername = !routeName && me !== null && !me.username;
  const loading = !noUsername && (!target || loadedName !== target);

  useEffect(() => {
    if (!routeName && me?.username) navigate(`/u/${me.username}`, { replace: true });
  }, [routeName, me, navigate]);

  const load = useCallback(async (username) => {
    const seq = ++loadSeq.current;
    const { data, error } = await supabase.rpc("get_public_profile", { p_username: username });
    let next = "ready";
    let rows = [];
    if (error) next = "error";
    else if (!data) next = "notfound";
    else if (data.hidden) next = "hidden";
    else {
      const res = await supabase
        .from("profile_posts")
        .select("id, caption, image_path, thumb_path, created_at")
        .eq("user_id", data.id)
        .order("created_at", { ascending: false })
        .limit(30);
      rows = res.data ?? [];
    }
    if (seq !== loadSeq.current) return; // a newer request replaced this one
    setProfile(next === "ready" ? data : null);
    setPosts(rows);
    setTab("posts");
    setStatus(next);
    setLoadedName(username);
  }, []);

  useEffect(() => {
    if (target) load(target);
  }, [target, load]);

  async function toggleFollow() {
    if (!me || !profile || followBusy) return;
    setFollowBusy(true);
    if (profile.is_following) {
      const { error } = await supabase.from("follows").delete().eq("follower_id", me.id).eq("following_id", profile.id);
      if (!error) setProfile((p) => ({ ...p, is_following: false, followers: Math.max(0, p.followers - 1) }));
    } else if (profile.follow_requested) {
      const { error } = await supabase.rpc("cancel_follow_request", { p_target: profile.id });
      if (!error) setProfile((p) => ({ ...p, follow_requested: false }));
    } else {
      const { data, error } = await supabase.rpc("follow_user", { p_target: profile.id });
      if (!error && data === "following") setProfile((p) => ({ ...p, is_following: true, followers: p.followers + 1 }));
      else if (!error && data === "requested") setProfile((p) => ({ ...p, follow_requested: true }));
    }
    setFollowBusy(false);
  }

  function created(row) {
    setPosts((p) => [row, ...p]);
    setProfile((p) => ({ ...p, posts: p.posts + 1 }));
    setComposer(false);
  }

  function deleted(id) {
    setPosts((p) => p.filter((x) => x.id !== id));
    setProfile((p) => ({ ...p, posts: Math.max(0, p.posts - 1) }));
    setViewing(null);
  }

  const [giftTo, setGiftTo] = useState(null);
  const closeGift = useCallback(() => setGiftTo(null), []);
  const profileId = profile?.id;
  const ownWorn = useCosmetics();
  const [theirs, setTheirs] = useState({});
  useEffect(() => {
    if (profileId) cosmeticsFor([profileId]).then((map) => setTheirs({ id: profileId, ...map[profileId] }));
  }, [profileId]);
  const worn = profile?.is_me ? ownWorn : theirs.id === profileId ? theirs : {};
  const name = profile ? profile.full_name || profile.username : "";
  const joined = profile ? new Date(profile.joined_at).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "";

  let body;
  if (noUsername) {
    body = (
      <UsernameSetup userId={me.id} onSaved={(username) => setMe({ ...me, username })} />
    );
  } else if (loading) {
    body = (
      <div className="sk-stack" role="status" aria-label={t("Loading profile...")}>
        <Skeleton h={200} r={16} />
        <Skeleton h={28} w="40%" />
        <Skeleton h={16} w="65%" />
        <SkeletonList count={3} h={150} className="sk-row" />
      </div>
    );
  } else if (status === "notfound") {
    body = (
      <div className="pf-state pf-card">
        <h2>{t("User not found")}</h2>
        <p>{t("This username does not exist.")}</p>
      </div>
    );
  } else if (status === "hidden") {
    body = (
      <div className="pf-state pf-card">
        <h2>{t("Private profile")}</h2>
        <p>{t("This learner keeps their profile private.")}</p>
      </div>
    );
  } else if (status === "error") {
    body = (
      <div className="pf-state pf-card">
        <h2>{t("Something went wrong")}</h2>
        <p>{t("Could not load this profile. Please try again.")}</p>
        <button type="button" className="pf-btn primary" onClick={() => {
            setLoadedName(null);
            load(target);
          }}
        >
          {t("Try again")}
        </button>
      </div>
    );
  } else if (profile) {
    body = (
      <>
        <section className={"pf-card pf-head" + (worn.banner ? " has-cover" : "")}>
          {worn.banner && <div className={"cz-banner pf-banner " + worn.banner} />}
          <span className={"pf-avatar-wrap" + (worn.frame ? " cz-frame " + worn.frame : "")}>
          {profile.avatar_url ? (
            <button type="button" className="pf-avatar-btn" onClick={() => setAvatarOpen(true)} aria-label={t("View profile photo")}>
              <Avatar url={profile.avatar_url} name={name} />
            </button>
          ) : (
            <Avatar url={profile.avatar_url} name={name} />
          )}
          </span>
          <div className="pf-info">
            <div className="pf-namerow">
              <div className="pf-names">
                <h2><Name color={worn.namecolor}>{name}</Name><Badge id={worn.badge} size={22} /></h2>
                <span className="pf-handle">@{profile.username}</span>
                {profile.follows_me && !profile.is_me && <span className="pf-badge">{t("Follows you")}</span>}
              </div>
              <div className="pf-actions">
                {profile.is_me ? (
                  <>
                    <Link className="pf-btn" to="/settings">
                      {t("Edit profile")}
                    </Link>
                    <button type="button" className="pf-btn primary" onClick={() => setComposer(true)}>
                      {t("New post")}
                    </button>
                    <button
                      type="button"
                      className="pf-icon-btn"
                      onClick={() => setSettingsOpen(true)}
                      aria-label={t("Settings")}
                      title={t("Settings")}
                    >
                      <Icon size={20}>
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3h0a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5h0a1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v0a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
                      </Icon>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className={`pf-btn ${profile.is_following || profile.follow_requested ? "" : "primary"}`}
                      onClick={toggleFollow}
                      disabled={followBusy}
                      aria-pressed={profile.is_following || !!profile.follow_requested}
                    >
                      {profile.is_following ? t("Following") : profile.follow_requested ? t("Requested") : t("Follow")}
                    </button>
                    <button type="button" className="pf-btn" onClick={() => setGiftTo(profile.id)}>
                      {t("Send a gift")}
                    </button>
                    <Link className="pf-btn" to={`/messages?to=${profile.username}`}>
                      {t("Message")}
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="pf-counts">
              <span>
                <b>{profile.posts}</b> {t("posts")}
              </span>
              <button type="button" onClick={() => setList("followers")}>
                <b>{profile.followers}</b> {t("followers")}
              </button>
              <button type="button" onClick={() => setList("following")}>
                <b>{profile.following}</b> {t("following")}
              </button>
            </div>

            {profile.is_me && profile.pending_requests > 0 && (
              <button type="button" className="pf-req-banner" onClick={() => setRequestsOpen(true)}>
                {t("{n} follow requests", { n: profile.pending_requests })} →
              </button>
            )}

            {profile.bio && <p className="pf-bio">{profile.bio}</p>}

            <div className="pf-meta">
              {profile.country && (
                <span>
                  <Icon size={15}>
                    <path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z" />
                    <circle cx="12" cy="9.5" r="2.5" />
                  </Icon>
                  {profile.country}
                </span>
              )}
              <span>
                <Icon size={15}>
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </Icon>
                {t("Joined")} {joined}
              </span>
              {profile.github_url && (
                <a href={profile.github_url} target="_blank" rel="noopener noreferrer nofollow">
                  GitHub
                </a>
              )}
              {profile.linkedin_url && (
                <a href={profile.linkedin_url} target="_blank" rel="noopener noreferrer nofollow">
                  LinkedIn
                </a>
              )}
              {profile.website_url && (
                <a href={profile.website_url} target="_blank" rel="noopener noreferrer nofollow">
                  {t("Website")}
                </a>
              )}
            </div>

            {profile.fields.length > 0 && (
              <div className="pf-chips">
                {profile.fields.map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </div>
            )}
          </div>
        </section>

        <div className="pf-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "posts"} onClick={() => setTab("posts")}>
            {t("Posts")}
          </button>
          <button type="button" role="tab" aria-selected={tab === "articles"} onClick={() => setTab("articles")}>
            {t("Articles")}
          </button>
          <button type="button" role="tab" aria-selected={tab === "achievements"} onClick={() => setTab("achievements")}>
            {t("Achievements")}
          </button>
        </div>

        {tab === "posts" ? (
          posts.length === 0 ? (
            <div className="pf-empty pf-card">
              <p>{profile.is_me ? t("You have not shared anything yet.") : t("No posts yet.")}</p>
              {profile.is_me && (
                <button type="button" className="pf-btn primary" onClick={() => setComposer(true)}>
                  {t("Share your first photo")}
                </button>
              )}
            </div>
          ) : (
            <div className="pf-grid">
              {posts.map((p) => (
                <button key={p.id} type="button" className="pf-tile" onClick={() => setViewing(p)}>
                  <img src={postImageUrl(p.thumb_path)} alt={p.caption || t("Post photo")} loading="lazy" />
                </button>
              ))}
            </div>
          )
        ) : tab === "articles" ? (
          <ProfileArticles username={profile.username} isMe={profile.is_me} />
        ) : (
          <Achievements profile={profile} />
        )}
      </>
    );
  }

  return (
    <Sidebar>
      <div className="pf-page">
        <div className="pf-top">
          <h1>{t("Profile")}</h1>
          <PeopleSearch />
        </div>
        {body}
      </div>

      {composer && me && <PostComposer userId={me.id} onClose={() => setComposer(false)} onCreated={created} />}
      {shown && me && profile && (
        <PostViewer
          key={shown.id}
          post={shown}
          meId={me.id}
          isMine={profile.is_me}
          username={profile.username}
          onClose={() => {
            setViewing(null);
            if (postParam) setSearchParams({}, { replace: true });
          }}
          onDeleted={deleted}
        />
      )}
      {settingsOpen && me && profile?.is_me && (
        <ProfileSettings
          profile={profile}
          meId={me.id}
          onClose={() => setSettingsOpen(false)}
          onRequests={() => {
            setSettingsOpen(false);
            setRequestsOpen(true);
          }}
        />
      )}
      {list && profile && (
        <FollowList
          username={profile.username}
          kind={list}
          canRemove={profile.is_me}
          onRemoved={() => setProfile((p) => ({ ...p, followers: Math.max(0, p.followers - 1) }))}
          onClose={() => setList(null)}
        />
      )}
      {giftTo && giftTo === profile?.id && <GiftModal to={giftTo} name={name} onClose={closeGift} />}
      {avatarOpen && profile?.avatar_url && <AvatarViewer url={profile.avatar_url} name={name} onClose={() => setAvatarOpen(false)} />}
      {requestsOpen && (
        <FollowRequests
          onClose={() => setRequestsOpen(false)}
          onChanged={(accepted) =>
            setProfile((p) => ({
              ...p,
              pending_requests: Math.max(0, (p.pending_requests ?? 1) - 1),
              followers: p.followers + (accepted ? 1 : 0),
            }))
          }
        />
      )}
    </Sidebar>
  );
}

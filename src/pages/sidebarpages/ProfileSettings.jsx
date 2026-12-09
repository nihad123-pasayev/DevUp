import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../supabaseclient.js";
import { postImageUrl } from "../../uploads.js";
import { setShowOnline } from "../../presence.js";
import { useT } from "../../i18n/useT";

function when(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Row({ label, onClick }) {
  return (
    <button type="button" className="pf-set-nav" onClick={onClick}>
      <span>{label}</span>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}

/* Settings window opened from the gear icon on your own profile. */
export default function ProfileSettings({ profile, meId, onClose, onRequests }) {
  const { t } = useT();
  const [view, setView] = useState("main"); // main | liked | comments | blocked
  const [prefs, setPrefs] = useState(null); // { dm_privacy, show_online }
  const [liked, setLiked] = useState(null);
  const [likedMore, setLikedMore] = useState(false);
  const [comments, setComments] = useState(null);
  const [commentsMore, setCommentsMore] = useState(false);
  const [blocked, setBlocked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let off = false;
    supabase
      .from("profiles")
      .select("dm_privacy, show_online, follow_approval")
      .eq("id", meId)
      .maybeSingle()
      .then(({ data }) => {
        if (off) return;
        setPrefs({
          dm_privacy: data?.dm_privacy ?? "mutual",
          show_online: data?.show_online ?? true,
          follow_approval: data?.follow_approval ?? false,
        });
      });
    return () => {
      off = true;
    };
  }, [meId]);

  // Each list is fetched when its screen is opened.
  useEffect(() => {
    let off = false;
    (async () => {
      if (view === "liked") {
        const { data } = await supabase.rpc("get_liked_posts");
        if (off) return;
        setLiked(data ?? []);
        setLikedMore((data ?? []).length === 24);
      } else if (view === "comments") {
        const { data } = await supabase.rpc("get_my_comments");
        if (off) return;
        setComments(data ?? []);
        setCommentsMore((data ?? []).length === 20);
      } else if (view === "blocked") {
        const { data } = await supabase.rpc("get_blocked_users");
        if (off) return;
        setBlocked(data ?? []);
      }
    })();
    return () => {
      off = true;
    };
  }, [view]);

  function open(v) {
    setError("");
    setLiked(null);
    setComments(null);
    setBlocked(null);
    setView(v);
  }

  async function savePref(patch) {
    const prev = prefs;
    setPrefs({ ...prefs, ...patch });
    setError("");
    const { error: err } = await supabase.from("profiles").update(patch).eq("id", meId);
    if (err) {
      setPrefs(prev);
      setError(t("Could not save. Please try again."));
      return;
    }
    if ("show_online" in patch) setShowOnline(patch.show_online);
  }

  async function moreLiked() {
    if (busy || !liked?.length) return;
    setBusy(true);
    const { data } = await supabase.rpc("get_liked_posts", { p_before: liked[liked.length - 1].liked_at });
    setLiked((p) => [...p, ...(data ?? []).filter((r) => !p.some((x) => x.id === r.id))]);
    setLikedMore((data ?? []).length === 24);
    setBusy(false);
  }

  async function moreComments() {
    if (busy || !comments?.length) return;
    setBusy(true);
    const { data } = await supabase.rpc("get_my_comments", { p_before: comments[comments.length - 1].created_at });
    setComments((p) => [...p, ...(data ?? []).filter((r) => !p.some((x) => x.id === r.id))]);
    setCommentsMore((data ?? []).length === 20);
    setBusy(false);
  }

  async function unblock(u) {
    const { error: err } = await supabase.from("user_blocks").delete().eq("blocker_id", meId).eq("blocked_id", u.id);
    if (err) {
      setError(t("Could not unblock. Please try again."));
      return;
    }
    setBlocked((p) => p.filter((x) => x.id !== u.id));
  }

  const name = profile.full_name || profile.username;

  const TITLES = { main: t("Settings"), liked: t("Liked"), comments: t("My comments"), blocked: t("Blocked people") };

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <div className="pf-modal pf-settings" role="dialog" aria-modal="true" aria-labelledby="pf-set-title" onClick={(e) => e.stopPropagation()}>
        <div className="pf-settings-top">
          {view !== "main" && (
            <button type="button" className="pf-icon-btn" onClick={() => open("main")} aria-label={t("Back")} title={t("Back")}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
          )}
          <h2 id="pf-set-title">{TITLES[view]}</h2>
          <button type="button" className="pf-btn" onClick={onClose}>
            {t("Close")}
          </button>
        </div>

        {error && (
          <p className="pf-username-error" role="alert">
            {error}
          </p>
        )}

        {view === "main" && (
          <>
            <section className="pf-set-sec">
              <div className="pf-set-profile">
                <span className="pf-set-avatar">
                  {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : (name || "?").trim()[0]?.toUpperCase()}
                </span>
                <span>
                  <b>{name}</b>
                  <small>@{profile.username}</small>
                </span>
                <Link className="pf-btn" to="/settings" onClick={onClose}>
                  {t("Edit profile")}
                </Link>
              </div>
            </section>

            <section className="pf-set-sec">
              <h3>{t("Privacy")}</h3>
              {prefs === null ? (
                <p className="pf-muted">{t("Loading...")}</p>
              ) : (
                <>
                  <label className="pf-set-row">
                    <span>{t("Who can message me")}</span>
                    <select value={prefs.dm_privacy} onChange={(e) => savePref({ dm_privacy: e.target.value })}>
                      <option value="mutual">{t("People I follow back")}</option>
                      <option value="everyone">{t("Everyone")}</option>
                      <option value="nobody">{t("Nobody")}</option>
                    </select>
                  </label>
                  <label className="pf-set-row">
                    <span>
                      {t("Approve new followers")}
                      <small className="pf-set-hint">{t("People must send a request and you accept it before they follow you.")}</small>
                    </span>
                    <input type="checkbox" checked={prefs.follow_approval} onChange={(e) => savePref({ follow_approval: e.target.checked })} />
                  </label>
                  <label className="pf-set-row">
                    <span>{t("Show when I am online")}</span>
                    <input type="checkbox" checked={prefs.show_online} onChange={(e) => savePref({ show_online: e.target.checked })} />
                  </label>
                </>
              )}
            </section>

            <section className="pf-set-sec">
              <h3>{t("Your activity")}</h3>
              <Row label={t("Follow requests")} onClick={onRequests} />
              <Row label={t("Liked")} onClick={() => open("liked")} />
              <Row label={t("My comments")} onClick={() => open("comments")} />
              <Row label={t("Blocked people")} onClick={() => open("blocked")} />
            </section>
          </>
        )}

        {view === "liked" &&
          (liked === null ? (
            <p className="pf-muted">{t("Loading...")}</p>
          ) : liked.length === 0 ? (
            <p className="pf-muted">{t("Posts you like will appear here.")}</p>
          ) : (
            <>
              <div className="pf-set-grid">
                {liked.map((p) => (
                  <Link key={p.id} to={`/u/${p.username}?post=${p.id}`} onClick={onClose} title={`@${p.username}`}>
                    <img src={postImageUrl(p.thumb_path)} alt={p.caption || t("Post photo")} loading="lazy" />
                  </Link>
                ))}
              </div>
              {likedMore && (
                <button type="button" className="pf-link" onClick={moreLiked} disabled={busy}>
                  {t("Load more")}
                </button>
              )}
            </>
          ))}

        {view === "comments" &&
          (comments === null ? (
            <p className="pf-muted">{t("Loading...")}</p>
          ) : comments.length === 0 ? (
            <p className="pf-muted">{t("Comments you write will appear here.")}</p>
          ) : (
            <>
              <ul className="pf-set-list">
                {comments.map((c) => (
                  <li key={c.id}>
                    <Link to={`/u/${c.owner_username}?post=${c.post_id}`} onClick={onClose}>
                      <img src={postImageUrl(c.thumb_path)} alt="" loading="lazy" />
                      <span>
                        <b>{c.body}</b>
                        <small>
                          {t("on {name}'s post", { name: c.owner_name || c.owner_username })} · {when(c.created_at)}
                        </small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {commentsMore && (
                <button type="button" className="pf-link" onClick={moreComments} disabled={busy}>
                  {t("Load more")}
                </button>
              )}
            </>
          ))}

        {view === "blocked" &&
          (blocked === null ? (
            <p className="pf-muted">{t("Loading...")}</p>
          ) : blocked.length === 0 ? (
            <p className="pf-muted">{t("You have not blocked anyone.")}</p>
          ) : (
            <ul className="pf-set-list">
              {blocked.map((u) => (
                <li key={u.id} className="pf-set-blocked">
                  <span>
                    <b>{u.full_name || u.username}</b>
                    <small>
                      @{u.username} · {when(u.blocked_at)}
                    </small>
                  </span>
                  <button type="button" className="pf-btn" onClick={() => unblock(u)}>
                    {t("Unblock")}
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}

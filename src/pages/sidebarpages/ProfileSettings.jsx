import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../supabaseclient.js";
import { postImageUrl } from "../../uploads.js";
import { setShowOnline } from "../../presence.js";
import { useT } from "../../i18n/useT";

function when(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/* Settings window opened from the gear icon on your own profile. */
export default function ProfileSettings({ profile, meId, onClose }) {
  const { t } = useT();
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
    (async () => {
      const [p, l, c, b] = await Promise.all([
        supabase.from("profiles").select("dm_privacy, show_online").eq("id", meId).maybeSingle(),
        supabase.rpc("get_liked_posts"),
        supabase.rpc("get_my_comments"),
        supabase.rpc("get_blocked_users"),
      ]);
      if (off) return;
      setPrefs({ dm_privacy: p.data?.dm_privacy ?? "mutual", show_online: p.data?.show_online ?? true });
      setLiked(l.data ?? []);
      setLikedMore((l.data ?? []).length === 24);
      setComments(c.data ?? []);
      setCommentsMore((c.data ?? []).length === 20);
      setBlocked(b.data ?? []);
    })();
    return () => {
      off = true;
    };
  }, [meId]);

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

  return (
    <div className="pf-modal-bg" onClick={onClose}>
      <div className="pf-modal pf-settings" role="dialog" aria-modal="true" aria-labelledby="pf-set-title" onClick={(e) => e.stopPropagation()}>
        <div className="pf-settings-top">
          <h2 id="pf-set-title">{t("Settings")}</h2>
          <button type="button" className="pf-btn" onClick={onClose}>
            {t("Close")}
          </button>
        </div>

        {error && (
          <p className="pf-username-error" role="alert">
            {error}
          </p>
        )}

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
                <span>{t("Show when I am online")}</span>
                <input type="checkbox" checked={prefs.show_online} onChange={(e) => savePref({ show_online: e.target.checked })} />
              </label>
            </>
          )}
        </section>

        <section className="pf-set-sec">
          <h3>{t("Liked")}</h3>
          {liked === null ? (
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
          )}
        </section>

        <section className="pf-set-sec">
          <h3>{t("My comments")}</h3>
          {comments === null ? (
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
          )}
        </section>

        <section className="pf-set-sec">
          <h3>{t("Blocked people")}</h3>
          {blocked === null ? (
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
          )}
        </section>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient.js";
import { postImageUrl } from "../../uploads.js";
import { useT } from "../../i18n/useT";
import ExpandText from "./ExpandText.jsx";
import "./Feed.css";

function Avatar({ url, name }) {
  return (
    <span className="fd-avatar">
      {url ? <img src={url} alt="" /> : (name || "?").trim()[0]?.toUpperCase() || "?"}
    </span>
  );
}

function when(iso) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (diff < 3600e3) return Math.max(1, Math.round(diff / 60e3)) + " min";
  if (diff < 86400e3) return Math.round(diff / 3600e3) + " h";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function Feed() {
  const { t } = useT();
  const [me, setMe] = useState(null);
  const [posts, setPosts] = useState(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(new Set());

  const load = useCallback(async (before) => {
    const { data, error: err } = await supabase.rpc("get_feed", before ? { p_before: before } : {});
    if (err) {
      setError(t("Could not load the feed. Please try again."));
      return [];
    }
    return data ?? [];
  }, [t]);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const rows = await load(null);
      if (off) return;
      setMe(s.session?.user.id ?? null);
      setPosts(rows);
      setMore(rows.length === 20);
    })();
    return () => {
      off = true;
    };
  }, [load]);

  async function loadMore() {
    if (!posts?.length || loadingMore) return;
    setLoadingMore(true);
    const rows = await load(posts[posts.length - 1].created_at);
    setPosts((p) => [...p, ...rows.filter((r) => !p.some((x) => x.id === r.id))]);
    setMore(rows.length === 20);
    setLoadingMore(false);
  }

  async function toggleLike(post) {
    if (!me || busy.current.has(post.id)) return;
    busy.current.add(post.id);
    const was = post.liked;
    const patch = (liked) => (list) =>
      list.map((x) => (x.id === post.id ? { ...x, liked, likes: x.likes + (liked ? 1 : -1) } : x));
    setPosts(patch(!was));
    const { error: err } = was
      ? await supabase.from("profile_post_likes").delete().eq("post_id", post.id).eq("user_id", me)
      : await supabase.from("profile_post_likes").insert({ post_id: post.id, user_id: me });
    if (err && err.code !== "23505") setPosts(patch(was));
    busy.current.delete(post.id);
  }

  return (
    <Sidebar>
      <div className="fd-page">
        <h1>{t("Feed")}</h1>
        <p className="fd-sub">{t("Posts from people you follow.")}</p>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}

        {posts === null ? (
          <p className="fd-muted">{t("Loading...")}</p>
        ) : posts.length === 0 ? (
          <div className="fd-empty">
            <p>{t("Nothing here yet. Follow people to see their posts.")}</p>
            <Link className="fd-btn" to="/profile">
              {t("Find people")}
            </Link>
          </div>
        ) : (
          <>
            {posts.map((p) => (
              <article className="fd-card" key={p.id}>
                <header>
                  <Link to={`/u/${p.username}`} className="fd-author">
                    <Avatar url={p.avatar_url} name={p.full_name || p.username} />
                    <span>
                      <b>{p.full_name || p.username}</b>
                      <small>
                        @{p.username} · {when(p.created_at)}
                      </small>
                    </span>
                  </Link>
                </header>
                <Link to={`/u/${p.username}?post=${p.id}`} className="fd-img" aria-label={t("Open post")}>
                  <img src={postImageUrl(p.image_path)} alt={p.caption || t("Post photo")} loading="lazy" />
                </Link>
                {p.caption && <ExpandText className="fd-caption" text={p.caption} />}
                <footer>
                  <button
                    type="button"
                    className={`fd-like${p.liked ? " on" : ""}`}
                    onClick={() => toggleLike(p)}
                    aria-pressed={p.liked}
                    aria-label={p.liked ? t("Unlike") : t("Like")}
                  >
                    <svg viewBox="0 0 24 24" width="20" height="20" fill={p.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3 5 6.4 5c2 0 3.4 1.1 4.1 2.3h.9C12.1 6.1 13.5 5 15.5 5 19 5 20.8 8.6 21.5 11.8 19.5 16.4 12 21 12 21z" />
                    </svg>
                    {p.likes}
                  </button>
                  <Link to={`/u/${p.username}?post=${p.id}`} className="fd-comments">
                    {t("Comments")}: {p.comments}
                  </Link>
                </footer>
              </article>
            ))}
            {more && (
              <button type="button" className="fd-btn" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? t("Loading...") : t("Load more")}
              </button>
            )}
          </>
        )}
      </div>
    </Sidebar>
  );
}

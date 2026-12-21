import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient.js";
import { postImageUrl } from "../../uploads.js";
import { useT } from "../../i18n/useT";
import ExpandText from "./ExpandText.jsx";
import { PostComposer } from "./Profile.jsx";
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
  const [tab, setTab] = useState("following");
  const [composer, setComposer] = useState(false);
  const [people, setPeople] = useState([]);
  const [followed, setFollowed] = useState({});
  const [cmts, setCmts] = useState({});
  const [drafts, setDrafts] = useState({});
  const [menu, setMenu] = useState(null);
  const [pop, setPop] = useState(null);
  const [note, setNote] = useState("");
  const lastTap = useRef({ id: null, at: 0 });

  const load = useCallback(async (before) => {
    const { data, error: err } = await supabase.rpc(tab === "latest" ? "get_feed_all" : "get_feed", before ? { p_before: before } : {});
    if (err) {
      setError(t("Could not load the feed. Please try again."));
      return [];
    }
    return data ?? [];
  }, [t, tab]);

  useEffect(() => {
    let off = false;
    setPosts(null);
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

  useEffect(() => {
    supabase.rpc("suggest_people").then(({ data }) => setPeople(data ?? []));
  }, []);

  useEffect(() => {
    (posts ?? []).forEach(async (p) => {
      if (!p.comments || cmts[p.id]) return;
      setCmts((c) => ({ ...c, [p.id]: [] }));
      const { data } = await supabase.rpc("list_post_comments", { p_post: p.id });
      setCmts((c) => ({ ...c, [p.id]: (data ?? []).slice(0, 2).reverse() }));
    });
  }, [posts]); // eslint-disable-line react-hooks/exhaustive-deps

  async function follow(u) {
    setFollowed((f) => ({ ...f, [u.id]: true }));
    const { error: err } = await supabase.rpc("follow_user", { p_target: u.id });
    if (err) setFollowed((f) => ({ ...f, [u.id]: false }));
  }

  async function sendComment(e, p) {
    e.preventDefault();
    const body = (drafts[p.id] || "").trim();
    if (!body || !me) return;
    setDrafts((d) => ({ ...d, [p.id]: "" }));
    const { data, error: err } = await supabase
      .from("profile_post_comments")
      .insert({ post_id: p.id, user_id: me, body })
      .select("id, user_id, body, created_at")
      .single();
    if (err) return setNote(t("Could not send the comment."));
    const { data: prof } = await supabase.from("profiles").select("username, full_name").eq("id", me).maybeSingle();
    setCmts((c) => ({ ...c, [p.id]: [...(c[p.id] ?? []), { ...data, ...prof }].slice(-2) }));
    setPosts((l) => l.map((x) => (x.id === p.id ? { ...x, comments: x.comments + 1 } : x)));
  }

  function tapImage(e, p) {
    const now = Date.now();
    if (lastTap.current.id === p.id && now - lastTap.current.at < 350) {
      e.preventDefault();
      if (!p.liked) toggleLike(p);
      setPop(p.id);
      setTimeout(() => setPop(null), 700);
    }
    lastTap.current = { id: p.id, at: now };
  }

  async function copyLink(p) {
    setMenu(null);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/u/${p.username}?post=${p.id}`);
      setNote(t("Link copied."));
    } catch {
      setNote(t("Could not copy the link."));
    }
  }

  async function reportPost(p) {
    setMenu(null);
    const { error: err } = await supabase
      .from("profile_post_reports")
      .insert({ post_id: p.id, reporter_id: me, reason: "Inappropriate content" });
    setNote(err ? t("Could not send the report. Please try again.") : t("Thanks. We will review this post."));
  }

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

        <div className="fd-tabs" role="tablist">
          {[["following", t("Following")], ["latest", t("Latest")]].map(([v, l]) => (
            <button type="button" role="tab" aria-selected={tab === v} className={tab === v ? "on" : ""} key={v} onClick={() => setTab(v)}>
              {l}
            </button>
          ))}
        </div>
        {me && (
          <button type="button" className="fd-compose" onClick={() => setComposer(true)}>
            {t("Share a photo with your followers...")}
            <span className="fd-btn">{t("New post")}</span>
          </button>
        )}
        {note && (
          <p className="fd-note" role="status">
            {note}
          </p>
        )}
        {composer && (
          <PostComposer
            userId={me}
            onClose={() => setComposer(false)}
            onCreated={() => {
              setComposer(false);
              setTab("following");
              setPosts(null);
              load(null).then((r) => {
                setPosts(r);
                setMore(r.length === 20);
              });
            }}
          />
        )}
        {people.length > 0 && tab === "following" && (posts?.length ?? 0) < 4 && (
          <section className="fd-people">
            <h2>{t("People to follow")}</h2>
            {people.map((u) => (
              <div className="fd-person" key={u.id}>
                <Link to={`/u/${u.username}`} className="fd-author">
                  <Avatar url={u.avatar_url} name={u.full_name || u.username} />
                  <span>
                    <b>{u.full_name || u.username}</b>
                    <small>@{u.username}</small>
                  </span>
                </Link>
                <button type="button" className="fd-btn" disabled={followed[u.id]} onClick={() => follow(u)}>
                  {followed[u.id] ? t("Following") : t("Follow")}
                </button>
              </div>
            ))}
          </section>
        )}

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
                  <div className="fd-menu">
                    <button type="button" aria-label={t("More")} onClick={() => setMenu(menu === p.id ? null : p.id)}>
                      ···
                    </button>
                    {menu === p.id && (
                      <div className="fd-pop">
                        <button type="button" onClick={() => copyLink(p)}>{t("Copy link")}</button>
                        {p.user_id !== me && <button type="button" onClick={() => reportPost(p)}>{t("Report")}</button>}
                      </div>
                    )}
                  </div>
                </header>
                <Link to={`/u/${p.username}?post=${p.id}`} className="fd-img" aria-label={t("Open post")} onClick={(e) => tapImage(e, p)}>
                  <img src={postImageUrl(p.image_path)} alt={p.caption || t("Post photo")} loading="lazy" />
                  {pop === p.id && <span className="fd-heart" aria-hidden="true">❤</span>}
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
                {(cmts[p.id] ?? []).length > 0 && (
                  <div className="fd-cmts">
                    {cmts[p.id].map((c) => (
                      <p key={c.id}>
                        <b>{c.full_name || c.username}</b> {c.body}
                      </p>
                    ))}
                  </div>
                )}
                <form className="fd-cform" onSubmit={(e) => sendComment(e, p)}>
                  <input
                    value={drafts[p.id] ?? ""}
                    maxLength={500}
                    placeholder={t("Add a comment...")}
                    aria-label={t("Add a comment...")}
                    onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                  />
                  <button type="submit" disabled={!(drafts[p.id] || "").trim()}>
                    {t("Post")}
                  </button>
                </form>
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

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";
import { postImageUrl } from "../../uploads";
import { supabase } from "../../supabaseclient";

function PostView({ id, onClose }) {
  const [p, setP] = useState(undefined);
  useEffect(() => {
    supabase.rpc("get_feed_post", { p_id: id }).then(({ data }) => setP(data?.[0] ?? null));
  }, [id]);
  return (
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", display: "grid", placeItems: "center", zIndex: 50, overflow: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", color: "#111", borderRadius: 14, width: "min(560px, 94vw)", maxHeight: "92vh", overflow: "auto" }}>
        {p === undefined && <p style={{ padding: 20 }}>Loading...</p>}
        {p === null && <p style={{ padding: 20 }}>Post not found.</p>}
        {p && (
          <>
            <div style={{ padding: "12px 16px" }}>
              <b>{p.full_name || p.username}</b> <small>@{p.username} · {when(p.created_at)}</small>
            </div>
            {p.image_path && <img src={postImageUrl(p.image_path)} alt="" style={{ width: "100%", display: "block" }} />}
            {p.caption && <p className="ad-pre" style={{ padding: "12px 16px", margin: 0 }}>{p.caption}</p>}
            <p style={{ padding: "8px 16px", margin: 0 }}>Likes: {p.likes} · Comments: {p.comments}</p>
          </>
        )}
        <div style={{ padding: 12, textAlign: "right" }}>
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

const KINDS = [
  ["question", "Questions"],
  ["answer", "Answers"],
  ["post", "Profile posts"],
  ["comment", "Comments"],
];

export default function Moderation() {
  const [kind, setKind] = useState("question");
  const state = useRpc("admin_posts", { p_kind: kind });
  const [viewId, setViewId] = useState(null);

  async function remove(row) {
    if (!window.confirm("Delete this for everyone? This cannot be undone on the site.")) return;
    const r = await runRpc("admin_delete_post", { p_kind: kind, p_id: row.id });
    if (r.ok) state.reload();
  }

  return (
    <Page title="Moderation" text="The newest public content. Private messages are not shown." state={{ error: state.error }}>
      <div className="ad-tools">
        {KINDS.map(([v, l]) => (
          <button type="button" key={v} className={kind === v ? "on" : ""} onClick={() => setKind(v)}>
            {l}
          </button>
        ))}
      </div>
      {(state.data ?? []).map((row) => (
        <article className="ad-card" key={row.id}>
          {row.image_path && (
            <a href={postImageUrl(row.image_path)} target="_blank" rel="noreferrer">
              <img src={postImageUrl(row.thumb_path || row.image_path)} alt="" style={{ maxWidth: 240, borderRadius: 8 }} />
            </a>
          )}
          <p className="ad-pre">{row.body}</p>
          <p className="ad-mute">
            <Link to={`/users/${row.user_id}`}>{row.who || "User"}</Link> · {when(row.created_at)}
          </p>
          <div className="ad-tools">
            {kind === "post" && (
              <button type="button" onClick={() => setViewId(row.id)}>
                View
              </button>
            )}
            <button type="button" className="ad-danger" onClick={() => remove(row)}>
              Delete
            </button>
          </div>
        </article>
      ))}
      {state.data && !state.data.length && <p className="ad-mute">Nothing here.</p>}
      {viewId && <PostView id={viewId} onClose={() => setViewId(null)} />}
    </Page>
  );
}

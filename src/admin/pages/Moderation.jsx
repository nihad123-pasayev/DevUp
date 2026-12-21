import { useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";
import { postImageUrl } from "../../uploads";

const KINDS = [
  ["question", "Questions"],
  ["answer", "Answers"],
  ["post", "Profile posts"],
  ["comment", "Comments"],
];

export default function Moderation() {
  const [kind, setKind] = useState("question");
  const state = useRpc("admin_posts", { p_kind: kind });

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
            <button type="button" className="ad-danger" onClick={() => remove(row)}>
              Delete
            </button>
          </div>
        </article>
      ))}
      {state.data && !state.data.length && <p className="ad-mute">Nothing here.</p>}
    </Page>
  );
}

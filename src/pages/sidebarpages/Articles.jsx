import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Prism from "prismjs";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-json";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-python";
import "prismjs/components/prism-yaml";
import Sidebar from "../Sidebar";
import SaveButton from "../SaveButton";
import Logo from "../../Logo";
import LegalModal from "../LegalModal";
import { ARTICLE_RULES } from "../legalDocuments";
import { supabase } from "../../supabaseclient.js";
import { articleCoverUrl, removeArticleCover, uploadArticleCover } from "../../uploads.js";
import "./Articles.css";

const FIELDS = [
  "Web",
  "Backend",
  "Mobile",
  "Cybersecurity",
  "Data",
  "Artificial Intelligence",
  "DevOps & Cloud",
];
const FIELD_COLORS = {
  Web: "#0b72f5",
  Backend: "#4f5bd5",
  Mobile: "#0f8b8d",
  Cybersecurity: "#c2410c",
  Data: "#15803d",
  "Artificial Intelligence": "#7c3aed",
  "DevOps & Cloud": "#475569",
};
const LANG_ALIAS = { js: "javascript", ts: "typescript", sh: "bash", shell: "bash", html: "markup", xml: "markup", py: "python", yml: "yaml" };

const TEMPLATE = `## What I built
A short description of the project and the problem it solves.

## Tech I used
-

## The hardest part
What went wrong, and how did you fix it?

## Code I am proud of
\`\`\`js
// paste a small snippet here
\`\`\`

## What I learned
-

## What is next
`;

const RULES_SEEN = "dp-article-rules-seen";
const REPORT_REASONS = ["Spam or advertising", "Inappropriate content", "Copied from someone else", "Other"];

const fieldColor = (f) => FIELD_COLORS[f] || "#475569";

function when(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (diff < 3600e3) return Math.max(1, Math.round(diff / 60e3)) + " min ago";
  if (diff < 86400e3) return Math.round(diff / 3600e3) + " h ago";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Avatar({ url, name, size = 32 }) {
  return (
    <span className="ar-avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {url ? <img src={url} alt="" /> : (name || "?").trim()[0]?.toUpperCase() || "?"}
    </span>
  );
}

function Author({ a, size }) {
  const inner = (
    <>
      <Avatar url={a.avatar_url} name={a.author_name} size={size} />
      <span>{a.author_name}</span>
    </>
  );
  return a.username ? (
    <Link className="ar-author" to={`/u/${a.username}`} onClick={(e) => e.stopPropagation()}>
      {inner}
    </Link>
  ) : (
    <span className="ar-author">{inner}</span>
  );
}

/* ------------------------------------------------------------------ markdown */
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlight(code, lang) {
  const name = LANG_ALIAS[lang] || lang;
  const grammar = Prism.languages[name];
  return grammar ? Prism.highlight(code, grammar, name) : escapeHtml(code);
}

function CodeBlock({ code, lang }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ar-code">
      <div className="ar-code-bar">
        <span>{lang || "code"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre>
        <code dangerouslySetInnerHTML={{ __html: highlight(code, lang) }} />
      </pre>
    </div>
  );
}

const MD_COMPONENTS = {
  h1: ({ children }) => <h2>{children}</h2>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">
      {children}
    </a>
  ),
  // images from other sites are shown as links (no tracking, no huge files)
  img: ({ src, alt }) => (
    <a href={src} target="_blank" rel="noopener noreferrer nofollow ugc">
      {alt || "image"}
    </a>
  ),
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const text = String(children).replace(/\n$/, "");
    const m = /language-([\w-]+)/.exec(className || "");
    if (!m && !text.includes("\n")) return <code className="ar-inline">{children}</code>;
    return <CodeBlock code={text} lang={m ? m[1] : ""} />;
  },
  table: ({ children }) => (
    <div className="ar-table">
      <table>{children}</table>
    </div>
  ),
};

function Markdown({ text }) {
  return (
    <div className="ar-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD_COMPONENTS}>
        {text}
      </ReactMarkdown>
    </div>
  );
}

/* ------------------------------------------------------------------ share */
function ShareMenu({ id, title }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/a/${id}`;
  const q = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  const targets = [
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${q}`],
    ["X", `https://twitter.com/intent/tweet?url=${q}&text=${text}`],
    ["WhatsApp", `https://wa.me/?text=${text}%20${q}`],
    ["Telegram", `https://t.me/share/url?url=${q}&text=${text}`],
  ];
  function copy() {
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <div className="ar-pop-wrap">
      <button type="button" className="ar-btn" onClick={() => setOpen((o) => !o)}>
        Share
      </button>
      {open && (
        <div className="ar-pop" onMouseLeave={() => setOpen(false)}>
          <button type="button" onClick={copy}>
            {copied ? "Link copied" : "Copy link"}
          </button>
          {targets.map(([name, href]) => (
            <a key={name} href={href} target="_blank" rel="noopener noreferrer">
              {name}
            </a>
          ))}
          {navigator.share && (
            <button type="button" onClick={() => navigator.share({ title, url }).catch(() => {})}>
              More…
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ReportBox({ id, onDone }) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const { error } = await supabase.rpc("report_article", { p_id: id, p_reason: reason });
    setBusy(false);
    if (error) window.alert(error.message);
    onDone(!error);
  }
  return (
    <div className="ar-report">
      <strong>Report this article</strong>
      <select value={reason} onChange={(e) => setReason(e.target.value)}>
        {REPORT_REASONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <div>
        <button type="button" className="ar-btn" disabled={busy} onClick={send}>
          Send report
        </button>
        <button type="button" className="ar-btn ghost" onClick={() => onDone(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ comments */
function Comments({ articleId }) {
  const [list, setList] = useState(null);
  const [more, setMore] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(
    async (before) => {
      const { data, error } = await supabase.rpc("get_article_comments", before ? { p_id: articleId, p_before: before } : { p_id: articleId });
      if (error) {
        setErr(error.message);
        return [];
      }
      return data ?? [];
    },
    [articleId],
  );

  useEffect(() => {
    let off = false;
    supabase.rpc("get_article_comments", { p_id: articleId }).then(({ data, error }) => {
      if (off) return;
      if (error) setErr(error.message);
      const rows = data ?? [];
      setList(rows);
      setMore(rows.length === 30);
    });
    return () => {
      off = true;
    };
  }, [articleId]);

  async function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr("");
    const { error } = await supabase.rpc("add_article_comment", { p_id: articleId, p_body: text });
    setBusy(false);
    if (error) return setErr(error.message);
    setText("");
    const rows = await load();
    setList(rows);
    setMore(rows.length === 30);
  }

  async function remove(c) {
    if (!window.confirm("Delete this comment?")) return;
    const { error } = await supabase.rpc("delete_article_comment", { p_id: c.id });
    if (error) return setErr(error.message);
    setList((l) => l.filter((x) => x.id !== c.id));
  }

  async function older() {
    const rows = await load(list[list.length - 1].created_at);
    setList((l) => [...l, ...rows]);
    setMore(rows.length === 30);
  }

  return (
    <section className="ar-comments">
      <h2>Comments</h2>
      <form onSubmit={add} className="ar-comment-form">
        <textarea
          value={text}
          maxLength={500}
          rows={2}
          placeholder="Write a comment…"
          onChange={(e) => setText(e.target.value)}
        />
        <div>
          <span className="ar-muted">{text.length}/500</span>
          <button type="submit" className="ar-btn primary" disabled={busy || !text.trim()}>
            Comment
          </button>
        </div>
      </form>
      {err && <p className="ar-error">{err}</p>}
      {list === null && <p className="ar-muted">Loading…</p>}
      {list?.map((c) => (
        <div className="ar-comment" key={c.id}>
          <Avatar url={c.avatar_url} name={c.author_name} size={30} />
          <div>
            <div className="ar-comment-head">
              {c.username ? <Link to={`/u/${c.username}`}>{c.author_name}</Link> : <span>{c.author_name}</span>}
              <span className="ar-muted">{when(c.created_at)}</span>
              {c.can_delete && (
                <button type="button" className="ar-link" onClick={() => remove(c)}>
                  Delete
                </button>
              )}
            </div>
            <p>{c.body}</p>
          </div>
        </div>
      ))}
      {list && !list.length && <p className="ar-muted">No comments yet. Be the first.</p>}
      {more && (
        <button type="button" className="ar-btn ghost" onClick={older}>
          Older comments
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ reader */
function LinksCard({ a }) {
  if (!a.project_title && !a.live_url && !a.repo_url) return null;
  return (
    <aside className="ar-project" style={{ "--pc": fieldColor(a.project_field || a.field) }}>
      <div>
        <span className="ar-project-label">{a.project_title ? "Project" : "Links"}</span>
        {a.project_title && <strong>{a.project_title}</strong>}
      </div>
      <div className="ar-project-links">
        {a.live_url && (
          <a className="ar-btn primary" href={a.live_url} target="_blank" rel="noopener noreferrer nofollow ugc">
            Live demo
          </a>
        )}
        {a.repo_url && (
          <a className="ar-btn" href={a.repo_url} target="_blank" rel="noopener noreferrer nofollow ugc">
            GitHub
          </a>
        )}
      </div>
    </aside>
  );
}

function StatusBanner({ a }) {
  if (!a.is_owner || a.status === "published") return null;
  const text = {
    draft: "This is a draft. Only you can see it.",
    pending: "Waiting for review. It will appear in Articles once it is approved.",
    rejected: "This article needs changes before it can be published.",
  }[a.status];
  return (
    <div className={"ar-banner " + a.status}>
      <strong>{text}</strong>
      {a.status === "rejected" && a.reject_reason && <p>Reason: {a.reject_reason}</p>}
    </div>
  );
}

function Reader({ pub }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [a, setA] = useState(undefined);
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (pub && s.session) return navigate(`/articles/${id}`, { replace: true });
      const { data, error } = await supabase.rpc(pub ? "get_public_article" : "get_article", { p_id: id });
      if (off) return;
      if (error || !data) return setA(null);
      setA(data);
      setLiked(!!data.liked);
      setLikes(Number(data.likes) || 0);
      setReported(!!data.reported);
      document.title = data.title + " · DevUp";
      if (data.status === undefined || data.status === "published") supabase.rpc("article_view", { p_id: id }).then(() => {});
    })();
    return () => {
      off = true;
      document.title = "DevUp";
    };
  }, [id, pub, navigate]);

  async function toggleLike() {
    if (busy) return;
    setBusy(true);
    const next = !liked;
    const { data, error } = await supabase.rpc("article_like", { p_id: id, p_like: next });
    setBusy(false);
    if (error) return window.alert(error.message);
    setLiked(next);
    setLikes(Number(data));
  }

  async function remove() {
    if (!window.confirm("Delete this article for good?")) return;
    const { error } = await supabase.rpc("delete_article", { p_id: id });
    if (error) return window.alert(error.message);
    await removeArticleCover(a.cover_path);
    navigate("/articles?tab=mine");
  }

  const body =
    a === undefined ? (
      <p className="ar-muted">Loading…</p>
    ) : a === null ? (
      <div className="ar-empty">
        <h2>Article not found</h2>
        <p>It may have been removed or is not published yet.</p>
        <Link className="ar-btn primary" to={pub ? "/" : "/articles"}>
          {pub ? "Go to DevUp" : "Back to articles"}
        </Link>
      </div>
    ) : (
      <article className="ar-read">
        <StatusBanner a={a} />
        {a.cover_path && <img className="ar-cover" src={articleCoverUrl(a.cover_path)} alt="" />}
        <div className="ar-chips">
          {a.field && (
            <span className="ar-chip" style={{ "--pc": fieldColor(a.field) }}>
              {a.field}
            </span>
          )}
          {a.featured && <span className="ar-chip gold">Featured</span>}
        </div>
        <h1>{a.title}</h1>
        <div className="ar-meta">
          <Author a={a} size={34} />
          <span className="ar-muted">
            {when(a.published_at || a.updated_at)}
            {a.external_url ? "" : ` · ${a.read_min} min read`}
            {a.views != null ? ` · ${a.views} views` : ""}
          </span>
        </div>
        <LinksCard a={a} />
        {a.external_url ? (
          <div className="ar-external">
            <p>{a.summary}</p>
            <a className="ar-btn primary" href={a.external_url} target="_blank" rel="noopener noreferrer nofollow ugc">
              Read the full article on {a.source || "the author's site"} ↗
            </a>
            <small className="ar-muted">This article is on another website. DevUp is not responsible for its content.</small>
          </div>
        ) : (
          <Markdown text={a.body} />
        )}
        {a.tags?.length > 0 && (
          <div className="ar-tags">
            {a.tags.map((tg) =>
              pub ? (
                <span key={tg}>#{tg}</span>
              ) : (
                <Link key={tg} to={`/articles?tag=${encodeURIComponent(tg)}`}>
                  #{tg}
                </Link>
              ),
            )}
          </div>
        )}

        {pub ? (
          <div className="ar-cta">
            <p>
              {likes} likes · {a.comments} comments
            </p>
            <strong>Join DevUp to like, comment and learn IT from zero.</strong>
            <div>
              <Link className="ar-btn primary" to="/signup">
                Create a free account
              </Link>
              <Link className="ar-btn" to="/login">
                Log in
              </Link>
            </div>
          </div>
        ) : (
          <>
            {a.status === "published" && (
              <div className="ar-actions">
                <button type="button" className={"ar-btn" + (liked ? " on" : "")} onClick={toggleLike} disabled={busy}>
                  {liked ? "♥" : "♡"} {likes}
                </button>
                <SaveButton
                  itemType="article"
                  itemId={a.id}
                  title={a.title}
                  description={a.summary}
                  field={a.field}
                  link={`/articles/${a.id}`}
                  initialSaved={!!a.saved}
                  label
                />
                <ShareMenu id={a.id} title={a.title} />
                {!a.is_owner &&
                  (reported ? (
                    <span className="ar-muted">Reported</span>
                  ) : (
                    <button type="button" className="ar-btn ghost" onClick={() => setReporting(true)}>
                      Report
                    </button>
                  ))}
              </div>
            )}
            {reporting && (
              <ReportBox
                id={a.id}
                onDone={(sent) => {
                  setReporting(false);
                  if (sent) setReported(true);
                }}
              />
            )}
            {a.is_owner && (
              <div className="ar-actions owner">
                <Link className="ar-btn" to={`/articles/${a.id}/edit`}>
                  Edit
                </Link>
                <button type="button" className="ar-btn danger" onClick={remove}>
                  Delete
                </button>
              </div>
            )}
            {a.status === "published" && <Comments articleId={a.id} />}
          </>
        )}
      </article>
    );

  if (pub) {
    return (
      <div className="ar-public">
        <header className="ar-public-bar">
          <Link to="/" className="ar-public-logo">
            <Logo />
          </Link>
          <Link className="ar-btn primary" to="/signup">
            Join DevUp
          </Link>
        </header>
        <div className="ar-page narrow">{body}</div>
      </div>
    );
  }
  return (
    <Sidebar>
      <div className="ar-page narrow">
        <Link className="ar-back" to="/articles">
          ← Articles
        </Link>
        {body}
      </div>
    </Sidebar>
  );
}

/* ------------------------------------------------------------------ editor */
function useCompletedProjects() {
  const [list, setList] = useState(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth?.user?.id;
      if (!uid) return setList([]);
      const { data: done } = await supabase
        .from("user_progress")
        .select("lesson_id, completed_at, lessons!inner(id, title, kind, stages!inner(roadmaps!inner(field)))")
        .eq("user_id", uid)
        .eq("status", "completed")
        .eq("lessons.kind", "project")
        .order("completed_at", { ascending: false });
      const ids = (done ?? []).map((d) => d.lesson_id);
      if (!ids.length) return !off && setList([]);
      const [content, links, subs] = await Promise.all([
        supabase.from("lesson_content").select("lesson_id, ptitle:lab_data->>title").in("lesson_id", ids),
        supabase.from("project_links").select("lesson_id, live_url").eq("user_id", uid).in("lesson_id", ids),
        supabase.from("project_submissions").select("lesson_id, repo_url").eq("user_id", uid).in("lesson_id", ids),
      ]);
      if (off) return;
      const titles = new Map((content.data ?? []).map((c) => [c.lesson_id, c.ptitle]));
      const live = new Map((links.data ?? []).map((c) => [c.lesson_id, c.live_url]));
      const repo = new Map((subs.data ?? []).map((c) => [c.lesson_id, c.repo_url]));
      setList(
        done.map((d) => ({
          id: d.lesson_id,
          title: titles.get(d.lesson_id) || d.lessons?.title || "Project",
          field: d.lessons?.stages?.roadmaps?.field || "",
          live: live.get(d.lesson_id) || "",
          repo: repo.get(d.lesson_id) || "",
        })),
      );
    })();
    return () => {
      off = true;
    };
  }, []);
  return list;
}

const TOOLS = [
  ["B", "Bold", "**", "**", "bold text"],
  ["I", "Italic", "*", "*", "italic text"],
  ["H2", "Heading", "\n## ", "\n", "Heading"],
  ["H3", "Subheading", "\n### ", "\n", "Subheading"],
  ["•", "List", "\n- ", "", "item"],
  ["“", "Quote", "\n> ", "\n", "quote"],
  ["</>", "Inline code", "`", "`", "code"],
  ["{ }", "Code block", "\n```js\n", "\n```\n", "// code"],
  ["🔗", "Link", "[", "](https://)", "link text"],
];

const PLATFORMS = [
  {
    name: "dev.to",
    url: "https://dev.to/new",
    text: "A friendly community for developers. Writing is free, it uses Markdown, and your post can be found on Google. A good first place to publish.",
  },
  {
    name: "Hashnode",
    url: "https://hashnode.com",
    text: "A free blog for developers. You can get your own blog address, such as yourname.hashnode.dev, and it also uses Markdown.",
  },
  {
    name: "Medium",
    url: "https://medium.com/new-story",
    text: "A large site with readers from every field. It is easy to start, but some stories are hidden behind a paywall, so make sure your link opens for everyone.",
  },
  {
    name: "LinkedIn",
    url: "https://www.linkedin.com/article/new/",
    text: "Good for showing your project to recruiters and teachers. Write an Article there, then share the public link of the post.",
  },
  {
    name: "GitHub",
    url: "https://github.com/new",
    text: "Put a clear README in your project repository, or publish a page with GitHub Pages (yourname.github.io). Great for code-heavy write-ups.",
  },
  {
    name: "Substack",
    url: "https://substack.com/",
    text: "A simple place to write longer posts that people can follow by email. Better when you want to build your own small audience.",
  },
];

function PlatformGuide() {
  return (
    <section className="ar-platforms">
      <h3>Where can I publish my article?</h3>
      <p className="ar-muted">
        Write it on one of these sites, then paste the link here. Check that the link opens without a login.
      </p>
      <ul>
        {PLATFORMS.map((p) => (
          <li key={p.name}>
            <div>
              <strong>{p.name}</strong>
              <p>{p.text}</p>
            </div>
            <a className="ar-link" href={p.url} target="_blank" rel="noopener noreferrer">
              Open ↗
            </a>
          </li>
        ))}
      </ul>
      <p className="ar-muted small">
        Links from these sites are checked faster. Links from other sites are also welcome, but a person will always read them first.
      </p>
    </section>
  );
}

function Editor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const projects = useCompletedProjects();
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const key = "dp-article-draft-" + (id || "new");

  const [loaded, setLoaded] = useState(!id);
  const [status, setStatus] = useState("draft");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [field, setField] = useState("");
  const [tags, setTags] = useState("");
  const [cover, setCover] = useState(null);
  const [project, setProject] = useState("");
  const [live, setLive] = useState("");
  const [repo, setRepo] = useState("");
  const [mode, setMode] = useState(params.get("mode") === "link" ? "link" : "write");
  const [url, setUrl] = useState("");
  const [tab, setTab] = useState("write");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const original = useRef({ cover: null });
  const uploaded = useRef([]);
  const preset = useRef(params.get("project") || "");
  const [rulesOpen, setRulesOpen] = useState(() => {
    try {
      return !localStorage.getItem(RULES_SEEN);
    } catch {
      return false;
    }
  });
  function closeRules() {
    try {
      localStorage.setItem(RULES_SEEN, "1");
    } catch {
      /* private mode */
    }
    setRulesOpen(false);
  }

  // load an existing article, or restore the local backup of a new one
  useEffect(() => {
    let off = false;
    (async () => {
      if (id) {
        const { data } = await supabase.rpc("get_article", { p_id: id });
        if (off) return;
        if (!data || !data.is_owner) return navigate("/articles", { replace: true });
        setStatus(data.status);
        setTitle(data.title);
        setSummary(data.summary || "");
        setBody(data.body || "");
        setField(data.field || "");
        setTags((data.tags || []).join(", "));
        setCover(data.cover_path);
        setProject(data.project_lesson_id || "");
        setLive(data.live_url || "");
        setRepo(data.repo_url || "");
        if (data.external_url) {
          setMode("link");
          setUrl(data.external_url);
        }
        original.current.cover = data.cover_path;
        setLoaded(true);
      } else {
        try {
          const saved = JSON.parse(localStorage.getItem(key) || "null");
          if (saved) {
            setTitle(saved.title || "");
            setSummary(saved.summary || "");
            setBody(saved.body || "");
            setField(saved.field || "");
            setTags(saved.tags || "");
            setLive(saved.live || "");
            setRepo(saved.repo || "");
            setUrl(saved.url || "");
            if (saved.mode === "link") setMode("link");
          }
        } catch {
          /* ignore a broken backup */
        }
      }
    })();
    return () => {
      off = true;
    };
  }, [id, key, navigate]);

  // a project chosen from the Projects page
  useEffect(() => {
    if (!preset.current || !projects) return;
    const p = projects.find((x) => x.id === preset.current);
    if (p) pickProject(p.id, projects);
    preset.current = "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects]);

  // local backup while typing
  useEffect(() => {
    if (!loaded || id) return undefined;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ title, summary, body, field, tags, live, repo, url, mode }));
      } catch {
        /* storage full */
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [title, summary, body, field, tags, live, repo, url, mode, loaded, id, key]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = (set) => (e) => {
    set(typeof e === "string" ? e : e.target.value);
    setDirty(true);
  };

  function pickProject(pid, list = projects) {
    setProject(pid);
    setDirty(true);
    const p = list?.find((x) => x.id === pid);
    if (!p) return;
    if (p.live) setLive(p.live);
    if (p.repo) setRepo(p.repo);
    if (p.field && FIELDS.includes(p.field)) setField((f) => f || p.field);
    setTitle((t) => t || `How I built ${p.title}`);
    setBody((b) => b || (mode === "link" ? "" : TEMPLATE));
  }

  function wrap([, , before, after, placeholder]) {
    const ta = taRef.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e } = ta;
    const chosen = body.slice(s, e) || placeholder;
    const next = body.slice(0, s) + before + chosen + after + body.slice(e);
    setBody(next);
    setDirty(true);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(s + before.length, s + before.length + chosen.length);
    });
  }

  async function onCover(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setErr("");
    try {
      const { data: auth } = await supabase.auth.getUser();
      const path = await uploadArticleCover(auth.user.id, file);
      uploaded.current.push(path);
      setCover(path);
      setDirty(true);
    } catch (ex) {
      setErr(ex.message);
    }
    setUploading(false);
  }

  async function save(submit) {
    setBusy(true);
    setErr("");
    const isLink = mode === "link";
    const { data, error } = isLink
      ? await supabase.rpc("save_external_article", {
          p_id: id || null,
          p_title: title,
          p_summary: summary,
          p_url: url,
          p_field: field || null,
          p_tags: tags.split(",").map((x) => x.trim()).filter(Boolean),
          p_cover: cover,
          p_project: project || null,
          p_live: live || null,
          p_repo: repo || null,
        })
      : await supabase.rpc("save_article", {
      p_id: id || null,
      p_title: title,
      p_summary: summary,
      p_body: body,
      p_field: field || null,
      p_tags: tags.split(",").map((x) => x.trim()).filter(Boolean),
      p_cover: cover,
      p_project: project || null,
      p_live: live || null,
      p_repo: repo || null,
      p_submit: submit,
    });
    setBusy(false);
    if (error) return setErr(error.message);
    // delete cover files that are no longer used
    const keep = cover;
    [original.current.cover, ...uploaded.current].filter((p) => p && p !== keep).forEach(removeArticleCover);
    localStorage.removeItem(key);
    setDirty(false);
    navigate(`/articles/${data.id}`);
  }

  const chars = body.length;
  const published = status === "published";

  if (!loaded) {
    return (
      <Sidebar>
        <div className="ar-page">
          <p className="ar-muted">Loading…</p>
        </div>
      </Sidebar>
    );
  }

  return (
    <Sidebar>
      <div className="ar-page">
        <Link className="ar-back" to="/articles">
          ← Articles
        </Link>
        <h1 className="ar-h1">{id ? "Edit article" : mode === "link" ? "Share an article" : "Write an article"}</h1>
        {!id && (
          <div className="ar-tabs small ar-mode">
            <button type="button" className={mode === "write" ? "on" : ""} onClick={() => setMode("write")}>
              Write here
            </button>
            <button type="button" className={mode === "link" ? "on" : ""} onClick={() => setMode("link")}>
              I wrote it somewhere else
            </button>
          </div>
        )}
        {published && (
          <div className="ar-banner pending">
            <strong>This article is published.</strong>
            <p>Changes go back to review before readers see them again.</p>
          </div>
        )}
        {status === "rejected" && <div className="ar-banner rejected"><strong>Fix the points from the review, then send it again.</strong></div>}

        <div className="ar-editor">
          <div className="ar-editor-main">
            <input
              className="ar-title-input"
              value={title}
              maxLength={120}
              placeholder="Title, for example: How I built my portfolio with React"
              onChange={touch(setTitle)}
            />
            {mode === "link" && (
              <>
                <label className="ar-url">
                  Link to your article
                  <input value={url} onChange={touch(setUrl)} placeholder="https://dev.to/yourname/my-project" inputMode="url" />
                  <small>It must open for everyone, without a login.</small>
                </label>
                <label className="ar-url">
                  What is it about? (30 to 280 characters)
                  <textarea rows={4} maxLength={280} value={summary} onChange={touch(setSummary)} placeholder="One or two sentences that tell readers why they should open your article." />
                  <small>{summary.trim().length} / 280</small>
                </label>
                <PlatformGuide />
              </>
            )}
            {mode === "write" && (<>
            <div className="ar-tabs small">
              <button type="button" className={tab === "write" ? "on" : ""} onClick={() => setTab("write")}>
                Write
              </button>
              <button type="button" className={tab === "preview" ? "on" : ""} onClick={() => setTab("preview")}>
                Preview
              </button>
              {tab === "write" && (
                <button type="button" className="ghost" onClick={() => { setBody((b) => (b.trim() ? b + "\n\n" + TEMPLATE : TEMPLATE)); setDirty(true); }}>
                  Insert template
                </button>
              )}
            </div>
            {tab === "write" ? (
              <>
                <div className="ar-toolbar">
                  {TOOLS.map((t) => (
                    <button key={t[1]} type="button" title={t[1]} onClick={() => wrap(t)}>
                      {t[0]}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={taRef}
                  className="ar-body-input"
                  value={body}
                  onChange={touch(setBody)}
                  placeholder="Tell the story of your project. Markdown works: ## headings, **bold**, ```code```."
                />
              </>
            ) : (
              <div className="ar-preview">{body.trim() ? <Markdown text={body} /> : <p className="ar-muted">Nothing to preview yet.</p>}</div>
            )}
            <p className={"ar-muted ar-count" + (chars < 400 ? " warn" : "")}>
              {chars} characters · at least 400 are needed to send for review · about {Math.max(1, Math.ceil(chars / 1100))} min read
            </p>
            </>)}
          </div>

          <aside className="ar-editor-side">
            <label>
              Field
              <select value={field} onChange={touch(setField)}>
                <option value="">Choose a field</option>
                {FIELDS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>

            <label>
              Project
              <select value={project} onChange={(e) => pickProject(e.target.value)} disabled={projects === null}>
                <option value="">{projects === null ? "Loading…" : "No project attached"}</option>
                {projects?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <small>Only projects you have completed.</small>
            </label>

            <label>
              Live link (deployed site)
              <input value={live} onChange={touch(setLive)} placeholder="https://my-project.vercel.app" />
            </label>
            <label>
              GitHub link
              <input value={repo} onChange={touch(setRepo)} placeholder="https://github.com/you/project" />
            </label>

            <label>
              Tags (up to 5, comma separated)
              <input value={tags} onChange={touch(setTags)} placeholder="react, portfolio, vercel" />
            </label>

            {mode === "write" && (
            <label>
              Short summary (optional)
              <textarea rows={3} maxLength={280} value={summary} onChange={touch(setSummary)} placeholder="Shown on the article card. Left empty, it is taken from the text." />
            </label>
            )}

            <div className="ar-cover-box">
              <span>Cover image</span>
              {cover ? (
                <div className="ar-cover-prev">
                  <img src={articleCoverUrl(cover)} alt="" />
                  <button type="button" className="ar-link" onClick={() => { setCover(null); setDirty(true); }}>
                    Remove
                  </button>
                </div>
              ) : (
                <button type="button" className="ar-btn" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? "Uploading…" : "Upload image"}
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onCover} />
            </div>
          </aside>
        </div>

        {err && (
          <p className="ar-error" role="alert">
            {err}
          </p>
        )}
        <div className="ar-editor-actions">
          {!published && mode === "write" && (
            <button type="button" className="ar-btn" disabled={busy || !title.trim()} onClick={() => save(false)}>
              Save draft
            </button>
          )}
          <button type="button" className="ar-btn primary" disabled={busy || !title.trim()} onClick={() => save(true)}>
            {mode === "link" ? (published ? "Send changes for review" : "Share the link") : published ? "Send changes for review" : "Send for review"}
          </button>
          <button type="button" className="ar-link" onClick={() => setRulesOpen(true)}>
            Read the article rules
          </button>
        </div>
      </div>
      {rulesOpen && <LegalModal doc={ARTICLE_RULES} onClose={closeRules} />}
    </Sidebar>
  );
}

/* ------------------------------------------------------------------ lists */
function Card({ a, onTag, pub }) {
  const navigate = useNavigate();
  const open = () => navigate(pub ? `/a/${a.id}` : `/articles/${a.id}`);
  return (
    <article
      className="ar-card"
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          open();
        }
      }}
    >
      {a.cover_path ? (
        <img className="ar-card-cover" src={articleCoverUrl(a.cover_path)} alt="" loading="lazy" />
      ) : (
        <div className="ar-card-cover blank" style={{ "--pc": fieldColor(a.field) }}>
          <span>{(a.field || "DevUp").split(" ")[0]}</span>
        </div>
      )}
      <div className="ar-card-body">
        <div className="ar-chips">
          {a.field && (
            <span className="ar-chip" style={{ "--pc": fieldColor(a.field) }}>
              {a.field}
            </span>
          )}
          {a.featured && <span className="ar-chip gold">Featured</span>}
          {a.source && <span className="ar-chip">on {a.source}</span>}
          {a.live_url && <span className="ar-chip live">Live demo</span>}
          {a.has_project && !a.live_url && <span className="ar-chip live">Project</span>}
        </div>
        <h3>{a.title}</h3>
        <p>{a.summary}</p>
        {a.tags?.length > 0 && (
          <div className="ar-tags small">
            {a.tags.map((tg) => (
              <button key={tg} type="button" onClick={(e) => { e.stopPropagation(); onTag(tg); }}>
                #{tg}
              </button>
            ))}
          </div>
        )}
        <footer>
          <Author a={a} size={24} />
          <span className="ar-muted">
            {when(a.published_at)}{a.source || a.read_min == null ? "" : ` · ${a.read_min} min`} · ♥ {a.likes}{a.comments != null ? ` · 💬 ${a.comments}` : ""}
          </span>
        </footer>
      </div>
    </article>
  );
}

const STATUS_TEXT = { draft: "Draft", pending: "In review", published: "Published", rejected: "Needs changes" };

function Mine() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    supabase.rpc("my_articles").then(({ data }) => setRows(data ?? []));
  }, []);
  async function remove(a) {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    const { error } = await supabase.rpc("delete_article", { p_id: a.id });
    if (error) return window.alert(error.message);
    removeArticleCover(a.cover_path);
    setRows((r) => r.filter((x) => x.id !== a.id));
  }
  if (rows === null) return <p className="ar-muted">Loading…</p>;
  if (!rows.length)
    return (
      <div className="ar-empty">
        <h2>You have not written anything yet</h2>
        <p>Finished a project? Tell the story of how you built it.</p>
        <Link className="ar-btn primary" to="/articles/new">
          Write an article
        </Link>{" "}
        <Link className="ar-btn" to="/articles/new?mode=link">
          Share a link
        </Link>
      </div>
    );
  return (
    <div className="ar-mine">
      {rows.map((a) => (
        <div className="ar-mine-row" key={a.id}>
          <div>
            <Link to={`/articles/${a.id}`}>
              <strong>{a.title}</strong>
            </Link>
            <div className="ar-muted">
              <span className={"ar-status " + a.status}>{STATUS_TEXT[a.status]}</span>
              {a.source ? ` · on ${a.source}` : ""} · {when(a.updated_at)}
              {a.status === "published" && ` · ${a.views} views · ♥ ${a.likes} · 💬 ${a.comments}`}
            </div>
            {a.status === "rejected" && a.reject_reason && <div className="ar-error small">Reason: {a.reject_reason}</div>}
          </div>
          <div className="ar-mine-actions">
            <button type="button" className="ar-btn" onClick={() => navigate(`/articles/${a.id}/edit`)}>
              Edit
            </button>
            <button type="button" className="ar-btn danger" onClick={() => remove(a)}>
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Feed() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "all";
  const tag = params.get("tag") || "";
  const field = params.get("field") || "";
  const sort = params.get("sort") || "new";
  const [q, setQ] = useState(params.get("q") || "");
  const [debQ, setDebQ] = useState(q);
  const [page, setPage] = useState({ key: null, rows: [], more: false });
  const [featured, setFeatured] = useState([]);
  const [error, setError] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const qkey = [tab, field, tag, debQ, sort].join("|");
  const rows = page.key === qkey ? page.rows : null;
  const more = page.key === qkey && page.more;

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const fetchPage = useCallback(
    (offset) =>
      supabase.rpc("articles_feed", {
        p_scope: tab === "following" ? "following" : "all",
        p_field: field || null,
        p_tag: tag || null,
        p_q: debQ || null,
        p_sort: sort,
        p_offset: offset,
      }),
    [tab, field, tag, debQ, sort],
  );

  useEffect(() => {
    if (tab === "mine") return undefined;
    let off = false;
    fetchPage(0).then(({ data, error: err }) => {
      if (off) return;
      setError(err ? "Could not load articles. Please try again." : "");
      const r = data ?? [];
      setPage({ key: qkey, rows: r, more: r.length === 12 });
    });
    return () => {
      off = true;
    };
  }, [tab, fetchPage, qkey]);

  useEffect(() => {
    supabase
      .rpc("articles_feed", { p_scope: "featured", p_offset: 0 })
      .then(({ data }) => setFeatured((data ?? []).slice(0, 3)));
  }, []);

  async function loadMore() {
    const { data, error: err } = await fetchPage(rows.length);
    if (err) return setError("Could not load articles. Please try again.");
    const r = data ?? [];
    setPage((p) => ({ ...p, rows: [...p.rows, ...r], more: r.length === 12 }));
  }

  const filtering = !!(field || tag || debQ);
  return (
    <Sidebar>
      <div className="ar-page">
        <div className="ar-top">
          <div>
            <h1 className="ar-h1">Articles</h1>
            <p className="ar-muted">Stories about real projects, written by DevUp learners.</p>
          </div>
          <div className="ar-top-actions">
            <button type="button" className="ar-btn" onClick={() => setRulesOpen(true)}>
              Article rules
            </button>
            <Link className="ar-btn primary" to="/articles/new">
              Write an article
            </Link>
          </div>
        </div>

        <div className="ar-tabs">
          {[
            ["all", "All"],
            ["following", "Following"],
            ["mine", "My articles"],
          ].map(([v, l]) => (
            <button key={v} type="button" className={tab === v ? "on" : ""} onClick={() => setParam("tab", v === "all" ? "" : v)}>
              {l}
            </button>
          ))}
        </div>

        {tab === "mine" ? (
          <Mine />
        ) : (
          <>
            <div className="ar-filters">
              <input type="search" value={q} placeholder="Search articles" onChange={(e) => { setQ(e.target.value); setParam("q", e.target.value.trim()); }} />
              <select value={field} onChange={(e) => setParam("field", e.target.value)}>
                <option value="">All fields</option>
                {FIELDS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select value={sort} onChange={(e) => setParam("sort", e.target.value === "new" ? "" : e.target.value)}>
                <option value="new">Newest</option>
                <option value="top">Most liked</option>
              </select>
              {tag && (
                <button type="button" className="ar-chip tag" onClick={() => setParam("tag", "")}>
                  #{tag} ✕
                </button>
              )}
            </div>

            {!filtering && tab === "all" && featured.length > 0 && (
              <section className="ar-featured">
                <h2>Featured</h2>
                <div className="ar-grid">
                  {featured.map((a) => (
                    <Card key={a.id} a={a} onTag={(tg) => setParam("tag", tg)} />
                  ))}
                </div>
              </section>
            )}

            {error && <p className="ar-error">{error}</p>}
            {rows === null ? (
              <p className="ar-muted">Loading…</p>
            ) : rows.length === 0 ? (
              <div className="ar-empty">
                <h2>{filtering ? "No articles match" : tab === "following" ? "Nothing from people you follow yet" : "No articles yet"}</h2>
                <p>{filtering ? "Try another search or field." : "Be the first: tell the story of a project you finished."}</p>
                {!filtering && (
                  <Link className="ar-btn primary" to="/articles/new">
                    Write an article
                  </Link>
                )}
              </div>
            ) : (
              <>
                <div className="ar-grid">
                  {rows.map((a) => (
                    <Card key={a.id} a={a} onTag={(tg) => setParam("tag", tg)} />
                  ))}
                </div>
                {more && (
                  <button type="button" className="ar-btn ghost center" onClick={loadMore}>
                    Load more
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
      {rulesOpen && <LegalModal doc={ARTICLE_RULES} onClose={() => setRulesOpen(false)} />}
    </Sidebar>
  );
}

/* ------------------------------------------------------------------ entry */
/* Public list for signed-out visitors and search engines (/explore). */
function Explore() {
  const [params, setParams] = useSearchParams();
  const field = params.get("field") || "";
  const [page, setPage] = useState({ key: null, rows: [], more: false });
  const rows = page.key === field ? page.rows : null;

  useEffect(() => {
    document.title = "Project stories by DevUp learners · DevUp";
    return () => {
      document.title = "DevUp";
    };
  }, []);
  useEffect(() => {
    let off = false;
    supabase.rpc("public_articles", { p_field: field || null, p_offset: 0 }).then(({ data }) => {
      if (!off) setPage({ key: field, rows: data ?? [], more: (data ?? []).length === 24 });
    });
    return () => {
      off = true;
    };
  }, [field]);
  async function loadMore() {
    const { data } = await supabase.rpc("public_articles", { p_field: field || null, p_offset: rows.length });
    setPage((p) => ({ ...p, rows: [...p.rows, ...(data ?? [])], more: (data ?? []).length === 24 }));
  }

  return (
    <div className="ar-public">
      <header className="ar-public-bar">
        <Link to="/" className="ar-public-logo">
          <Logo />
        </Link>
        <Link className="ar-btn primary" to="/signup">
          Join DevUp
        </Link>
      </header>
      <div className="ar-page">
        <h1 className="ar-h1">Project stories</h1>
        <p className="ar-muted">Real projects, written by people learning IT on DevUp.</p>
        <div className="ar-filters">
          <select value={field} onChange={(e) => setParams(e.target.value ? { field: e.target.value } : {}, { replace: true })}>
            <option value="">All fields</option>
            {FIELDS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        {rows === null ? (
          <p className="ar-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <div className="ar-empty">
            <h2>No articles yet</h2>
            <p>Be the first: finish a project and tell its story.</p>
            <Link className="ar-btn primary" to="/signup">
              Join DevUp
            </Link>
          </div>
        ) : (
          <>
            <div className="ar-grid">
              {rows.map((a) => (
                <Card key={a.id} a={a} pub onTag={() => {}} />
              ))}
            </div>
            {page.more && (
              <button type="button" className="ar-btn ghost center" onClick={loadMore}>
                Load more
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function Articles() {
  const { pathname } = useLocation();
  if (pathname === "/explore") return <Explore />;
  if (pathname.startsWith("/a/")) return <Reader pub />;
  if (pathname === "/articles/new" || pathname.endsWith("/edit")) return <Editor key={pathname} />;
  if (/^\/articles\/[^/]+$/.test(pathname)) return <Reader key={pathname} />;
  return <Feed />;
}

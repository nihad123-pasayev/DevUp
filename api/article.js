// Crawler version of a public article: link previews (Facebook, X, LinkedIn, WhatsApp, Telegram...)
// and search engines (Google, Bing...). vercel.json sends only bots here; people get the normal app.
// The data comes from the public RPC, so only published articles can appear.
// Both values are public (they are also inside the browser bundle). If Vercel does not hand the
// env vars to this function, the defaults below keep the public pages working.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "https://jyibpdyxpdzanknzqmwa.supabase.co";
const SUPABASE_KEY =
  process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_ya_R7Zc63Co5Zr9LXf-MEg_o6xBr_vp";
// New publishable keys (sb_publishable_...) are not JWTs, so they go only in the apikey header.
const rpcHeaders = () => ({
  apikey: SUPABASE_KEY,
  ...(String(SUPABASE_KEY).startsWith("eyJ") ? { Authorization: `Bearer ${SUPABASE_KEY}` } : {}),
  "Content-Type": "application/json",
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Very small Markdown to HTML for crawlers: headings, code blocks and paragraphs. Everything is escaped.
function bodyHtml(md) {
  const out = [];
  let code = null;
  let para = [];
  const flush = () => {
    if (para.length) out.push(`<p>${esc(para.join(" "))}</p>`);
    para = [];
  };
  for (const line of String(md || "").split("\n")) {
    if (line.trim().startsWith("```")) {
      if (code) {
        out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
        code = null;
      } else {
        flush();
        code = [];
      }
    } else if (code) code.push(line);
    else if (/^#{1,6}\s/.test(line)) {
      flush();
      const n = Math.min(Math.max(line.match(/^#+/)[0].length + 1, 2), 4);
      out.push(`<h${n}>${esc(line.replace(/^#+\s*/, ""))}</h${n}>`);
    } else if (!line.trim()) flush();
    else para.push(line.trim());
  }
  if (code) out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
  flush();
  return out.join("\n");
}

export default async function handler(req, res) {
  const id = String(req.query.id || "");
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const origin = `https://${host}`;
  let title = "DevUp";
  let description = "Learn IT from zero with DevUp.";
  let image = `${origin}/photos/logo.png`;
  let article = null;

  if (UUID.test(id) && SUPABASE_URL && SUPABASE_KEY) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_public_article`, {
        method: "POST",
        headers: rpcHeaders(),
        body: JSON.stringify({ p_id: id }),
      });
      if (!r.ok) console.error("article rpc failed", r.status, await r.text());
      const a = r.ok ? await r.json() : null;
      if (a) {
        article = a;
        title = `${a.title} · DevUp`;
        description = `${a.author_name}: ${a.summary || "A project story on DevUp."}`.slice(0, 200);
        if (a.cover_path) image = `${SUPABASE_URL}/storage/v1/object/public/article-covers/${a.cover_path}`;
      }
    } catch {
      /* fall back to the default card */
    }
  }

  const url = `${origin}/a/${UUID.test(id) ? id : ""}`;
  const ld = article && {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.summary || undefined,
    image: image,
    datePublished: article.published_at,
    author: { "@type": "Person", name: article.author_name },
    publisher: { "@type": "Organization", name: "DevUp" },
    mainEntityOfPage: url,
    keywords: (article.tags || []).join(", ") || undefined,
  };
  const content = article
    ? `<article><h1>${esc(article.title)}</h1>
<p>${esc(article.author_name)} · ${esc(article.field || "")}</p>
${
  article.external_url
    ? `<p>${esc(article.summary)}</p><p><a href="${esc(article.external_url)}" rel="nofollow ugc noopener">Read the full article on ${esc(article.source || "the author's site")}</a></p>`
    : bodyHtml(article.body)
}
<p><a href="${esc(origin)}/explore">More project stories on DevUp</a></p></article>`
    : `<a href="${esc(url)}">${esc(title)}</a>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.status(article ? 200 : 404).send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
${article ? "" : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="article">
<meta property="og:site_name" content="DevUp">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}
</head><body>${content}</body></html>`);
}

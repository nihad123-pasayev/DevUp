// Link preview for shared articles. Only crawlers (Facebook, X, LinkedIn, WhatsApp, Telegram...)
// are sent here by vercel.json; people get the normal app. The data comes from the public RPC.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export default async function handler(req, res) {
  const id = String(req.query.id || "");
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const origin = `https://${host}`;
  let title = "DevUp";
  let description = "Learn IT from zero with DevUp.";
  let image = `${origin}/photos/logo.png`;

  if (UUID.test(id) && SUPABASE_URL && SUPABASE_KEY) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_public_article`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: id }),
      });
      const a = r.ok ? await r.json() : null;
      if (a) {
        title = `${a.title} · DevUp`;
        description = `${a.author_name}: ${a.summary || "A project story on DevUp."}`.slice(0, 200);
        if (a.cover_path) image = `${SUPABASE_URL}/storage/v1/object/public/article-covers/${a.cover_path}`;
      }
    } catch {
      /* fall back to the default card */
    }
  }

  const url = `${origin}/a/${UUID.test(id) ? id : ""}`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.status(200).send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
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
</head><body><a href="${esc(url)}">${esc(title)}</a></body></html>`);
}

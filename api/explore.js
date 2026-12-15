// Crawler version of /explore: a plain list of published articles with links.
// vercel.json sends only bots here; people get the normal app.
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

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export default async function handler(req, res) {
  const origin = `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
  let rows = [];
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_articles`, {
        method: "POST",
        headers: rpcHeaders(),
        body: JSON.stringify({ p_field: null, p_offset: 0 }),
      });
      if (!r.ok) console.error("rpc failed", r.status, await r.text());
      rows = r.ok ? await r.json() : [];
    } catch (e) {
      console.error("rpc error", e);
      rows = [];
    }
  }
  const items = rows
    .map(
      (a) =>
        `<li><h2><a href="${esc(origin)}/a/${esc(a.id)}">${esc(a.title)}</a></h2><p>${esc(a.author_name)} · ${esc(a.field || "")}</p><p>${esc(a.summary)}</p></li>`,
    )
    .join("\n");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.status(200).send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Project stories by DevUp learners · DevUp</title>
<meta name="description" content="Real projects, written by people learning IT from zero on DevUp: web, backend, mobile, cybersecurity, data and AI.">
<link rel="canonical" href="${esc(origin)}/explore">
</head><body><h1>Project stories</h1><ul>${items}</ul><p><a href="${esc(origin)}/">DevUp</a></p></body></html>`);
}

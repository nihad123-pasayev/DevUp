// /sitemap.xml: the home page, the public article list and every published article.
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

export default async function handler(req, res) {
  const origin = `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
  let rows = [];
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_article_index`, {
        method: "POST",
        headers: rpcHeaders(),
        body: "{}",
      });
      if (!r.ok) console.error("rpc failed", r.status, await r.text());
      rows = r.ok ? await r.json() : [];
    } catch (e) {
      console.error("rpc error", e);
      rows = [];
    }
  }
  const urls = [`<url><loc>${origin}/</loc></url>`, `<url><loc>${origin}/explore</loc></url>`].concat(
    rows.map((a) => `<url><loc>${origin}/a/${a.id}</loc><lastmod>${new Date(a.updated_at).toISOString()}</lastmod></url>`),
  );
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`);
}

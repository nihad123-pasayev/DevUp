// @ts-nocheck
// Fetches today's IT news (Hacker News top stories + dev.to top articles of the day),
// stores them in public.it_news and removes everything from earlier days.
import { createClient } from "npm:@supabase/supabase-js@2";

const HN_COUNT = 12;
const DEVTO_COUNT = 8;
const MIN_GAP_MS = 30 * 60 * 1000; // ignore repeat calls within 30 minutes (the function is callable with the public anon key)

const safe = (s) => (s || "").replace(/\u0000/g, "").replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "");
const cut = (s, n) => Array.from(safe(s)).slice(0, n).join("");
const https = (u) => (typeof u === "string" && /^https:\/\//i.test(u) && u.length < 2000 ? u : null);

async function fromHackerNews() {
  const ids = await (await fetch("https://hacker-news.firebaseio.com/v0/topstories.json")).json();
  const top = ids.slice(0, 40);
  const items = await Promise.all(
    top.map((id) => fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json()).catch(() => null)),
  );
  const out = [];
  for (const it of items) {
    if (!it || it.type !== "story" || it.dead || it.deleted || !it.title) continue;
    const url = https(it.url) || `https://news.ycombinator.com/item?id=${it.id}`;
    out.push({
      source: "hackernews", external_id: String(it.id), title: cut(it.title, 300), url,
      summary: null, author: it.by ? cut(it.by, 60) : null, score: it.score || 0, comments: it.descendants || 0,
      published_at: new Date((it.time || 0) * 1000).toISOString(),
    });
    if (out.length >= HN_COUNT) break;
  }
  return out;
}

async function fromDevTo() {
  const res = await fetch(`https://dev.to/api/articles?top=1&per_page=${DEVTO_COUNT}`, { headers: { Accept: "application/json", "User-Agent": "DevUp news sync (devup-site.vercel.app)" } });
  if (!res.ok) throw new Error("devto " + res.status);
  const arr = await res.json();
  const out = [];
  for (const a of arr) {
    const url = https(a.url);
    if (!url || !a.title) continue;
    out.push({
      source: "devto", external_id: String(a.id), title: cut(a.title, 300), url,
      summary: a.description ? cut(a.description, 400) : null, author: a.user?.name ? cut(a.user.name, 60) : null,
      score: a.positive_reactions_count || 0, comments: a.comments_count || 0,
      published_at: new Date(a.published_timestamp || a.created_at || Date.now()).toISOString(),
    });
  }
  return out;
}

const json = (b, s = 200) => new Response(JSON.stringify(b, null, 2), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const started = new Date().toISOString();
  const ok = [], failed = [];
  const parts = await Promise.all(
    [["hackernews", fromHackerNews], ["devto", fromDevTo]].map(async ([name, fn]) => {
      try { const r = await fn(); ok.push(name); return r; } catch (e) { failed.push(name + ": " + e.message); return []; }
    }),
  );
  const rows = parts.flat();
  if (dry) return json({ dry: true, count: rows.length, ok, failed, sample: rows.slice(0, 5).map((r) => [r.source, r.title, r.url]) });
  if (!rows.length) return json({ error: "no news fetched", failed }, 502);

  const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  const { data: last } = await sb.from("it_news").select("fetched_at").order("fetched_at", { ascending: false }).limit(1);
  if (last?.[0] && Date.now() - new Date(last[0].fetched_at).getTime() < MIN_GAP_MS) return json({ skipped: "synced recently" });

  const { error } = await sb.from("it_news").upsert(rows.map((r) => ({ ...r, fetched_at: started })), { onConflict: "source,external_id" });
  if (error) return json({ error: error.message }, 500);
  // yesterday's news goes away: remove everything from a source that was not refreshed in this run
  for (const s of ok) await sb.from("it_news").delete().eq("source", s).lt("fetched_at", started);
  return json({ ok: true, count: rows.length, sourcesOk: ok, failed });
});

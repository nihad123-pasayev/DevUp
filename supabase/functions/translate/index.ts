// Translates English content text to az/ru/tr and caches every result in content_translations.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const LANGS = ["az", "ru", "tr"];
const MAX_TEXTS = 40;
const MAX_LEN = 12000;
const CHUNK = 1500;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function gtx(text: string, lang: string) {
  const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t&tl=" + lang + "&q=" + encodeURIComponent(text);
  const res = await fetch(url);
  if (!res.ok) throw new Error("google " + res.status);
  const data = await res.json();
  return (data[0] || []).map((p: string[]) => p[0]).join("");
}

async function translateText(text: string, lang: string) {
  if (text.length <= CHUNK) return gtx(text, lang);
  const parts: string[] = [];
  let cur = "";
  for (const piece of text.split(/(?<=[.!?])\s+/)) {
    if ((cur + " " + piece).length > CHUNK && cur) { parts.push(cur); cur = piece; }
    else cur = cur ? cur + " " + piece : piece;
  }
  if (cur) parts.push(cur);
  const out: string[] = [];
  for (const p of parts) out.push(await gtx(p.slice(0, CHUNK), lang));
  return out.join(" ");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { lang, texts } = await req.json();
    if (!LANGS.includes(lang)) return json({ error: "bad lang" }, 400);
    if (!Array.isArray(texts) || texts.length === 0 || texts.length > MAX_TEXTS) return json({ error: "bad texts" }, 400);
    if (texts.some((t) => typeof t !== "string" || t.length === 0 || t.length > MAX_LEN)) return json({ error: "bad text" }, 400);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const hashes = await Promise.all(texts.map(sha));
    const { data: hit } = await db.from("content_translations").select("src_hash,tr").eq("lang", lang).in("src_hash", hashes);
    const found = new Map<string, string>((hit || []).map((r: { src_hash: string; tr: string }) => [r.src_hash, r.tr]));

    const todo = hashes.map((h, i) => ({ h, i })).filter((x) => !found.has(x.h));
    const fresh: { lang: string; src_hash: string; src: string; tr: string }[] = [];
    for (let k = 0; k < todo.length; k += 4) {
      await Promise.all(todo.slice(k, k + 4).map(async ({ h, i }) => {
        try {
          const tr = await translateText(texts[i], lang);
          if (tr) { found.set(h, tr); fresh.push({ lang, src_hash: h, src: texts[i], tr }); }
        } catch (_) { /* leave this one in English */ }
      }));
    }
    if (fresh.length) await db.from("content_translations").upsert(fresh);
    return json({ translations: hashes.map((h) => found.get(h) ?? null) });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

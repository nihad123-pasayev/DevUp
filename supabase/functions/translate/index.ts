// Translates English lesson content to az/ru/tr with Gemini and caches every result
// in content_translations, so each text is translated only once per language.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const LANG_NAMES: Record<string, string> = { az: "Azerbaijani", ru: "Russian", tr: "Turkish" };
const MAX_TEXTS = 40;
const MAX_LEN = 12000;
const GROUP_CHARS = 5000;
const RETRY_STATUSES = [400, 429, 500, 503, 504];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

let lastError = "";

async function gemini(texts: string[], lang: string, apiKey: string): Promise<string[] | null> {
  const primary = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
  const models = [primary, "gemini-3.1-flash-lite", "gemini-3.6-flash"].filter((m, i, a) => a.indexOf(m) === i);
  const prompt =
    `Translate each English string in the JSON array below into ${LANG_NAMES[lang]}. ` +
    `These are parts of a beginner IT lesson. Use a friendly, informal tone addressing the learner directly. ` +
    `Do NOT translate or change: code, inline code, file names, URLs, commands, HTML tags, Markdown syntax, ` +
    `and technology/product names (HTML, CSS, JavaScript, React, Git, Node.js, etc.). Keep leading/trailing punctuation. ` +
    `Return a JSON array of exactly ${texts.length} strings in the same order.\n\n` + JSON.stringify(texts);
  const payload = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
      responseSchema: { type: "ARRAY", items: { type: "STRING" } },
      thinkingConfig: { thinkingLevel: "low" },
    },
  });
  for (const m of models) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: payload,
      });
    } catch (e) {
      lastError = "fetch " + String(e);
      continue;
    }
    if (!res.ok) {
      lastError = `gemini ${m} ${res.status}`;
      console.error("Gemini error", m, res.status, (await res.text()).slice(0, 200));
      if (!RETRY_STATUSES.includes(res.status)) return null;
      continue;
    }
    try {
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts ?? [];
      const text = parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? "").join("");
      const arr = JSON.parse(text);
      if (Array.isArray(arr) && arr.length === texts.length && arr.every((x) => typeof x === "string")) return arr;
      lastError = "length mismatch";
      return null;
    } catch (e) {
      lastError = "parse " + String(e);
      return null;
    }
  }
  return null;
}

// Try a group; if the answer is malformed, split it in halves.
async function translateGroup(texts: string[], lang: string, apiKey: string): Promise<(string | null)[]> {
  const out = await gemini(texts, lang, apiKey);
  if (out) return out;
  if (texts.length === 1) return [null];
  const mid = Math.ceil(texts.length / 2);
  return [...(await translateGroup(texts.slice(0, mid), lang, apiKey)), ...(await translateGroup(texts.slice(mid), lang, apiKey))];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return json({ error: "not configured" }, 500);
    const { lang, texts } = await req.json();
    if (!LANG_NAMES[lang]) return json({ error: "bad lang" }, 400);
    if (!Array.isArray(texts) || texts.length === 0 || texts.length > MAX_TEXTS) return json({ error: "bad texts" }, 400);
    if (texts.some((t) => typeof t !== "string" || t.length === 0 || t.length > MAX_LEN)) return json({ error: "bad text" }, 400);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const hashes = await Promise.all(texts.map(sha));
    const { data: hit, error: selErr } = await db.from("content_translations").select("src_hash,tr").eq("lang", lang).in("src_hash", hashes);
    if (selErr) console.error("select error:", selErr.message);
    const found = new Map<string, string>((hit || []).map((r: { src_hash: string; tr: string }) => [r.src_hash, r.tr]));

    // Missing texts, grouped by size, translated one group at a time (keeps Gemini rate low)
    const todo = hashes.map((h, i) => ({ h, i })).filter((x) => !found.has(x.h));
    const groups: { h: string; i: number }[][] = [];
    let cur: { h: string; i: number }[] = [];
    let size = 0;
    for (const item of todo) {
      if (cur.length && size + texts[item.i].length > GROUP_CHARS) { groups.push(cur); cur = []; size = 0; }
      cur.push(item);
      size += texts[item.i].length;
    }
    if (cur.length) groups.push(cur);

    const fresh: { lang: string; src_hash: string; src: string; tr: string }[] = [];
    for (const g of groups) {
      const res = await translateGroup(g.map((x) => texts[x.i]), lang, apiKey);
      g.forEach((x, k) => {
        const tr = res[k];
        if (tr && tr.trim()) { found.set(x.h, tr); fresh.push({ lang, src_hash: x.h, src: texts[x.i], tr }); }
      });
    }
    if (fresh.length) {
      const { error: upErr } = await db.from("content_translations").upsert(fresh);
      if (upErr) console.error("upsert error:", upErr.message);
    }
    return json({ translations: hashes.map((h) => found.get(h) ?? null), error: lastError || undefined });
  } catch (e) {
    console.error("fatal:", String(e));
    return json({ error: String(e) }, 500);
  }
});

// Admin lesson helper: lays out pasted theory like the other lessons, or drafts a quiz from it.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const FORMAT = `You format a programming lesson as Markdown. Keep EVERY word, number and code character exactly as written, in the same order. Do not add, remove, translate, fix or summarise anything, and do not invent headings.
You may only add Markdown:
- "## " before lines of the text that are clearly section titles, "### " before clear sub-titles (never "# "); the introduction before the first title stays without a heading
- "- " or "1. " for lists that are already lists
- triple backtick fences around code, keeping its indentation and line breaks, with one of these language names: html, css, javascript (not js), python, typescript, tsx, sql, bash, json, dart, yaml, text
- a line containing only [CODE_PLAYGROUND] directly above every javascript, html or python block that can run on its own in a browser (no imports, packages, files or server); it gives the block a Run button. Never put it above other blocks or above shown output
- inline backticks around code words
- "**" around words that the text already marks as important
- Markdown tables where the text is already a table
Return only the formatted lesson, with no introduction and no outer fence.`;

const quizPrompt = (n: number) => `Write ${n} multiple choice questions in English that check the lesson below. Use only what the lesson teaches. Each question has exactly 4 different options and one correct answer. If the lesson has code, make some questions about what code does, with the code in a fenced block inside the question.
Return a JSON array: [{"q": "question", "options": ["a","b","c","d"], "answer": 0, "why": "one or two sentences"}], where answer is the index of the correct option.`;

async function gemini(system: string, text: string, asJson: boolean) {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const models = [...new Set([Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash"])];
  let why = "no answer";
  for (const model of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: {
          temperature: asJson ? 0.4 : 0,
          maxOutputTokens: 32768,
          thinkingConfig: { thinkingLevel: "low" },
          ...(asJson ? { responseMimeType: "application/json" } : {}),
        },
      }),
    }).catch(() => null);
    if (!res?.ok) {
      why = `${model}: ${res?.status ?? "network error"}`;
      console.error("Gemini error", why);
      continue;
    }
    const data = await res.json();
    const cand = data?.candidates?.[0];
    // a cut-off answer would silently lose the end of the lesson
    if (cand?.finishReason && cand.finishReason !== "STOP") {
      why = `${model}: stopped (${cand.finishReason})`;
      continue;
    }
    const out = (cand?.content?.parts ?? [])
      .filter((p: { thought?: boolean }) => !p.thought)
      .map((p: { text?: string }) => p.text ?? "")
      .join("")
      .trim();
    if (out) return out;
  }
  throw new Error("AI did not answer (" + why + ")");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  // admin_overview() throws unless the caller is an admin with 2FA passed
  const guard = await userClient.rpc("admin_overview");
  if (guard.error) return json({ error: "Not allowed" }, 403);

  const p = await req.json().catch(() => ({}));
  const text = String(p.text ?? "").trim();
  if (text.length < 100) return json({ error: "Paste the lesson text first (at least 100 characters)" }, 400);
  if (text.length > 60000) return json({ error: "The text is too long" }, 400);

  try {
    if (p.action === "format") {
      const out = await gemini(FORMAT, text, false);
      return json({ text: out.replace(/^```(?:markdown|md)\n([\s\S]*)\n```$/, "$1") });
    }
    if (p.action === "quiz") {
      const n = Math.min(Math.max(Number(p.count) || 20, 5), 30);
      const raw = JSON.parse(await gemini(quizPrompt(n), text, true));
      // deno-lint-ignore no-explicit-any
      const quiz = (Array.isArray(raw) ? raw : []).flatMap((x: any) => {
        const ok = typeof x?.q === "string" && Array.isArray(x.options) && x.options.length === 4 &&
          Number.isInteger(x.answer) && x.answer >= 0 && x.answer < 4;
        if (!ok) return [];
        // models like to put the right answer in the same place, so shuffle
        const options = x.options.map(String);
        const right = options[x.answer];
        for (let i = options.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [options[i], options[j]] = [options[j], options[i]];
        }
        return [{ q: x.q, why: String(x.why ?? ""), answer: options.indexOf(right), options }];
      });
      return quiz.length ? json({ quiz }) : json({ error: "AI returned no usable questions, try again" }, 502);
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "AI failed" }, 502);
  }
});

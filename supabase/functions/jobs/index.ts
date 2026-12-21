import { createClient } from "npm:@supabase/supabase-js@2";
import { OFFER_SLOTS, WEEKLY_LIMIT, buildJob, configCheck, offerOf, payout } from "./gen.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};
// the week starts on Monday 00:00 UTC
const weekStart = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const MIN_SECONDS = 30;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await userClient.auth.getUser();
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  const uid = u.user.id;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: prof } = await db.from("simulator_profiles").select("field").eq("user_id", uid).maybeSingle();
  const field = prof?.field;
  if (!field) return json({ error: "Start the simulator first." }, 403);

  const body = await req.json().catch(() => ({}));
  const week = weekStart();
  const seedOf = (slot: number) => fnv(`${uid}|${week}|${slot}|${field}`);
  const clean = (j: Record<string, unknown>) => { const { ref: _r, ...rest } = j as { ref?: string }; return rest; };
  const withRef = (j: { kind: string; ref?: string }) => j; // sql jobs need the reference query in the browser to compare results

  if (body.action === "state") {
    const { data: mine } = await db.from("freelance_jobs").select("id, slot, status, title, client_name, kind, accepted_at, submitted_at, passed, total, coins, rep, week_start")
      .eq("user_id", uid).order("accepted_at", { ascending: false }).limit(60);
    const thisWeek = (mine ?? []).filter((j) => j.week_start === week);
    const offers = Array.from({ length: OFFER_SLOTS }, (_, slot) => {
      const taken = thisWeek.find((j) => j.slot === slot);
      return { slot, taken: taken ? { id: taken.id, status: taken.status } : null, offer: taken ? null : offerOf(field, seedOf(slot), slot % 3) };
    });
    const done = (mine ?? []).filter((j) => j.status !== "open");
    const stats = {
      jobs: done.length,
      paid: done.filter((j) => (j.coins ?? 0) > 0).length,
      coins: done.reduce((s, j) => s + (j.coins ?? 0), 0),
      rep: done.reduce((s, j) => s + (j.rep ?? 0), 0),
      quality: done.length ? Math.round((done.reduce((s, j) => s + (j.total ? j.passed / j.total : 0), 0) / done.length) * 100) : null,
    };
    return json({ field, week, limit: WEEKLY_LIMIT, used: thisWeek.length, offers, history: mine ?? [], stats });
  }

  if (body.action === "accept") {
    const slot = Number(body.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= OFFER_SLOTS) return json({ error: "Unknown offer." }, 400);
    const { count } = await db.from("freelance_jobs").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("week_start", week);
    if ((count ?? 0) >= WEEKLY_LIMIT) return json({ error: `You already took ${WEEKLY_LIMIT} jobs this week. New offers come on Monday.` }, 400);
    const seed = seedOf(slot);
    const j = buildJob(field, seed, slot % 3);
    const { data: row, error } = await db.from("freelance_jobs").insert({ user_id: uid, field, week_start: week, slot, seed, tpl: j.tpl, kind: j.kind, title: j.title, client_name: j.client.name }).select("id").single();
    if (error) return json({ error: "This offer is already taken." }, 400);
    return json({ id: row.id, job: withRef(j) });
  }

  if (body.action === "job") {
    const { data: row } = await db.from("freelance_jobs").select("*").eq("id", String(body.id)).eq("user_id", uid).maybeSingle();
    if (!row) return json({ error: "Job not found." }, 404);
    const j = buildJob(row.field, Number(row.seed), row.tpl);
    return json({ id: row.id, status: row.status, code: row.code, passed: row.passed, total: row.total, coins: row.coins, rep: row.rep, job: row.status === "open" ? withRef(j) : clean(j) });
  }

  if (body.action === "submit") {
    const { data: row } = await db.from("freelance_jobs").select("*").eq("id", String(body.id)).eq("user_id", uid).eq("status", "open").maybeSingle();
    if (!row) return json({ error: "This job is already delivered." }, 400);
    const code = String(body.code ?? "").slice(0, 20000);
    if (!code.trim()) return json({ error: "Write your solution first." }, 400);
    const waited = (Date.now() - new Date(row.accepted_at).getTime()) / 1000;
    if (waited < MIN_SECONDS) return json({ error: "Take some time to work on it before delivering." }, 400);
    const j = buildJob(row.field, Number(row.seed), row.tpl);
    const ids = j.reqs.map((r: { id: string }) => r.id);
    let passedIds: string[];
    if (j.kind === "config") passedIds = j.checks.filter((c: { id: string }) => configCheck(code, c)).map((c: { id: string }) => c.id);
    else passedIds = (Array.isArray(body.passed) ? body.passed : []).map(String).filter((x: string) => ids.includes(x));
    const passed = new Set(passedIds).size;
    const pay = payout(j, passed, ids.length);
    const status = pay.coins > 0 ? "done" : "rejected";
    const { error } = await db.from("freelance_jobs").update({ status, code, passed, total: ids.length, coins: pay.coins, rep: pay.rep, submitted_at: new Date().toISOString() }).eq("id", row.id).eq("status", "open");
    if (error) return json({ error: "Could not save the delivery." }, 500);
    await db.from("sim_events").insert({ user_id: uid, kind: "freelance", rep: pay.rep, coins: pay.coins });
    return json({ status, passed, total: ids.length, passedIds, coins: pay.coins, rep: pay.rep });
  }

  return json({ error: "Unknown action" }, 400);
});

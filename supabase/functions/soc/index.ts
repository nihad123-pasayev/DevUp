import { createClient } from "npm:@supabase/supabase-js@2";
import { grade, makeCase } from "./gen.ts";
import { DURATION, evaluate, makeLive } from "./live.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const REWARDED_PER_DAY = 3;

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
  if (prof?.field !== "Cybersecurity") return json({ error: "SOC Center is for the Cybersecurity simulator." }, 403);

  const body = await req.json().catch(() => ({}));
  const since = new Date(); since.setUTCHours(0, 0, 0, 0);
  const rewardedToday = async () =>
    (await db.from("sim_events").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", "soc").gte("created_at", since.toISOString())).count ?? 0;
  const openCase = async () =>
    (await db.from("soc_cases").select("id, tier, view").eq("user_id", uid).eq("kind", "case").is("graded_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle()).data;

  if (body.action === "state") {
    const { data: history } = await db.from("soc_cases").select("id, tier, kind, score, rep, coins, graded_at, view->title").eq("user_id", uid)
      .not("graded_at", "is", null).order("graded_at", { ascending: false }).limit(8);
    return json({ open: await openCase(), history: history ?? [], rewarded_today: await rewardedToday(), limit: REWARDED_PER_DAY });
  }

  if (body.action === "new") {
    const cur = await openCase();
    if (cur) return json({ open: cur });
    const { data: units } = await userClient.rpc("sim_my_units");
    const n = Number(units ?? 0);
    const tier = n >= 8 ? 3 : n >= 5 ? 2 : 1;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const { view, key } = makeCase(seed, tier);
    const { data: row, error } = await db.from("soc_cases").insert({ user_id: uid, tier, view, key }).select("id, tier, view").single();
    if (error) return json({ error: "Could not create the case." }, 500);
    return json({ open: row });
  }

  const unitsTier = async () => {
    const { data: units } = await userClient.rpc("sim_my_units");
    const n = Number(units ?? 0);
    return n >= 8 ? 3 : n >= 5 ? 2 : 1;
  };
  const reward = async (s: number, win: boolean) => {
    const ok = (await rewardedToday()) < REWARDED_PER_DAY;
    const rep = ok ? (win ? (s >= 85 ? 50 : s >= 70 ? 30 : s >= 50 ? 15 : 5) : -20) : 0;
    const coins = ok ? Math.round(s / 4) : 0;
    return { ok, rep, coins };
  };

  if (body.action === "live_new") {
    await db.from("soc_cases").delete().eq("user_id", uid).eq("kind", "live").is("graded_at", null);
    const tier = await unitsTier();
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const { data: row, error } = await db.from("soc_cases").insert({ user_id: uid, tier, kind: "live", view: { seed, tier }, key: {} }).select("id, tier, view, created_at").single();
    if (error) return json({ error: "Could not start the incident." }, 500);
    return json({ live: row });
  }

  if (body.action === "live_grade") {
    const { data: row } = await db.from("soc_cases").select("id, tier, view, created_at").eq("id", String(body.id)).eq("user_id", uid).eq("kind", "live").is("graded_at", null).maybeSingle();
    if (!row) return json({ error: "This incident is already closed." }, 400);
    const elapsed = Math.floor((Date.now() - new Date(row.created_at).getTime()) / 1000);
    const types = ["block_ip", "disable_account", "isolate_host", "kill_process", "remove_persistence", "restart", "mistake", "kill_legit", "hint"];
    const acts = (Array.isArray(body.actions) ? body.actions : []).slice(0, 150)
      .map((a: { t: unknown; type: unknown; target: unknown; reason?: unknown }) => ({ t: Math.floor(Number(a.t)), type: String(a.type), target: String(a.target).slice(0, 60), reason: a.reason ? String(a.reason).slice(0, 80) : undefined }))
      .filter((a: { t: number; type: string }) => Number.isFinite(a.t) && a.t >= 0 && a.t <= DURATION && a.t <= elapsed + 5 && types.includes(a.type));
    const S = makeLive(row.view.seed, row.tier);
    const res = evaluate(S, acts);
    if (res.doneAt > elapsed + 5) return json({ error: "The incident was not played in real time." }, 400);
    const rw = await reward(res.score, res.outcome === "stopped");
    const { error } = await db.from("soc_cases").update({ graded_at: new Date().toISOString(), score: res.score, rep: rw.rep, coins: rw.coins }).eq("id", row.id).is("graded_at", null);
    if (error) return json({ error: "Could not save the result." }, 500);
    if (rw.ok && (rw.rep || rw.coins)) await db.from("sim_events").insert({ user_id: uid, kind: "soc", rep: rw.rep, coins: rw.coins });
    return json({ result: res, rep: rw.rep, coins: rw.coins, rewarded: rw.ok });
  }

  if (body.action === "grade") {
    const { data: row } = await db.from("soc_cases").select("id, key, tier").eq("id", String(body.id)).eq("user_id", uid).eq("kind", "case").is("graded_at", null).maybeSingle();
    if (!row) return json({ error: "This case is already closed." }, 400);
    const res = grade(row.key, body.answers ?? {});
    const s = res.score;
    const rewarded = (await rewardedToday()) < REWARDED_PER_DAY;
    const rep = rewarded ? (s >= 85 ? 40 : s >= 70 ? 25 : s >= 50 ? 10 : s >= 30 ? 0 : -15) : 0;
    const coins = rewarded ? Math.round(s / 5) : 0;
    const { error } = await db.from("soc_cases").update({ graded_at: new Date().toISOString(), score: s, rep, coins }).eq("id", row.id).is("graded_at", null);
    if (error) return json({ error: "Could not save the result." }, 500);
    if (rewarded && (rep || coins)) await db.from("sim_events").insert({ user_id: uid, kind: "soc", rep, coins });
    return json({ result: res, rep, coins, rewarded });
  }
  return json({ error: "Unknown action" }, 400);
});

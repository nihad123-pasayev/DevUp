import { createClient } from "npm:@supabase/supabase-js@2";
import { grade, makeCase } from "./gen.ts";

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
    (await db.from("soc_cases").select("id, tier, view").eq("user_id", uid).is("graded_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle()).data;

  if (body.action === "state") {
    const { data: history } = await db.from("soc_cases").select("id, tier, score, rep, coins, graded_at, view->title").eq("user_id", uid)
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

  if (body.action === "grade") {
    const { data: row } = await db.from("soc_cases").select("id, key, tier").eq("id", String(body.id)).eq("user_id", uid).is("graded_at", null).maybeSingle();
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

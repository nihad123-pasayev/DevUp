import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
// the step goes to the function log only, never to the caller; no names or codes are logged
const denied = (step: string) => {
  console.log("admin-login denied:", step);
  return json({ error: "Wrong username or code, or too many tries (wait 15 minutes)." }, 401);
};

// Public on purpose: it does its own check (username + code, with a lock) before giving a session
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const { username, code } = await req.json().catch(() => ({}));
  if (typeof username !== "string" || typeof code !== "string" || code.length > 100) return denied("bad-body");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: id, error } = await admin.rpc("admin_check_login", { p_username: username, p_code: code });
  if (error) {
    console.log("admin-login rpc error:", error.code, error.message);
    return json({ error: "Login is not set up" }, 500);
  }
  if (!id) return denied("check-returned-null");

  const { data: u } = await admin.auth.admin.getUserById(id);
  if (!u?.user?.email) return denied("no-user-email");
  // no email is sent: the one-time token goes straight back to the panel
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
  if (link.error) return json({ error: "Could not sign in" }, 500);
  return json({ token_hash: link.data.properties.hashed_token });
});

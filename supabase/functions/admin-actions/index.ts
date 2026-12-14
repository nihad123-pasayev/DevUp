import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.14";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (error: string, status = 400) => json({ error }, status);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DAY = 86400000;

// deno-lint-ignore no-explicit-any
type Row = any;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("POST only", 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  // admin_overview() throws unless the caller is an admin with 2FA passed
  const guard = await userClient.rpc("admin_overview");
  if (guard.error) return fail("Not allowed", 403);
  const { data: me } = await userClient.auth.getUser();

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const log = (action: string, detail: unknown) =>
    db.from("admin_audit").insert({ admin_id: me?.user?.id, action, detail });
  const p = await req.json().catch(() => ({}));

  if (p.action === "certificates") {
    const { data, error } = await db
      .from("certificates")
      .select("code, user_id, recipient_name, issued_at, revoked_at, roadmap:roadmaps(title)")
      .order("issued_at", { ascending: false })
      .limit(1000);
    return error ? fail("Could not read certificates", 500) : json({ rows: data });
  }

  if (p.action === "revoke" || p.action === "restore") {
    const { data, error } = await db
      .from("certificates")
      .update({ revoked_at: p.action === "revoke" ? new Date().toISOString() : null })
      .eq("code", String(p.code))
      .select("code");
    if (error || !data?.length) return fail("Certificate not found", 404);
    await log(p.action + "_certificate", { code: p.code });
    return json({ ok: true });
  }

  if (p.action === "resend") {
    const user = Deno.env.get("GMAIL_USER");
    const pass = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
    const site = (Deno.env.get("SITE_URL") || "").replace(/\/$/, "");
    if (!user || !pass || !site) return fail("Email secrets are not set", 500);
    const { data: c } = await db
      .from("certificates")
      .select("user_id, recipient_name, revoked_at, roadmap:roadmaps(title)")
      .eq("code", String(p.code))
      .maybeSingle();
    if (!c) return fail("Certificate not found", 404);
    if (c.revoked_at) return fail("This certificate is revoked");
    const { data: u } = await db.auth.admin.getUserById(c.user_id);
    const to = u?.user?.email;
    if (!to) return fail("This user has no email");
    const road = (c as Row).roadmap?.title ?? "DevUp";
    const name = (c.recipient_name || "DevUp Learner").split(" ")[0];
    const link = `${site}/certificates`;
    const subject = `Your ${road} certificate`;
    const transporter = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    let error: string | null = null;
    try {
      await transporter.sendMail({
        from: `"DevUp" <${user}>`,
        to,
        subject,
        text: `Hi ${name}, your ${road} certificate is here: ${link}`,
        html: `<p>Hi ${esc(name)},</p><p>Your <b>${esc(road)}</b> certificate is here:</p><p><a href="${esc(link)}">${esc(link)}</a></p><p>DevUp</p>`,
      });
    } catch (e) {
      error = String(e).slice(0, 300);
    }
    await db.from("email_log").insert({ to_email: to, subject, status: error ? "failed" : "sent", error, sent_by: me?.user?.id });
    if (error) return fail("The email could not be sent", 502);
    await log("resend_certificate", { code: p.code });
    return json({ ok: true });
  }

  if (p.action === "announce") {
    const title = String(p.title || "").trim();
    const body = String(p.body || "").trim();
    const link = String(p.link || "").trim();
    const audience = String(p.audience || "all");
    if (title.length < 3 || title.length > 100 || body.length < 3 || body.length > 400) return fail("Write a title and a message");
    if (link && (!link.startsWith("/") || link.startsWith("//"))) return fail("The link must be a page of the site, for example /lessons");

    const users: Row[] = [];
    for (let offset = 0; offset < 5000; offset += 50) {
      const { data, error } = await userClient.rpc("admin_users", { p_search: "", p_filter: "all", p_offset: offset });
      if (error) return fail("Could not read users", 500);
      users.push(...data.rows);
      if (users.length >= data.total || !data.rows.length) break;
    }
    const older = (v: string, days: number) => Date.now() - new Date(v).getTime() > days * DAY;
    const picked = users.filter((u) => {
      if (audience === "all") return true;
      if (audience === "inactive7") return older(u.last_active ?? u.created_at, 7);
      if (audience === "new_week") return !older(u.created_at, 7);
      if (audience.startsWith("field:")) return (u.fields ?? []).includes(audience.slice(6));
      return false;
    });
    if (!picked.length) return fail("Nobody is in this group");
    const { error } = await db.from("notifications").insert(
      picked.map((u) => ({ user_id: u.id, type: "update", title, body, data: link ? { link } : {} })),
    );
    if (error) return fail("Could not send", 500);
    await log("announce", { title, body, audience, users: picked.length });
    return json({ sent: picked.length });
  }

  if (p.action === "history") {
    const { data, error } = await db
      .from("admin_audit")
      .select("id, detail, created_at")
      .eq("action", "announce")
      .order("id", { ascending: false })
      .limit(50);
    return error ? fail("Could not read the history", 500) : json({ rows: data });
  }

  if (p.action === "banner") {
    const message = String(p.message || "").trim();
    const active = p.active === true;
    if (message.length > 200) return fail("At most 200 characters");
    if (active && !message) return fail("Write the message first");
    const { error } = await db.from("site_banner").upsert({ id: true, message, active, updated_at: new Date().toISOString() });
    if (error) return fail("The banner table is missing. Run the SQL first.", 500);
    await log("banner", { message, active });
    return json({ ok: true });
  }

  return fail("Unknown action");
});

import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.14";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await userClient.auth.getUser();
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  // admin_overview() throws unless the caller is an admin with 2FA passed
  const guard = await userClient.rpc("admin_overview");
  if (guard.error) return json({ error: "Not allowed" }, 403);

  const gmailUser = Deno.env.get("GMAIL_USER");
  const gmailPass = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
  if (!gmailUser || !gmailPass) return json({ error: "Email secrets are not set" }, 500);

  const { userId, subject, message } = await req.json().catch(() => ({}));
  const title = String(subject || "").replace(/[\r\n]+/g, " ").trim();
  const text = String(message || "").trim();
  if (title.length < 3 || title.length > 150 || text.length < 3 || text.length > 5000)
    return json({ error: "Subject (3-150) and message (3-5000) are required" }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const emails: string[] = [];
  if (userId) {
    const { data } = await admin.auth.admin.getUserById(userId);
    if (data?.user?.email) emails.push(data.user.email);
  } else {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 201 });
    if (error) return json({ error: "Could not read users" }, 500);
    // Gmail has a daily limit, so a bulk send is capped
    if (data.users.length > 200) return json({ error: "More than 200 users: use a mail service" }, 400);
    for (const x of data.users) if (x.email) emails.push(x.email);
  }
  if (!emails.length) return json({ error: "No recipient" }, 400);

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: gmailUser, pass: gmailPass },
  });

  let sent = 0;
  for (const to of emails) {
    let error: string | null = null;
    try {
      await transporter.sendMail({ from: `"DevUp" <${gmailUser}>`, to, subject: title, text });
      sent++;
    } catch (e) {
      error = String(e).slice(0, 300);
    }
    await admin.from("email_log").insert({
      to_email: to, subject: title, status: error ? "failed" : "sent", error, sent_by: u.user.id,
    });
  }
  return json({ sent, failed: emails.length - sent });
});

import { createClient } from "npm:@supabase/supabase-js@2";
import { ImapFlow } from "npm:imapflow@1";
import { simpleParser } from "npm:mailparser@3";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Shows the newest letters of the support inbox. It only reads: nothing is marked, moved or deleted.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  // admin_overview() throws unless the caller is an admin with 2FA passed
  const guard = await userClient.rpc("admin_overview");
  if (guard.error) return json({ error: "Not allowed" }, 403);

  const user = Deno.env.get("SUPPORT_GMAIL_USER");
  const pass = (Deno.env.get("SUPPORT_GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
  if (!user || !pass) return json({ error: "Add SUPPORT_GMAIL_USER and SUPPORT_GMAIL_APP_PASSWORD to the function secrets" }, 500);

  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user, pass }, logger: false });
  client.on("error", (e: Error) => console.log("imap error:", e.message));
  try {
    await client.connect();
    const box = await client.mailboxOpen("INBOX", { readOnly: true });
    const mails = [];
    if (box.exists) {
      const range = `${Math.max(1, box.exists - 19)}:*`;
      for await (const m of client.fetch(range, { uid: true, flags: true, envelope: true, source: { maxLength: 100000 } })) {
        const parsed = await simpleParser(m.source);
        const from = m.envelope.from?.[0] ?? {};
        mails.push({
          id: m.uid,
          from: from.name || from.address || "Unknown",
          address: from.address ?? "",
          subject: m.envelope.subject || "(no subject)",
          date: m.envelope.date,
          unread: !m.flags.has("\\Seen"),
          text: (parsed.text || "").trim().slice(0, 4000),
        });
      }
    }
    await client.logout();
    return json({ mails: mails.reverse() });
  } catch (e) {
    console.log("admin-read-mail failed:", (e as Error).message);
    client.close();
    const auth = (e as { authenticationFailed?: boolean }).authenticationFailed;
    return json({ error: auth ? "Gmail refused the login. Check the two SUPPORT_ secrets." : "Could not read the mailbox" }, 502);
  }
});

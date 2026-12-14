// Things that are different inside the Windows desktop app (see desktop/).
import { createClient } from "@supabase/supabase-js";
import { supabase } from "./supabaseclient.js";

const bridge = typeof window !== "undefined" ? window.devupDesktop : undefined;
export const isDesktop = !!bridge;

export const DOWNLOAD_URL = "https://github.com/nihad123-pasayev/DevUp/releases/latest/download/DevUp-Setup.exe";
export const canDownload = !isDesktop && /Windows/.test(navigator.userAgent);

const KEY = "devup-desktop-oauth";
let client = null;
// Google and GitHub sign-in happens in the real browser. PKCE: the code that comes back
// is useless without the secret this window keeps.
const oauth = () =>
  (client ||= createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: { flowType: "pkce", storageKey: KEY, detectSessionInUrl: false, autoRefreshToken: false },
  }));

export async function desktopOAuth(provider) {
  const { data, error } = await oauth().auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/desktop-auth.html`, skipBrowserRedirect: true },
  });
  if (!error) bridge.openExternal(data.url);
  return { error };
}

async function finish(code) {
  const { data, error } = await oauth().auth.exchangeCodeForSession(code);
  if (error || !data.session) return;
  await supabase.auth.setSession(data.session);
  // no signOut here: it would end the session that was just handed over
  localStorage.removeItem(KEY);
  window.location.assign("/");
}

bridge?.onAuthCode(finish);

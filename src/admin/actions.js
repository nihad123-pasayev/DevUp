import { supabase } from "../supabaseclient";

/* One call to the admin-actions (or another admin) function; returns { data } or { error }. */
export async function callAdmin(body, fn = "admin-actions") {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (!error) return { data };
  const answer = await error.context?.json?.().catch(() => null);
  return { error: answer?.error ?? answer?.message ?? error.message };
}

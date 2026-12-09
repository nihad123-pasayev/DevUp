import { supabase } from "../supabaseclient";

export const OPEN_EVENT = "devup:dictionary";

// Any page can call this to open the dictionary (optionally with a word already typed).
export function openDictionary(query = "") {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { query } }));
}

// Looks a word up for the lesson pop-up: exact term or alias, also tries the singular form.
export async function lookupTerm(word) {
  const w = word.trim();
  if (!w || w.length > 40 || /\n/.test(w)) return null;
  let { data } = await supabase.rpc("get_term", { p_q: w });
  if (!data?.length && /s$/i.test(w) && w.length > 3) {
    ({ data } = await supabase.rpc("get_term", { p_q: w.slice(0, -1) }));
  }
  return data?.[0] ?? null;
}

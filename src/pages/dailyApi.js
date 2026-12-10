import { supabase } from "../supabaseclient";

export const OPEN_DAILY = "devup:daily";
export const DAILY_CHANGED = "devup:daily-changed";

// Any page can open the daily challenges window.
export function openDaily() {
  window.dispatchEvent(new Event(OPEN_DAILY));
}

export function dailyChanged() {
  window.dispatchEvent(new Event(DAILY_CHANGED));
}

// Today's three challenges for the signed-in user (created on the first call of the day).
export async function loadDaily() {
  const { data, error } = await supabase.rpc("get_daily_challenges");
  if (error) return null;
  return data;
}

export async function finishChallenge(slot) {
  const { data, error } = await supabase.rpc("complete_challenge", { p_slot: slot });
  if (error) return null;
  return data;
}

// Swap an unfinished task for another one of the same level (first one each day is free).
export async function skipChallenge(slot) {
  const { data, error } = await supabase.rpc("skip_challenge", { p_slot: slot });
  if (error) return null;
  return data;
}

export async function loadHistory() {
  const { data, error } = await supabase.rpc("get_my_challenge_history", { p_limit: 90 });
  if (error) return null;
  return data;
}

export async function loadPractice(id) {
  const { data, error } = await supabase.rpc("get_challenge_practice", { p_id: id });
  if (error) return null;
  return data;
}

export async function loadStats() {
  const { data, error } = await supabase.rpc("get_my_challenge_stats");
  if (error) return null;
  return data;
}

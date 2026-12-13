// Which days are rest days, for timers that must stand still on them.
import { supabase } from "../../supabaseclient.js";

let cache = null;

export function loadRestRows() {
  cache ||= supabase
    .from("rest_days")
    .select("effective_from,days")
    .order("effective_from", { ascending: false })
    .then(({ data }) => data || []);
  return cache;
}

export function forgetRestRows() {
  cache = null;
}

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// rows are newest first; without a setting, Sunday is the rest day
export function isRestDay(date, rows) {
  const row = rows.find((r) => r.effective_from <= iso(date));
  return (row ? row.days : [0]).includes(date.getDay());
}

// milliseconds between two moments, not counting rest days
export function workingMs(from, to, rows) {
  let sum = 0;
  let at = from;
  while (at < to) {
    const day = new Date(at);
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    if (!isRestDay(day, rows)) sum += Math.min(end, to) - at;
    at = end;
  }
  return sum;
}

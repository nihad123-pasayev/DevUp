import { useEffect, useState } from "react";
import { supabase } from "../supabaseclient";
import { getOnline, subscribeOnline } from "../presence";

/* All users (admin_users gives 50 at a time), so every dashboard card can filter them. */
export function useAllUsers() {
  const [state, setState] = useState({ data: [], error: "", loading: true });
  useEffect(() => {
    let off = false;
    (async () => {
      const rows = [];
      for (let offset = 0; offset < 5000; offset += 50) {
        const { data, error } = await supabase.rpc("admin_users", { p_search: "", p_filter: "all", p_offset: offset });
        if (off) return;
        if (error) return setState({ data: [], error: error.message, loading: false });
        rows.push(...data.rows);
        if (rows.length >= data.total || !data.rows.length) break;
      }
      setState({ data: rows, error: "", loading: false });
    })();
    return () => {
      off = true;
    };
  }, []);
  return state;
}

export function useOnline() {
  const [online, setOnline] = useState(() => new Set(getOnline()));
  useEffect(() => subscribeOnline(() => setOnline(new Set(getOnline()))), []);
  return online;
}

const DAY = 86400000;
const since = (value, days) => !!value && Date.now() - new Date(value).getTime() < days * DAY;

export const FILTERS = [
  ["all", "All", () => true],
  ["online", "Online now", (u, online) => online.has(u.id)],
  ["new_day", "New today", (u) => since(u.created_at, 1)],
  ["new_week", "New this week", (u) => since(u.created_at, 7)],
  ["new_month", "New this month", (u) => since(u.created_at, 30)],
  ["active_day", "Active today", (u) => since(u.last_active, 1)],
  ["active_week", "Active this week", (u) => since(u.last_active, 7)],
  ["active_month", "Active this month", (u) => since(u.last_active, 30)],
  ["inactive7", "Inactive 7+ days", (u) => !since(u.last_active ?? u.created_at, 7)],
  ["inactive30", "Inactive 30+ days", (u) => !since(u.last_active ?? u.created_at, 30)],
  ["blocked", "Blocked", (u) => u.blocked],
];

export const nameOf = (u) => u.full_name || u.username || "No name";

// What the signed-in learner is wearing, shared by every part of the app.
import { useSyncExternalStore } from "react";
import { supabase } from "../supabaseclient.js";
import { THEMES } from "./catalog.js";
import "./cosmetics.css";

let mine = {};
const subs = new Set();
const subscribe = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

function publish(next) {
  mine = next;
  const el = document.documentElement;
  const theme = THEMES[next.editor];
  if (theme) {
    el.dataset.editorTheme = next.editor;
    for (const [key, value] of Object.entries(theme)) el.style.setProperty(`--ed-${key}`, value);
  } else {
    delete el.dataset.editorTheme;
  }
  subs.forEach((fn) => fn());
}

// { userId: { slot: itemId } }
export async function cosmeticsFor(ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  const { data } = await supabase.rpc("cosmetics_for", { p_ids: list });
  const out = {};
  for (const row of data || []) (out[row.user_id] ||= {})[row.slot] = row.item_id;
  return out;
}

export async function loadCosmetics() {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return publish({});
  publish((await cosmeticsFor([uid]))[uid] || {});
}

// supabase must not be awaited inside the auth callback
supabase.auth.onAuthStateChange((event) => {
  if (event !== "TOKEN_REFRESHED") setTimeout(loadCosmetics, 0);
});

export function useCosmetics() {
  return useSyncExternalStore(subscribe, () => mine);
}

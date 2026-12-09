// Online status via Supabase Realtime Presence.
// One shared channel for the whole app: the Sidebar starts it once, and it
// survives page changes. The presence key is the user id.
import { supabase } from "./supabaseclient.js";

let channel = null;
let uid = null;
let subscribed = false;
let wantTrack = true;
let online = new Set();
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

function sync() {
  if (!channel) return;
  online = new Set(Object.keys(channel.presenceState()));
  emit();
}

async function applyTracking() {
  if (!channel || !subscribed) return;
  if (wantTrack) await channel.track({ at: Date.now() });
  else await channel.untrack();
}

export function startPresence(userId, track = true) {
  wantTrack = track;
  if (channel && uid === userId) {
    applyTracking();
    return;
  }
  stopPresence();
  uid = userId;
  channel = supabase.channel("online", { config: { presence: { key: userId } } });
  channel.on("presence", { event: "sync" }, sync).subscribe((status) => {
    if (status === "SUBSCRIBED") {
      subscribed = true;
      applyTracking();
    }
  });
}

export function setShowOnline(track) {
  wantTrack = track;
  applyTracking();
}

export function stopPresence() {
  if (channel) supabase.removeChannel(channel);
  channel = null;
  uid = null;
  subscribed = false;
  online = new Set();
  emit();
}

export const subscribeOnline = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
export const getOnline = () => online;

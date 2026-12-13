// Break reminder: settings and the time spent on the site, kept on this device.
const PREFS_KEY = "devup-break-prefs";
const TIME_KEY = "devup-break-time";

export const INTERVALS = [30, 45, 60, 90];
export const BREAK_MINUTES = 5;
export const LATER_MINUTES = 15;
// a longer silence than this means the computer slept or the site was closed
const AWAY_MS = 10 * 60 * 1000;

function read(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key)) };
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage not available */
  }
}

let state = { ...read(PREFS_KEY, { enabled: true, minutes: 60 }), asked: false };
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getState = () => state;

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

export function setBreakPrefs(patch) {
  set(patch);
  write(PREFS_KEY, { enabled: state.enabled, minutes: state.minutes });
}

// "Take a break now" in Settings
export const askBreak = (asked) => set({ asked });

// Adds the time since the last tick while the page is on screen. Returns the total.
export function tick(now = Date.now()) {
  const time = read(TIME_KEY, { used: 0, last: now });
  const gap = now - time.last;
  if (gap > AWAY_MS || gap < 0) write(TIME_KEY, { used: 0, last: now });
  else if (document.visibilityState === "visible") write(TIME_KEY, { used: time.used + gap, last: now });
  return read(TIME_KEY, { used: 0, last: now }).used;
}

export function restartTime() {
  write(TIME_KEY, { used: 0, last: Date.now() });
}

// ask again after `minutes`
export function postpone(minutes) {
  const used = Math.max(0, state.minutes - minutes) * 60 * 1000;
  write(TIME_KEY, { used, last: Date.now() });
}

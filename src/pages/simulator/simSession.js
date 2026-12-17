// What was on the screen, kept for this tab only: a refresh continues from here.
// It is a screen lock like the lock screen itself, the data stays protected by the database.
const KEY = "devup-sim-screen";

export function readScreen(uid) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    return saved && saved.uid === uid ? saved : {};
  } catch {
    return {};
  }
}

export function saveScreen(uid, patch) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...readScreen(uid), ...patch, uid }));
  } catch {
    /* storage blocked: a refresh shows the lock screen */
  }
}

export function clearScreen() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

// Known before the session is read, so a refresh does not flash the normal site
export function hasScreen() {
  try {
    return !!sessionStorage.getItem(KEY);
  } catch {
    return false;
  }
}

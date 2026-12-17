// sessionStorage lives as long as the tab: a refresh keeps the panel open, a new visit asks the code again
const KEY = "devup-admin-open";
let memory = false;

export function isUnlocked() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return memory;
  }
}

export function setUnlocked(open) {
  memory = open;
  try {
    if (open) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage is blocked: the unlock lasts until the page reloads
  }
}

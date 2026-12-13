// Lessons səhifəsində harada qaldığımız (sahə, bölmə, açıq dərs, sürüşmə)
const KEY = "lp-place";

export function readPlace() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function savePlace(patch) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readPlace(), ...patch }));
  } catch {
    /* localStorage əlçatmazdır */
  }
}

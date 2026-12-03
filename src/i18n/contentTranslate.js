// Bazadan gələn ingiliscə məzmunu (dərs, quiz, lab, layihə, resurs) seçilmiş dilə
// brauzerdə avtomatik tərcümə edir. Kod/texniki hissələr (SELECTOR) və artıq tərcümə
// olunmuş interfeys mətnləri toxunulmaz qalır. Nəticələr localStorage-də keşlənir.
import { SELECTOR as PROTECTED } from "./protectCode";
import { dictionaries } from "./translate";

const ROOTS = ".lessons-page, .lp-shell, .lp-main, .pp, .cp-shell, .fx-page, .projects-page, .resources-page";
const CACHE_KEY = "devup-trc-";
const MAX_CACHE_CHARS = 1500000;
const ENDPOINT = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t&tl=";

let lang = "en";
let uiValues = new Set();
let cache = {};
let cacheDirty = false;
let observer = null;
let timer = null;
let failures = 0;
let pausedUntil = 0;
let active = 0;
const originals = new Map(); // textNode -> original English text
const applied = new Map(); // textNode -> translated text we wrote
const pending = new Set();
const queue = [];

function loadCache(l) {
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY + l) || "{}"); } catch { cache = {}; }
}
function saveCache() {
  if (!cacheDirty) return;
  cacheDirty = false;
  try {
    const s = JSON.stringify(cache);
    if (s.length > MAX_CACHE_CHARS) { cache = {}; localStorage.removeItem(CACHE_KEY + lang); return; }
    localStorage.setItem(CACHE_KEY + lang, s);
  } catch { /* storage dolu ola bilər */ }
}

const NON_EN = /[Ѐ-ӿ]|[əıİşŞğĞçÇöÖüÜ]/;

function wanted(text) {
  const s = text.trim();
  if (s.length < 3 || !/[A-Za-z]{3,}/.test(s)) return false;
  if (NON_EN.test(s)) return false; // Kiril, ə, ı, ş… artıq tərcümə olunub
  if (uiValues.has(s)) return false; // interfeys sətri
  if (/[{}();=<>[\]\\]|=>|\/\//.test(s)) return false; // kod parçası
  if (!/\s/.test(s) && !/^[A-Z][a-z]{4,}$/.test(s)) return false; // tək söz: yalnız Böyük hərflə başlayan adi söz
  if (/^[\w./:#@-]+$/.test(s) && !/\s/.test(s) && /[./:#@_]/.test(s)) return false; // url, yol, identifikator
  return true;
}

async function fetchTranslation(text) {
  const res = await fetch(ENDPOINT + lang, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ q: text }).toString(),
  });
  if (!res.ok) throw new Error("tr " + res.status);
  const data = await res.json();
  return (data[0] || []).map((p) => p[0]).join("");
}

function applyTo(node, original, translated) {
  if (!node.isConnected || originals.get(node) !== original) return;
  const lead = original.match(/^\s*/)[0];
  const trail = original.match(/\s*$/)[0];
  const out = lead + translated + trail;
  applied.set(node, out);
  node.nodeValue = out;
}

function pump() {
  while (active < 4 && queue.length && Date.now() >= pausedUntil) {
    const job = queue.shift();
    active++;
    const l = lang;
    fetchTranslation(job.text)
      .then((tr) => {
        if (l !== lang) return;
        failures = 0;
        cache[job.text] = tr;
        cacheDirty = true;
        job.nodes.forEach((n) => applyTo(n, originals.get(n), tr));
      })
      .catch(() => {
        if (++failures >= 3) { pausedUntil = Date.now() + 60000; failures = 0; setTimeout(pump, 61000); }
      })
      .finally(() => { active--; pump(); if (!queue.length && !active) saveCache(); });
  }
}

function enqueue(node) {
  const raw = node.nodeValue;
  if (applied.get(node) === raw) return; // bizim yazdığımız tərcümədir
  if (!wanted(raw)) return;
  const el = node.parentElement;
  if (!el || !el.closest(ROOTS) || el.closest(PROTECTED) || el.closest("[translate='no']")) return;
  const text = raw.trim();
  originals.set(node, raw);
  if (cache[text] !== undefined) { applyTo(node, raw, cache[text]); return; }
  const job = queue.find((j) => j.text === text);
  if (job) job.nodes.push(node); else queue.push({ text, nodes: [node] });
}

function scan(root) {
  if (root.nodeType === 3) return enqueue(root);
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) enqueue(n);
}

function flush() {
  timer = null;
  const items = [...pending];
  pending.clear();
  items.forEach((n) => { if (n.isConnected) scan(n); });
  pump();
}

function schedule(n) {
  pending.add(n);
  if (!timer) timer = setTimeout(flush, 120);
}

function restoreAll() {
  originals.forEach((orig, node) => {
    if (node.isConnected && applied.get(node) === node.nodeValue) node.nodeValue = orig;
  });
  originals.clear();
  applied.clear();
  queue.length = 0;
}

export function setContentLang(next) {
  if (typeof document === "undefined") return;
  if (next === lang && observer) return;
  restoreAll();
  lang = next;
  if (lang === "en") {
    observer?.disconnect();
    observer = null;
    return;
  }
  loadCache(lang);
  uiValues = new Set(Object.values(dictionaries[lang] || {}).filter((v) => typeof v === "string"));
  if (!observer) {
    observer = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") schedule(m.target);
        else m.addedNodes.forEach((n) => schedule(n));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  schedule(document.body);
}

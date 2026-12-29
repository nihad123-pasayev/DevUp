// Bazadan gələn ingiliscə məzmunu (dərs, quiz, lab, layihə, resurs) seçilmiş dilə
// brauzerdə avtomatik tərcümə edir. Kod/texniki hissələr (SELECTOR) və artıq tərcümə
// olunmuş interfeys mətnləri toxunulmaz qalır. Nəticələr localStorage-də keşlənir.
import { SELECTOR as PROTECTED } from "./protectCode";
import { dictionaries } from "./translate";
import { supabase } from "../supabaseclient.js";

const PRIVATE = [
  ...['mg-','community','fd-','pf-','notes','lnotes','saved-','notif','ach-'].flatMap((p) => ['[class^=' + p + ']', '[class*=\u0022 ' + p + '\u0022]']),
  '.user', '.hello', '.ai-msg-user', '.is-mine', '[contenteditable=true]', 'a[href^=\u0022/u/\u0022]',
  'input', 'textarea', 'script', 'style', '[translate=no]',
].join(',');
const CACHE_KEY = "devup-trc-";
const MAX_CACHE_CHARS = 1500000;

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
const stats = { scanned: 0, skipped: 0, cached: 0, sent: 0, ok: 0, failed: 0, lastError: "" };
if (typeof window !== "undefined") window.__devupTr = stats;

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
  if ((s.match(/[A-Za-z]{2,}/g) || []).length < 6 && /[{};=<>[\]\\]|=>|\/\/|\w\(\)|\w\([^)\s]*\)\s*[;{.]/.test(s)) return false; // kod parçası
  if (/\d{1,2}:\d{2}/.test(s)) return false;
  if (!/\s/.test(s) && !/^[A-Z][a-z]{3,}$/.test(s)) return false; // tək söz: yalnız Böyük hərflə başlayan adi söz
  if (/^[\w./:#@-]+$/.test(s) && !/\s/.test(s) && /[./:#@_]/.test(s)) return false; // url, yol, identifikator
  return true;
}

const MAX_Q = 4000; // bir paketdə maksimum simvol

// Tərcümə Supabase edge function-dan gəlir (CORS problemi yoxdur, nəticə bazada keşlənir)
async function fetchBatch(texts) {
  const { data, error } = await supabase.functions.invoke("translate", { body: { lang, texts } });
  if (error) throw new Error(error.message || "translate failed");
  const list = data && data.translations;
  if (!Array.isArray(list) || list.length !== texts.length) throw new Error("bad response");
  return list;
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
  while (active < 1 && queue.length && Date.now() >= pausedUntil) {
    const jobs = [];
    let size = 0;
    while (queue.length && jobs.length < 30 && size < MAX_Q) {
      const j = queue.shift();
      jobs.push(j);
      size += j.text.length;
    }
    active++; const t0 = Date.now();
    stats.sent += jobs.length;
    const l = lang;
    fetchBatch(jobs.map((j) => j.text))
      .then((trs) => {
        if (l !== lang) return;
        failures = 0;
        stats.ok += jobs.length;
        jobs.forEach((job, i) => {
          if (!trs[i]) {
            // Gemini limiti/yükü: bir az sonra yenidən cəhd et (3 dəfəyə qədər)
            job.tries = (job.tries || 0) + 1;
            if (job.tries <= 3) setTimeout(() => { if (l === lang) { queue.push(job); pump(); } }, 15000 * job.tries);
            return;
          }
          cache[job.text] = trs[i];
          cacheDirty = true;
          job.nodes.forEach((n) => applyTo(n, originals.get(n), trs[i]));
        });
      })
      .catch((e) => {
        stats.failed += jobs.length;
        stats.lastError = String(e && e.message);
        console.warn("[devup translate] xəta:", stats.lastError);
        queue.unshift(...jobs);
        if (++failures >= 3) { pausedUntil = Date.now() + 30000; failures = 0; setTimeout(pump, 31000); }
      })
      .finally(() => { active--; setTimeout(pump, Date.now() - t0 < 1200 ? 50 : 1500); if (!queue.length && !active) saveCache(); });
  }
}

function enqueue(node) {
  const raw = node.nodeValue;
  stats.scanned++;
  if (applied.get(node) === raw) return; // bizim yazdığımız tərcümədir
  if (!wanted(raw)) { stats.skipped++; return; }
  const el = node.parentElement;
  if (!el || el.closest(PROTECTED) || el.closest(PRIVATE)) { stats.skipped++; return; }
  const text = raw.trim().replace(/\s+/g, " ");
  originals.set(node, raw);
  if (cache[text] !== undefined) { stats.cached++; applyTo(node, raw, cache[text]); return; }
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
  console.info("[devup translate] aktiv, dil:", lang);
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

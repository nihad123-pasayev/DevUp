import { PY_CDN, pyRun } from "./pyCore.js";

const workerSrc = `importScripts("${PY_CDN}pyodide.js");
const ready = loadPyodide({ indexURL: "${PY_CDN}" });
const pyRun = ${pyRun.toString()};
onmessage = async (e) => {
  const { id, p } = e.data;
  try {
    const py = await ready;
    if (!p) return postMessage({ id, ready: true });
    postMessage({ id, ...(await pyRun(py, p)) });
  } catch (err) {
    postMessage({ id, stdout: "", error: String(err), failed: [], images: [] });
  }
};`;

let worker = null;
let seq = 0;
let loaded = false;
let pkgReady = false;
let seenMods = new Set();

// Top-level modules imported by the code (import x / from x import y).
function importsOf(src) {
  const mods = new Set();
    const re = /(?:^|\\n|[\n;"'`])[ \t]*(?:from[ \t]+([A-Za-z_]\w*)|import[ \t]+([A-Za-z_][\w \t,.]*))/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1]) mods.add(m[1]);
    else m[2].split(",").forEach((part) => {
      const name = part.trim().split(/[.\s]/)[0];
      if (name) mods.add(name);
    });
  }
  return mods;
}

function getWorker() {
  if (!worker) worker = new Worker(URL.createObjectURL(new Blob([workerSrc], { type: "text/javascript" })));
  return worker;
}

function call(p, ms) {
  return new Promise((resolve) => {
    const w = getWorker();
    const id = ++seq;
    const timer = setTimeout(() => {
      w.terminate();
      worker = null;
      loaded = false;
      pkgReady = false;
      seenMods = new Set();
      resolve({ stdout: "", error: "Time limit exceeded. Your code ran too long (maybe an endless loop). Fix it and run again.", failed: [], images: [] });
    }, ms);
    const h = (e) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      w.removeEventListener("message", h);
      loaded = true;
      if (p) pkgReady = true;
      resolve(e.data);
    };
    w.addEventListener("message", h);
    w.postMessage({ id, p });
  });
}

export function warmupPy() {
  if (!loaded) call(null, 120000);
}
export function runPy(p) {
  const py = [p.code].concat(Object.entries(p.files || {}).filter(([n]) => n.endsWith(".py")).map(([, c]) => c));
  const mods = importsOf(py.join("\n"));
  const fresh = [...mods].some((m) => !seenMods.has(m));
  // First run of a new import may download packages, so it gets a long limit.
  const ms = fresh || !pkgReady ? 180000 : 15000;
  return call(p, ms).then((r) => {
    if (!String(r.error || "").startsWith("Time limit")) mods.forEach((m) => seenMods.add(m));
    return r;
  });
}
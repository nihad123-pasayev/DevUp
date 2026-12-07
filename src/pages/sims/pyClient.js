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
  const heavy = /pandas|numpy|matplotlib/.test(p.code + Object.values(p.files || {}).join("\n"));
  return call(p, heavy && !pkgReady ? 180000 : loaded ? 15000 : 120000);
}
import { runPy } from "../sims/pyClient";

// Libraries installed for JavaScript tasks: require("lodash") or import _ from "lodash"
export const JS_MODULES = {
  lodash: ["https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js", "_"],
  dayjs: ["https://cdn.jsdelivr.net/npm/dayjs@1.11.13/dayjs.min.js", "dayjs"],
  "date-fns": ["https://cdn.jsdelivr.net/npm/date-fns@4.1.0/cdn.min.js", "dateFns"],
  mathjs: ["https://cdn.jsdelivr.net/npm/mathjs@13.2.3/lib/browser/math.js", "math"],
};
export const PY_MODULES = ["numpy", "pandas", "matplotlib", "scikit-learn", "scipy", "sympy", "networkx", "beautifulsoup4", "pyyaml"];

const BOOT = `
const __fmt = (v) => typeof v === "string" ? v : v instanceof Error ? v.message : (() => { try { return JSON.stringify(v) ?? String(v); } catch { return String(v); } })();
for (const k of ["log", "info", "warn", "error", "table"]) console[k] = (...a) => postMessage({ line: a.map(__fmt).join(" ") });
`;

const importToRequire = (code) =>
  code
    .replace(/^\s*import\s+\*\s+as\s+(\w+)\s+from\s+["']([\w-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\{[^}]*\})\s+from\s+["']([\w-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\w+)\s+from\s+["']([\w-]+)["'];?/gm, 'const $1 = require("$2");');

function runJs(source, checks) {
  const code = importToRequire(source);
  const used = Object.keys(JS_MODULES).filter((m) => new RegExp(`require\\(\\s*["']${m}["']`).test(code));
  const load = used.map((m) => `importScripts("${JS_MODULES[m][0]}");`).join("");
  const table = used.map((m) => `${JSON.stringify(m)}: self.${JS_MODULES[m][1]}`).join(",");
  const req = `const __mods = {${table}}; const require = (n) => { if (!(n in __mods)) throw new Error("Module not installed: " + n); return __mods[n]; };`;
  const probes = checks
    .map((c) => `try { __r.push(!!(${c.test})); } catch { __r.push(false); }`)
    .join("\n");
  const src = `${BOOT}\nself.window = self;\n${load}\n${req}\n${code}\n;const __r = [];\n${probes}\npostMessage({ results: __r });`;

  return new Promise((resolve) => {
    const out = [];
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    const worker = new Worker(url);
    const end = (error, results = []) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ output: out.join("\n"), error, failed: error ? [] : checks.filter((c, i) => !results[i]).map((c) => c.fail), images: [] });
    };
    const timer = setTimeout(() => end("Your code ran for too long (maybe an endless loop)."), used.length ? 20000 : 6000);
    worker.onmessage = (e) => (e.data.results ? end("", e.data.results) : out.push(e.data.line));
    worker.onerror = (e) => {
      e.preventDefault();
      end(e.message || "Something went wrong.");
    };
  });
}

export async function runCode(step, code) {
  const checks = step.checks || [];
  if (step.sim !== "python") return runJs(code, checks);
  const r = await runPy({ code, files: step.files || {}, checks });
  return { output: r.stdout, error: r.error || "", failed: r.failed || [], images: r.images || [] };
}

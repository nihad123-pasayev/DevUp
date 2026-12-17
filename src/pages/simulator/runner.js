import { runPy } from "../sims/pyClient";
import { runWeb } from "./web";

// Libraries installed for JavaScript tasks: require("lodash") or import _ from "lodash"
export const JS_MODULES = {
  lodash: ["https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js", "_"],
  dayjs: ["https://cdn.jsdelivr.net/npm/dayjs@1.11.13/dayjs.min.js", "dayjs"],
  "date-fns": ["https://cdn.jsdelivr.net/npm/date-fns@4.1.0/cdn.min.js", "dateFns"],
  mathjs: ["https://cdn.jsdelivr.net/npm/mathjs@13.2.3/lib/browser/math.js", "math"],
};
// Built in like in Node: nothing to install
export const JS_BUILTINS = ["assert"];

const ASSERT = `
const __same = (a, b) => a === b || (!!a && !!b && typeof a === "object" && typeof b === "object" &&
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => k in b && __same(a[k], b[k])));
const __check = (ok, msg, text) => { if (!ok) throw msg instanceof Error ? msg : new Error("AssertionError: " + (msg || text)); };
const __assert = (v, msg) => __check(!!v, msg, "the value is not true");
Object.assign(__assert, {
  ok: __assert,
  equal: (a, b, m) => __check(a == b, m, a + " == " + b),
  notEqual: (a, b, m) => __check(a != b, m, a + " != " + b),
  strictEqual: (a, b, m) => __check(Object.is(a, b), m, a + " === " + b),
  notStrictEqual: (a, b, m) => __check(!Object.is(a, b), m, a + " !== " + b),
  deepEqual: (a, b, m) => __check(__same(a, b), m, "the values are not deeply equal"),
  deepStrictEqual: (a, b, m) => __check(__same(a, b), m, "the values are not deeply equal"),
  throws: (fn, m) => { let threw = false; try { fn(); } catch { threw = true; } __check(threw, typeof m === "string" ? m : "", "the function did not throw"); },
  fail: (m) => __check(false, m, "failed"),
});
__assert.strict = __assert;
console.assert = (ok, ...a) => { if (!ok) console.error("Assertion failed: " + a.map(__fmt).join(" ")); };
`;

export const PY_MODULES = ["numpy", "pandas", "matplotlib", "scikit-learn", "scipy", "sympy", "networkx", "beautifulsoup4", "pyyaml"];

const BOOT = `
const __fmt = (v) => typeof v === "string" ? v : v instanceof Error ? v.message : (() => { try { return JSON.stringify(v) ?? String(v); } catch { return String(v); } })();
for (const k of ["log", "info", "warn", "error", "table"]) console[k] = (...a) => postMessage({ line: a.map(__fmt).join(" ") });
`;

const importToRequire = (code) =>
  code
    .replace(/^\s*import\s+\*\s+as\s+(\w+)\s+from\s+["']([\w./:-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\{[^}]*\})\s+from\s+["']([\w./:-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\w+)\s+from\s+["']([\w./:-]+)["'];?/gm, 'const $1 = require("$2");');

// The project's other files become modules for require("./name")
function localModules(files) {
  const defs = Object.entries(files)
    .filter(([name]) => /\.(js|json)$/.test(name))
    .map(([name, src]) => {
      const body = name.endsWith(".json") ? `module.exports = ${src.trim() || "null"};` : importToRequire(src);
      return `__defs[${JSON.stringify(name)}] = function (module, exports, require) {\n${body}\n};`;
    });
  return `const __defs = {}; const __cache = {};
${defs.join("\n")}
function __load(from, n) {
  if (n[0] !== ".") { if (n in __mods) return __mods[n]; throw new Error(n + " is not available in the simulator. Available: ${[...JS_BUILTINS, ...Object.keys(JS_MODULES)].join(", ")}"); }
  const parts = from.split("/").slice(0, -1);
  for (const p of n.split("/")) { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); }
  const base = parts.join("/");
  const file = [base, base + ".js", base + ".json", base + "/index.js"].find((f) => f in __defs);
  if (!file) throw new Error("Cannot find file " + n);
  if (!__cache[file]) { __cache[file] = { exports: {} }; __defs[file](__cache[file], __cache[file].exports, (m) => __load(file, m)); }
  return __cache[file].exports;
}
const require = (n) => __load("main.js", n);`;
}

function runJs(source, others, checks) {
  const code = importToRequire(source);
  const sources = [code, ...Object.values(others)];
  const used = Object.keys(JS_MODULES).filter((m) => sources.some((s) => new RegExp(`(require\\(|from)\\s*["']${m}["']`).test(s)));
  const load = used.map((m) => `importScripts("${JS_MODULES[m][0]}");`).join("");
  const table = used.map((m) => `${JSON.stringify(m)}: self.${JS_MODULES[m][1]}`).join(",");
  const req = `${ASSERT}\nconst __mods = {${table}};\n__mods.assert = __mods["node:assert"] = __assert;\n${localModules(others)}`;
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

export async function runCode(step, files, main) {
  const checks = step.checks || [];
  if (step.type === "web") return runWeb(files, checks);
  const { [main]: code = "", ...others } = files;
  if (step.sim !== "python") return runJs(code, others, checks);
  const r = await runPy({ code, files: others, checks });
  return { output: r.stdout, error: r.error || "", failed: r.failed || [], images: r.images || [] };
}

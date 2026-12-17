// Checks a simulator solution on the server before it counts.
// JavaScript runs here inside QuickJS (WebAssembly): no network, no environment, limited time and memory.
// Python and web-page tasks are accepted as "waiting" and checked by scripts/challenges/sim_verify.py.
import { createClient } from "npm:@supabase/supabase-js@2";
import { newQuickJSWASMModuleFromVariant, shouldInterruptAfterDeadline } from "npm:quickjs-emscripten-core@0.31.0";
import variant from "npm:@jitl/quickjs-singlefile-mjs-release-sync@0.31.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// The same libraries the simulator editor offers
const LIBS: Record<string, [string, string]> = {
  lodash: ["https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js", "_"],
  dayjs: ["https://cdn.jsdelivr.net/npm/dayjs@1.11.13/dayjs.min.js", "dayjs"],
  "date-fns": ["https://cdn.jsdelivr.net/npm/date-fns@4.1.0/cdn.min.js", "dateFns"],
  mathjs: ["https://cdn.jsdelivr.net/npm/mathjs@13.2.3/lib/browser/math.js", "math"],
};

// The same "assert" as in the editor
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
`;

const PICK = `
const __pick = (ns) => {
  const d = ns.default;
  if (typeof d === "function") { for (const k in ns) { if (!(k in d)) try { d[k] = ns[k]; } catch {} } return d; }
  return d === undefined ? ns : typeof d === "object" && d ? Object.assign({}, ns, d) : d;
};
`;

// Other npm packages the solution imports: all their files are downloaded from esm.sh first,
// then QuickJS (which has no network) loads them from this map.
async function fetchPackages(files: Files, versions: Record<string, unknown>) {
  const found = Object.values(files).flatMap((s) => [...s.matchAll(/(?:require\(\s*|\bfrom\s+|\bimport\s+)["']([^."'\s][^"'\s]*)["']/g)].map((m) => m[1]));
  const modules = new Map<string, string>();
  const entries: [string, string][] = [];
  let bytes = 0;
  const add = async (url: string) => {
    if (modules.has(url)) return;
    if (!url.startsWith("https://esm.sh/") || modules.size >= 60) throw new Error("This package is too big to check.");
    modules.set(url, "");
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error("A package could not be downloaded.");
    const code = await res.text();
    if ((bytes += code.length) > 4_000_000) throw new Error("This package is too big to check.");
    modules.set(url, code);
    for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']((?:https:\/\/|\/|\.\.?\/)[^"'\s]+)["']/g)) await add(new URL(m[1], url).href);
  };
  for (const name of [...new Set(found)]) {
    if (LIBS[name] || name === "assert" || name === "node:assert") continue;
    const match = /^((?:@[a-z0-9~-][\w.-]*\/)?[a-z0-9~-][\w.-]*)((?:\/[\w.-]+)*)$/i.exec(name);
    if (!match || entries.length >= 6) continue;
    const version = String(versions[match[1]] ?? "");
    const url = `https://esm.sh/${match[1]}${/^@[\w.^~-]+$/.test(version) ? version : ""}${match[2]}?bundle&target=es2022`;
    try {
      await add(url);
      entries.push([name, url]);
    } catch (e) {
      // not on npm, or too big: the code then gets "Module not installed"
      console.error(name, e);
    }
  }
  return { modules, entries };
}

type Files = Record<string, string>;
type Check = { test: string; fail: string };

const importToRequire = (code: string) =>
  code
    .replace(/^\s*import\s+\*\s+as\s+(\w+)\s+from\s+["']([@\w./:-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\{[^}]*\})\s+from\s+["']([@\w./:-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\w+)\s+from\s+["']([@\w./:-]+)["'];?/gm, 'const $1 = require("$2");');

async function program(main: string, files: Files, checks: Check[]) {
  // __pkg is filled before this runs
  const code = importToRequire(files[main] ?? "");
  const used = Object.keys(LIBS).filter((n) => Object.values(files).some((s) => new RegExp(`(require\\(|from)\\s*["']${n}["']`).test(s)));
  const libs = await Promise.all(used.map(async (n) => (await fetch(LIBS[n][0])).text()));
  const defs = Object.entries(files)
    .filter(([name]) => name !== main && /\.(js|json)$/.test(name))
    .map(([name, src]) => {
      const body = name.endsWith(".json") ? `module.exports = ${src.trim() || "null"};` : importToRequire(src);
      return `__defs[${JSON.stringify(name)}] = function (module, exports, require) {\n${body}\n};`;
    });
  return `globalThis.window = globalThis; globalThis.self = globalThis;
const console = { log() {}, info() {}, warn() {}, error() {}, table() {} };
${libs.join("\n;")}
const __mods = {${used.map((n) => `${JSON.stringify(n)}: globalThis.${LIBS[n][1]}`).join(",")}};
Object.assign(__mods, globalThis.__pkg);
${ASSERT}
__mods.assert = __mods["node:assert"] = __assert;
const __defs = {}; const __cache = {};
${defs.join("\n")}
function __load(from, n) {
  if (n[0] !== ".") { if (n in __mods) return __mods[n]; throw new Error("Module not installed: " + n); }
  const parts = from.split("/").slice(0, -1);
  for (const p of n.split("/")) { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); }
  const base = parts.join("/");
  const file = [base, base + ".js", base + ".json", base + "/index.js"].find((f) => f in __defs);
  if (!file) throw new Error("Cannot find file " + n);
  if (!__cache[file]) { __cache[file] = { exports: {} }; __defs[file](__cache[file], __cache[file].exports, (m) => __load(file, m)); }
  return __cache[file].exports;
}
const require = (n) => __load("main.js", n);
${code}
;const __r = [];
${checks.map((c) => `try { __r.push(!!(${c.test})); } catch { __r.push(false); }`).join("\n")}
JSON.stringify(__r);`;
}

async function runJs(main: string, files: Files, checks: Check[], versions: Record<string, unknown> = {}) {
  const { modules, entries } = await fetchPackages(files, versions);
  const source = await program(main, files, checks);
  const quickjs = await newQuickJSWASMModuleFromVariant(variant);
  const vm = quickjs.newContext();
  try {
    vm.runtime.setMemoryLimit(64 * 1024 * 1024);
    vm.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + (entries.length ? 4000 : 1500)));
    if (entries.length) {
      vm.runtime.setModuleLoader((url) => modules.get(url) ?? { error: new Error("Unknown module " + url) }, (base, name) => new URL(name, base.startsWith("https:") ? base : "https://esm.sh/").href);
      const imports = entries.map(([, url], i) => `import * as m${i} from ${JSON.stringify(url)};`).join("\n");
      const assign = entries.map(([name], i) => `globalThis.__pkg[${JSON.stringify(name)}] = __pick(m${i});`).join("\n");
      const loaded = vm.evalCode(`${imports}\n${PICK}\nglobalThis.__pkg = {};\n${assign}`, "https://esm.sh/entry.js", { type: "module" });
      if (loaded.error) {
        const e = vm.dump(loaded.error);
        loaded.error.dispose();
        return { error: `A package does not work in the checker: ${e?.message ?? e}`, failed: [] as string[] };
      }
      loaded.value.dispose();
      const jobs = vm.runtime.executePendingJobs();
      if (jobs.error) jobs.error.dispose();
    }
    const result = vm.evalCode(source);
    if (result.error) {
      const e = vm.dump(result.error);
      result.error.dispose();
      return { error: `${e?.name ?? "Error"}: ${e?.message ?? e}`, failed: [] as string[] };
    }
    const passed: boolean[] = JSON.parse(vm.getString(result.value));
    result.value.dispose();
    return { error: "", failed: checks.filter((_, i) => !passed[i]).map((c) => c.fail) };
  } finally {
    vm.dispose();
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    // health check: proves the sandbox starts, touches no data
    if (body.mode === "ping") return json(await runJs("main.js", { "main.js": "const { a } = require('./b'); const ms = require('ms');", "b.js": "module.exports.a = 2;" }, [{ test: "a === 2 && ms('1s') === 1000", fail: "x" }]));

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: userData } = await admin.auth.getUser((req.headers.get("Authorization") ?? "").replace("Bearer ", ""));
    const uid = userData?.user?.id;
    if (!uid) return json({ error: "Please log in." }, 401);

    const files: Files = body.files ?? {};
    const size = JSON.stringify(files).length;
    if (size > 200000 || Object.keys(files).length > 30 || !Object.values(files).every((v) => typeof v === "string")) {
      return json({ error: "The project is too big." }, 400);
    }
    const { data: mail } = await admin.from("sim_mails").select("id, task_id, solved_at, skipped_at")
      .eq("id", String(body.id)).eq("user_id", uid).eq("kind", "task").maybeSingle();
    if (!mail || mail.skipped_at) return json({ error: "Task not found." }, 404);
    if (mail.solved_at) return json({ ok: true, verified: true, failed: [] });
    const { data: task } = await admin.from("sim_task_bank").select("step").eq("id", mail.task_id).maybeSingle();
    const step = task?.step;
    if (!step) return json({ error: "Task not found." }, 404);

    const instant = step.type === "code";
    if (instant) {
      const r = await runJs(step.main || "main.js", files, step.checks || [], body.packages ?? {});
      if (r.error || r.failed.length) return json({ ok: false, error: r.error, failed: r.failed });
    }
    const { error } = await admin.rpc("sim_accept", { p_user: uid, p_mail: mail.id, p_files: files, p_verified: instant });
    if (error) throw new Error("The report was not saved.");
    return json({ ok: true, verified: instant, failed: [] });
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Verification failed." }, 502);
  }
});

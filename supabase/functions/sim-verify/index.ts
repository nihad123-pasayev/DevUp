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

type Files = Record<string, string>;
type Check = { test: string; fail: string };

const importToRequire = (code: string) =>
  code
    .replace(/^\s*import\s+\*\s+as\s+(\w+)\s+from\s+["']([\w./-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\{[^}]*\})\s+from\s+["']([\w./-]+)["'];?/gm, 'const $1 = require("$2");')
    .replace(/^\s*import\s+(\w+)\s+from\s+["']([\w./-]+)["'];?/gm, 'const $1 = require("$2");');

async function program(main: string, files: Files, checks: Check[]) {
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

async function runJs(main: string, files: Files, checks: Check[]) {
  const source = await program(main, files, checks);
  const quickjs = await newQuickJSWASMModuleFromVariant(variant);
  const vm = quickjs.newContext();
  try {
    vm.runtime.setMemoryLimit(64 * 1024 * 1024);
    vm.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + 1500));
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
    if (body.mode === "ping") return json(await runJs("main.js", { "main.js": "const { a } = require('./b');", "b.js": "module.exports.a = 2;" }, [{ test: "a === 2", fail: "x" }]));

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
      const r = await runJs(step.main || "main.js", files, step.checks || []);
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

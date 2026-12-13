// SQL sim engine: a real PostgreSQL (PGlite, WebAssembly) running in a Web Worker.
// sqlRun must stay self-contained (no outer references): it is also copied into the worker.
export const PG_URL = "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.6.1/dist/index.js";

export async function sqlRun(pg, p) {
  const opts = { rowMode: "array", parsers: { 1082: (v) => v, 1114: (v) => v, 1184: (v) => v, 20: (v) => Number(v) } };
  const cell = (v) => (v === undefined || v === null ? null : typeof v === "bigint" ? Number(v) : typeof v === "object" ? JSON.stringify(v) : v);
  const shape = (r) => ({ cols: (r.fields || []).map((f) => f.name), rows: (r.rows || []).map((row) => row.map(cell)) });
  const one = async (sql) => shape(await pg.query(sql, [], opts));
  const nv = (v) => (v === null ? "\u2205" : /^-?\d+(\.\d+)?$/.test(String(v)) ? String(Math.round(Number(v) * 1e4) / 1e4) : String(v).trim());
  const keys = (rows, ordered) => {
    const k = rows.map((r) => r.map(nv).join("\u0001"));
    return ordered ? k : k.sort();
  };
  const same = (a, b, ordered) => keys(a, ordered).join("\u0002") === keys(b, ordered).join("\u0002");
  const msg = (e) => String((e && e.message) || e).trim().split("\n").slice(0, 3).join("\n");

  const out = { main: null, info: [], error: null, failed: [], tables: [] };
  try {
    await pg.exec("rollback; reset all; drop schema if exists public cascade; create schema public;");
    if (p.setup) await pg.exec(p.setup);
  } catch (e) {
    out.error = "Dataset setup failed: " + msg(e);
    return out;
  }
  let results = [];
  try {
    if (p.code && p.code.trim()) results = await pg.exec(p.code, opts);
  } catch (e) {
    out.error = msg(e);
  }
  if (!out.error) {
    results.forEach((r, i) => {
      const s = shape(r);
      if (s.cols.length) out.main = s;
      else out.info.push(`Statement ${i + 1}: done` + (r.affectedRows ? ` (${r.affectedRows} row${r.affectedRows > 1 ? "s" : ""} affected)` : ""));
    });
  }
  if (p.preview) {
    const t = `"${String(p.preview).replace(/"/g, '""')}"`;
    try {
      out.main = await one(`select * from ${t} order by 1 limit 20`);
      out.error = null;
    } catch {
      try {
        out.main = await one(`select * from ${t} limit 20`);
        out.error = null;
      } catch (e2) {
        out.error = msg(e2);
      }
    }
  }
  try {
    const cols = await one("select table_name, column_name, data_type from information_schema.columns where table_schema='public' order by table_name, ordinal_position");
    const keysQ = await one(
      "select tc.table_name, kcu.column_name, tc.constraint_type, ccu.table_name, ccu.column_name from information_schema.table_constraints tc join information_schema.key_column_usage kcu on kcu.constraint_name=tc.constraint_name and kcu.table_schema=tc.table_schema left join information_schema.constraint_column_usage ccu on ccu.constraint_name=tc.constraint_name and tc.constraint_type='FOREIGN KEY' where tc.table_schema='public' and tc.constraint_type in ('PRIMARY KEY','FOREIGN KEY')"
    );
    const byName = {};
    for (const [t, c, ty] of cols.rows) (byName[t] = byName[t] || { name: t, cols: [] }).cols.push({ name: c, type: ty });
    for (const [t, c, kind, rt, rc] of keysQ.rows) {
      const col = byName[t] && byName[t].cols.find((x) => x.name === c);
      if (col) col[kind === "PRIMARY KEY" ? "pk" : "fk"] = kind === "PRIMARY KEY" ? true : rt + "." + rc;
    }
    for (const t of Object.values(byName)) t.rows = (await one(`select count(*) from "${t.name.replace(/"/g, '""')}"`)).rows[0][0];
    out.tables = Object.values(byName);
  } catch {
    /* schema panel is optional */
  }
  if (out.main) {
    out.main.total = out.main.rows.length;
    out.main.rows = out.main.rows.slice(0, 200);
  }
  if (out.error || p.preview) return out;
  const full = out.main ? { cols: out.main.cols, rows: results.filter((r) => r.fields && r.fields.length).pop().rows.map((row) => row.map(cell)) } : null;
  for (const c of p.checks || []) {
    try {
      if (c.type === "code") {
        if (!new RegExp(c.test, c.flags || "i").test(p.code)) out.failed.push(c.fail);
      } else if (c.type === "rows") {
        const n = full ? full.rows.length : -1;
        if (n < (c.min ?? 0) || n > (c.max ?? 1e9)) out.failed.push(c.fail);
      } else if (c.type === "query") {
        if (!full) {
          out.failed.push(c.fail + " Your code did not return a result table: end it with a SELECT.");
          continue;
        }
        const ref = await one(c.sql);
        const ordered = !!c.ordered;
        let why = "";
        if (full.cols.length !== ref.cols.length) why = `Your result has ${full.cols.length} column${full.cols.length === 1 ? "" : "s"}, the task needs ${ref.cols.length}.`;
        else if (full.rows.length !== ref.rows.length) why = `Your result has ${full.rows.length} row${full.rows.length === 1 ? "" : "s"}, the task needs ${ref.rows.length}.`;
        else if (c.names && full.cols.map((x) => x.toLowerCase()).join() !== ref.cols.map((x) => x.toLowerCase()).join()) why = "The column names are not what the task asks for. Use AS to name them.";
        else if (!same(full.rows, ref.rows, ordered)) why = ordered && same(full.rows, ref.rows, false) ? "The rows are right but their order is not." : "The values in your rows are different from the expected result.";
        if (why) out.failed.push(c.fail + " " + why);
      } else if (c.type === "after") {
        const got = await one(c.sql);
        if (!same(got.rows, c.expect, !!c.ordered)) out.failed.push(c.fail);
      } else if (c.type === "out") {
        const text = full ? full.rows.map((r) => r.join(" ")).join("\n") : "";
        if (!new RegExp(c.test, c.flags || "i").test(text)) out.failed.push(c.fail);
      }
    } catch (e) {
      out.failed.push(c.fail + " (this check could not run on your database: " + msg(e).split("\n")[0] + ")");
    }
  }
  return out;
}

const workerSrc = `import { PGlite } from "${PG_URL}";
const ready = PGlite.create();
const sqlRun = ${sqlRun.toString()};
// one request at a time: they share one database, so overlapping runs would rebuild it under each other
let queue = Promise.resolve();
onmessage = (e) => {
  queue = queue.then(async () => {
    const { id, p } = e.data;
    try {
      const pg = await ready;
      if (!p) return postMessage({ id, ready: true });
      postMessage({ id, ...(await sqlRun(pg, p)) });
    } catch (err) {
      postMessage({ id, main: null, info: [], tables: [], failed: [], error: String(err) });
    }
  });
};`;

let worker = null;
let seq = 0;
let loaded = false;

function getWorker() {
  if (!worker) worker = new Worker(URL.createObjectURL(new Blob([workerSrc], { type: "text/javascript" })), { type: "module" });
  return worker;
}

function call(p, ms) {
  return new Promise((resolve) => {
    const w = getWorker();
    const id = ++seq;
    const fail = (error) => {
      clearTimeout(timer);
      w.terminate();
      if (worker === w) worker = null;
      loaded = false;
      resolve({ main: null, info: [], tables: [], failed: [], error });
    };
    const timer = setTimeout(() => fail("Time limit exceeded. The query ran too long (maybe an endless recursion). Fix it and run again."), ms);
    w.addEventListener("error", () => fail("The SQL engine could not start. Check your internet connection and reload the page."), { once: true });
    const h = (e) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      w.removeEventListener("message", h);
      loaded = true;
      resolve(e.data);
    };
    w.addEventListener("message", h);
    w.postMessage({ id, p });
  });
}

export function warmupSql() {
  if (!loaded) call(null, 120000);
}
export function runSql(p) {
  return call(p, loaded ? 15000 : 120000);
}

// Goal check for the SQL sim: the checks run when the learner presses Run.
export function evaluateSql(step, state) {
  if (!state || !state.ran) return ["Press Run first. The check uses the result of your query."];
  if (state.code !== state.ranCode) return ["You changed the code after the last run. Press Run again."];
  if (state.error) return ["Your SQL stopped with an error: " + state.error.split("\n")[0]];
  return state.failed || [];
}
// Runs the checks of a freelance job in the browser: html page, js functions, sql query or config text.
import { configCheck } from "./jobsGen";
import { createDb } from "./sqlWorker";

const HELPERS = `
const $=(s)=>document.querySelector(s), $$=(s)=>[...document.querySelectorAll(s)];
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
`;

// A page is shown in a sandboxed iframe (no access to the app). A small script appended to it runs the checks.
function pageRun(code, checks, width) {
  return new Promise((resolve) => {
    const key = Math.random().toString(36).slice(2);
    const runner = `<script>(function(){${HELPERS}
const checks=${JSON.stringify(checks.map((c) => ({ id: c.id, code: c.code }))).replace(/</g, "\\u003c")};
const done=async()=>{const out=[];for(const c of checks){let ok=false,note="";try{const f=new Function("$","$$","sleep","return (async()=>{"+c.code+"})()");ok=!!(await Promise.race([f($,$$,sleep),new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),3000))]))}catch(e){note=String(e&&e.message||e)}out.push({id:c.id,ok,note})}
parent.postMessage({job:"${key}",results:out},"*")};
if(document.readyState==="complete")setTimeout(done,50);else window.addEventListener("load",()=>setTimeout(done,50));})();<\/script>`;
    const html = /<\/body>/i.test(code) ? code.replace(/<\/body>/i, () => runner + "</body>") : code + runner;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:900px;border:0;visibility:hidden`;
    const finish = (results) => {
      window.removeEventListener("message", onMsg);
      clearTimeout(timer);
      frame.remove();
      resolve(results);
    };
    const onMsg = (e) => { if (e.source === frame.contentWindow && e.data?.job === key) finish(e.data.results); };
    const timer = setTimeout(() => finish(checks.map((c) => ({ id: c.id, ok: false, note: "The page did not finish loading." }))), 20000);
    window.addEventListener("message", onMsg);
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

export async function runHtml(job, code) {
  const widths = [...new Set(job.checks.map((c) => c.w || 1100))];
  const all = {};
  for (const w of widths) {
    const res = await pageRun(code, job.checks.filter((c) => (c.w || 1100) === w), w);
    res.forEach((r) => (all[r.id] = r));
  }
  return job.checks.map((c) => all[c.id] || { id: c.id, ok: false });
}

const WORKER = `
const deepEq=(a,b)=>{ if(typeof a==="number"&&typeof b==="number") return Math.abs(a-b)<=0.0011; if(a===b) return true; if(!a||!b||typeof a!=="object"||typeof b!=="object") return false; if(Array.isArray(a)!==Array.isArray(b)) return false; const ka=Object.keys(a), kb=Object.keys(b); return ka.length===kb.length&&ka.every(k=>deepEq(a[k],b[k])); };
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
onmessage=async(e)=>{ const {user,tests}=e.data; let fns;
 try{ fns=new Function("deepEq","sleep",user+"\\n;return ["+tests.map(t=>"(async()=>{"+t.code+"\\n})").join(",")+"];")(deepEq,sleep);}
 catch(err){ postMessage({error:"Your code has an error: "+(err&&err.message||err)}); return; }
 const out=[];
 for(let i=0;i<fns.length;i++){ let ok=false,note=""; try{ ok=!!(await Promise.race([fns[i](),new Promise((_,r)=>setTimeout(()=>r(new Error("timeout")),2000))])); }catch(err){ note=String(err&&err.message||err); } out.push({id:tests[i].id,ok,note}); }
 postMessage({results:out}); };`;

export function runJs(job, code) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
    const w = new Worker(url);
    const end = (r) => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); resolve(r); };
    const timer = setTimeout(() => end({ error: "Your code ran too long. Check for an endless loop.", results: job.checks.map((c) => ({ id: c.id, ok: false })) }), 12000);
    w.onmessage = (e) => end(e.data.error ? { error: e.data.error, results: job.checks.map((c) => ({ id: c.id, ok: false })) } : { results: e.data.results });
    w.onerror = (e) => { e.preventDefault(); end({ error: "Your code has an error: " + (e.message || "unknown"), results: job.checks.map((c) => ({ id: c.id, ok: false })) }); };
    w.postMessage({ user: code, tests: job.checks });
  });
}

const norm = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v));
const rowKey = (r) => r.map(norm).join("\u0001");
async function queryRows(sql) {
  const db = createDb();
  try {
    const r = await db.run(sql);
    if (r.error) return { error: r.error };
    const set = [...r.sets].reverse().find((s) => s.columns?.length);
    return set ? { columns: set.columns.map((c) => c.toLowerCase()), rows: set.rows } : { columns: [], rows: [] };
  } finally {
    db.close();
  }
}
export async function runSql(job, code) {
  const fail = (error) => ({ error, results: job.checks.map((c) => ({ id: c.id, ok: false })) });
  if (!code.replace(/--.*$/gm, "").trim()) return fail("Write a query first.");
  const [ref, got] = await Promise.all([queryRows(job.ref), queryRows(code)]);
  if (got.error) return fail(`SQL error: ${got.error}`);
  const refCols = ref.columns;
  const cols = got.columns.length === refCols.length && got.columns.every((c, i) => c === refCols[i]);
  const a = got.rows.map(rowKey), b = ref.rows.map(rowKey);
  const rows = a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");
  const order = rows && a.join("\n") === b.join("\n");
  return { results: [{ id: "cols", ok: cols, note: cols ? "" : `Your columns: ${got.columns.join(", ") || "none"}` }, { id: "rows", ok: rows, note: rows ? "" : `Your query returns ${a.length} row(s), the client expects ${b.length} (values must match too).` }, { id: "order", ok: order }] };
}

export function runConfig(job, code) {
  return { results: job.checks.map((c) => ({ id: c.id, ok: configCheck(code, c) })) };
}

export async function runJob(job, code) {
  if (job.kind === "html") return { results: await runHtml(job, code) };
  if (job.kind === "js") return runJs(job, code);
  if (job.kind === "sql") return runSql(job, code);
  return runConfig(job, code);
}

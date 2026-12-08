// Shell sim: a small Linux shell over a virtual file system.
// Pure functions: runShell(state, step, line) -> { state, out }.
import { unknownCommandMessage } from "../commandInfo";
// ---------- sha256 (sync, for sha256sum) ----------
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
export function sha256(str) {
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length;
  const total = Math.ceil((len + 9) / 64) * 64;
  const m = new Uint8Array(total);
  m.set(bytes);
  m[len] = 0x80;
  const bits = len * 8;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor(bits / 2 ** 32));
  dv.setUint32(total - 4, bits >>> 0);
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Uint32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25);
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, "0")).join("");
}

// ---------- file system ----------
function parent(p) {
  const i = p.lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
}
function base(p) {
  return p === "/" ? "/" : p.slice(p.lastIndexOf("/") + 1);
}
function norm(p) {
  const out = [];
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return "/" + out.join("/");
}

export function initShell(step) {
  const user = step.user || "student";
  const home = user === "root" ? "/root" : "/home/" + user;
  const fs = { "/": { type: "dir", mode: "755", owner: "root", group: "root" } };
  const mkdirs = (p, owner) => {
    if (fs[p]) return;
    mkdirs(parent(p), owner);
    fs[p] = { type: "dir", mode: "755", owner: p.startsWith(home) ? user : owner || "root", group: p.startsWith(home) ? user : "root" };
  };
  mkdirs(home);
  mkdirs("/tmp");
  fs["/tmp"].mode = "777";
  for (const [p, v] of Object.entries(step.fs || {})) {
    const path = norm(p.startsWith("~") ? home + p.slice(1) : p);
    const meta = typeof v === "string" ? { content: v } : v;
    if (meta.type === "dir" || p.endsWith("/")) {
      mkdirs(path);
      Object.assign(fs[path], meta, { type: "dir" });
      continue;
    }
    mkdirs(parent(path));
    const own = meta.owner || (path.startsWith(home) ? user : "root");
    fs[path] = { type: "file", content: meta.content || "", mode: meta.mode || "644", owner: own, group: meta.group || own };
  }
  return {
    fs,
    user,
    home,
    cwd: step.cwd ? norm(step.cwd) : home,
    procs: (step.procs || []).map((p) => ({ ...p })),
    log: [],
    cmds: [],
  };
}

function canDo(st, node, who, bit) {
  if (who === "root") return true;
  const m = node.mode.padStart(3, "0");
  const digit = +(node.owner === who ? m[0] : node.group === who ? m[1] : m[2]);
  return (digit & bit) !== 0;
}
const R = 4;
const Wb = 2;

function modeStr(n) {
  const m = n.mode.padStart(3, "0");
  const t = (d) => ((d & 4 ? "r" : "-") + (d & 2 ? "w" : "-") + (d & 1 ? "x" : "-"));
  return (n.type === "dir" ? "d" : "-") + t(+m[0]) + t(+m[1]) + t(+m[2]);
}

// ---------- tokenizer ----------
function tokenize(line) {
  const toks = [];
  let cur = "";
  let q = null;
  let has = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === q) q = null;
      else cur += c;
      continue;
    }
    if (c === "'" || c === '"') {
      q = c;
      has = true;
      continue;
    }
    if (c === "|" || c === ">") {
      if (cur || has) toks.push(cur);
      cur = "";
      has = false;
      if (c === ">" && line[i + 1] === ">") {
        toks.push({ op: ">>" });
        i++;
      } else toks.push({ op: c });
      continue;
    }
    if (/\s/.test(c)) {
      if (cur || has) toks.push(cur);
      cur = "";
      has = false;
      continue;
    }
    cur += c;
  }
  if (cur || has) toks.push(cur);
  return toks;
}

function globMatch(pat, name) {
  const re = new RegExp("^" + pat.replace(/[.+^${}()[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
  return re.test(name);
}

// ---------- commands ----------
function flagsOf(args) {
  const flags = new Set();
  const rest = [];
  for (const a of args) {
    if (/^-[a-zA-Z]+$/.test(a)) for (const ch of a.slice(1)) flags.add(ch);
    else rest.push(a);
  }
  return { flags, rest };
}

function makeCtx(st, step, who) {
  const resolve = (p) => norm(!p ? st.cwd : p.startsWith("/") ? p : p === "~" || p.startsWith("~/") ? st.home + p.slice(1) : st.cwd + "/" + p);
  const readFile = (p) => {
    const path = resolve(p);
    const n = st.fs[path];
    if (!n) return { err: `${p}: No such file or directory` };
    if (n.type === "dir") return { err: `${p}: Is a directory` };
    if (!canDo(st, n, who, R)) return { err: `${p}: Permission denied` };
    return { text: n.content };
  };
  const writeFile = (p, text, append) => {
    const path = resolve(p);
    const dir = st.fs[parent(path)];
    if (!dir || dir.type !== "dir") return `${p}: No such file or directory`;
    const n = st.fs[path];
    if (n && n.type === "dir") return `${p}: Is a directory`;
    if (n && !canDo(st, n, who, Wb)) return `${p}: Permission denied`;
    if (!n && !canDo(st, dir, who, Wb)) return `${p}: Permission denied`;
    if (n) n.content = append ? n.content + text : text;
    else st.fs[path] = { type: "file", content: text, mode: "644", owner: who, group: who };
    return null;
  };
  const children = (dir) =>
    Object.keys(st.fs)
      .filter((k) => k !== dir && parent(k) === dir)
      .sort();
  return { st, step, who, resolve, readFile, writeFile, children };
}

function inputText(ctx, files, stdin, cmd) {
  if (!files.length) return { text: stdin ?? "" };
  let text = "";
  const errs = [];
  for (const f of files) {
    const r = ctx.readFile(f);
    if (r.err) errs.push(`${cmd}: ${r.err}`);
    else text += r.text.endsWith("\n") || !r.text ? r.text : r.text + "\n";
  }
  return { text, err: errs.join("\n") };
}
const lines = (t) => (t.endsWith("\n") ? t.slice(0, -1) : t).split("\n").filter((x, i, a) => !(x === "" && a.length === 1));

const CMDS = {
  pwd: (a, i, c) => ({ out: c.st.cwd }),
  whoami: (a, i, c) => ({ out: c.who }),
  id: (a, i, c) => ({ out: c.who === "root" ? "uid=0(root) gid=0(root) groups=0(root)" : `uid=1000(${c.who}) gid=1000(${c.who}) groups=1000(${c.who}),27(sudo)` }),
  hostname: (a, i, c) => ({ out: c.step.host || "lab" }),
  date: () => ({ out: "Sun Dec  6 09:42:17 UTC 2026" }),
  echo: (a) => ({ out: a.join(" ") }),
  clear: () => ({ out: "", clear: true }),
  history: (a, i, c) => ({ out: c.st.cmds.map((x, n) => `  ${n + 1}  ${x}`).join("\n") }),
  help: () => ({
    out: "Available: ls cd pwd cat head tail grep wc sort uniq cut awk find chmod chown mkdir touch rm mv cp echo whoami id hostname uname ps kill sha256sum history clear sudo\nPipes (|) and redirection (> >>) work.",
  }),
  uname: (a, i, c) => {
    const { flags } = flagsOf(a);
    const u = c.step.uname || { s: "Linux", n: c.step.host || "lab", r: "6.8.0-45-generic", m: "x86_64" };
    if (flags.has("a")) return { out: `${u.s} ${u.n} ${u.r} #1 SMP ${u.m} GNU/Linux` };
    if (flags.has("r")) return { out: u.r };
    if (flags.has("m")) return { out: u.m };
    return { out: u.s };
  },
  cd: (a, i, c) => {
    const p = c.resolve(a[0] || "~");
    const n = c.st.fs[p];
    if (!n) return { err: `cd: ${a[0]}: No such file or directory` };
    if (n.type !== "dir") return { err: `cd: ${a[0]}: Not a directory` };
    if (!canDo(c.st, n, c.who, 1)) return { err: `cd: ${a[0]}: Permission denied` };
    c.st.cwd = p;
    return { out: "" };
  },
  ls: (a, i, c) => {
    const { flags, rest } = flagsOf(a);
    const targets = rest.length ? rest : ["."];
    const outs = [];
    const errs = [];
    for (const t of targets) {
      const p = c.resolve(t);
      const n = c.st.fs[p];
      if (!n) {
        errs.push(`ls: cannot access '${t}': No such file or directory`);
        continue;
      }
      let items;
      if (n.type === "dir") {
        if (!canDo(c.st, n, c.who, R)) {
          errs.push(`ls: cannot open directory '${t}': Permission denied`);
          continue;
        }
        items = c.children(p).filter((k) => flags.has("a") || !base(k).startsWith("."));
        if (flags.has("a")) items = [p + "/.", ...items];
      } else items = [p];
      if (targets.length > 1 && n.type === "dir") outs.push(t + ":");
      if (flags.has("l")) {
        if (n.type === "dir") outs.push("total " + items.length * 4);
        for (const k of items) {
          const isDot = k.endsWith("/.");
          const node = isDot ? n : c.st.fs[k];
          const size = node.type === "dir" ? 4096 : node.content.length;
          outs.push(`${modeStr(node)} 1 ${node.owner.padEnd(8)} ${node.group.padEnd(8)} ${String(size).padStart(6)} Dec  6 09:14 ${isDot ? "." : n.type === "dir" ? base(k) : t}`);
        }
      } else outs.push(items.map((k) => (k.endsWith("/.") ? "." : n.type === "dir" ? base(k) : t)).join("  "));
    }
    return { out: outs.join("\n"), err: errs.join("\n") };
  },
  cat: (a, stdin, c) => {
    const { rest } = flagsOf(a);
    const r = inputText(c, rest, stdin, "cat");
    return { out: r.text.replace(/\n$/, ""), err: r.err };
  },
  head: (a, stdin, c) => headTail(a, stdin, c, "head"),
  tail: (a, stdin, c) => headTail(a, stdin, c, "tail"),
  grep: (a, stdin, c) => {
    const { flags, rest } = flagsOf(a);
    if (!rest.length) return { err: "Usage: grep [OPTION]... PATTERNS [FILE]..." };
    const [pat, ...files] = rest;
    let re;
    try {
      re = new RegExp(pat, flags.has("i") ? "i" : "");
    } catch {
      return { err: "grep: invalid regular expression" };
    }
    let targets = files;
    if (flags.has("r") || flags.has("R")) {
      const root = c.resolve(files[0] || ".");
      targets = Object.keys(c.st.fs).filter((k) => c.st.fs[k].type === "file" && (k === root || k.startsWith(root + "/")));
    }
    const res = [];
    const errs = [];
    const many = targets.length > 1;
    const one = (text, name) => {
      const ls = lines(text);
      const hit = ls.map((l, n) => [l, n]).filter(([l]) => re.test(l) !== flags.has("v"));
      if (flags.has("c")) res.push((many ? name + ":" : "") + hit.length);
      else if (flags.has("l")) {
        if (hit.length) res.push(name);
      } else for (const [l, n] of hit) res.push((many ? name + ":" : "") + (flags.has("n") ? n + 1 + ":" : "") + l);
    };
    if (!targets.length) one(stdin ?? "", "(stdin)");
    for (const f of targets) {
      const r = c.readFile(f);
      if (r.err) errs.push("grep: " + r.err);
      else one(r.text, f);
    }
    return { out: res.join("\n"), err: errs.join("\n") };
  },
  wc: (a, stdin, c) => {
    const { flags, rest } = flagsOf(a);
    const r = inputText(c, rest, stdin, "wc");
    const t = r.text;
    const l = t ? t.split("\n").length - (t.endsWith("\n") ? 1 : 0) : 0;
    const w = t.split(/\s+/).filter(Boolean).length;
    const name = rest.length === 1 ? " " + rest[0] : "";
    if (flags.has("l")) return { out: l + name, err: r.err };
    if (flags.has("w")) return { out: w + name, err: r.err };
    if (flags.has("c")) return { out: t.length + name, err: r.err };
    return { out: `${l} ${w} ${t.length}${name}`, err: r.err };
  },
  sort: (a, stdin, c) => {
    const { flags, rest } = flagsOf(a);
    let key = null;
    const files = [];
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "-k") key = +rest[++i];
      else if (/^-k\d+$/.test(rest[i])) key = +rest[i].slice(2);
      else files.push(rest[i]);
    }
    const r = inputText(c, files, stdin, "sort");
    let ls = r.text ? lines(r.text) : [];
    const val = (l) => (key ? l.trim().split(/\s+/)[key - 1] || "" : l);
    if (flags.has("n")) ls.sort((x, y) => parseFloat(val(x)) - parseFloat(val(y)) || val(x).localeCompare(val(y)));
    else ls.sort((x, y) => (val(x) < val(y) ? -1 : val(x) > val(y) ? 1 : 0));
    if (flags.has("r")) ls.reverse();
    if (flags.has("u")) ls = ls.filter((x, i) => i === 0 || x !== ls[i - 1]);
    return { out: ls.join("\n"), err: r.err };
  },
  uniq: (a, stdin, c) => {
    const { flags, rest } = flagsOf(a);
    const r = inputText(c, rest, stdin, "uniq");
    const ls = r.text ? lines(r.text) : [];
    const out = [];
    for (const l of ls) {
      const last = out[out.length - 1];
      if (last && last.l === l) last.n++;
      else out.push({ l, n: 1 });
    }
    return { out: out.map((o) => (flags.has("c") ? String(o.n).padStart(7) + " " + o.l : o.l)).join("\n"), err: r.err };
  },
  cut: (a, stdin, c) => {
    let d = "\t";
    let f = null;
    const files = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-d") d = a[++i];
      else if (a[i].startsWith("-d")) d = a[i].slice(2);
      else if (a[i] === "-f") f = a[++i];
      else if (a[i].startsWith("-f")) f = a[i].slice(2);
      else files.push(a[i]);
    }
    if (!f) return { err: "cut: you must specify a list of fields" };
    const idx = f.split(",").map((x) => +x - 1);
    const r = inputText(c, files, stdin, "cut");
    return { out: (r.text ? lines(r.text) : []).map((l) => idx.map((i) => l.split(d)[i] ?? "").join(d)).join("\n"), err: r.err };
  },
  awk: (a, stdin, c) => {
    let sep = /\s+/;
    const rest = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "-F") sep = a[++i];
      else if (a[i].startsWith("-F")) sep = a[i].slice(2);
      else rest.push(a[i]);
    }
    const prog = rest[0] || "";
    const m = prog.match(/^\s*\{\s*print\s+([$\dNF,\s]+)\s*\}\s*$/);
    if (!m) return { err: "awk: only '{print $N}' is supported in this lab" };
    const cols = m[1].split(",").map((x) => (x.trim() === "$NF" ? "NF" : +x.trim().replace("$", "")));
    const r = inputText(c, rest.slice(1), stdin, "awk");
    return {
      out: (r.text ? lines(r.text) : [])
        .map((l) => {
          const parts = typeof sep === "string" ? l.split(sep) : l.trim().split(sep);
          return cols.map((n) => (n === "NF" ? parts[parts.length - 1] : n === 0 ? l : parts[n - 1] ?? "")).join(" ");
        })
        .join("\n"),
      err: r.err,
    };
  },
  find: (a, i, c) => {
    const start = a[0] && !a[0].startsWith("-") ? a[0] : ".";
    const root = c.resolve(start);
    let name = null;
    let type = null;
    let perm = null;
    for (let k = 0; k < a.length; k++) {
      if (a[k] === "-name" || a[k] === "-iname") name = a[++k];
      else if (a[k] === "-type") type = a[++k];
      else if (a[k] === "-perm") perm = a[++k];
    }
    const out = Object.keys(c.st.fs)
      .filter((k) => k === root || k.startsWith(root === "/" ? "/" : root + "/"))
      .sort()
      .filter((k) => {
        const n = c.st.fs[k];
        if (name && !globMatch(name, base(k))) return false;
        if (type === "f" && n.type !== "file") return false;
        if (type === "d" && n.type !== "dir") return false;
        if (perm && n.mode !== perm.replace(/^-/, "")) return false;
        return true;
      })
      .map((k) => (start.startsWith("/") ? k : "." + k.slice(root.length) || "."));
    return { out: out.join("\n") };
  },
  chmod: (a, i, c) => {
    if (a.length < 2) return { err: "chmod: missing operand" };
    const [spec, ...files] = a;
    const errs = [];
    for (const f of files) {
      const n = c.st.fs[c.resolve(f)];
      if (!n) {
        errs.push(`chmod: cannot access '${f}': No such file or directory`);
        continue;
      }
      if (c.who !== "root" && n.owner !== c.who) {
        errs.push(`chmod: changing permissions of '${f}': Operation not permitted`);
        continue;
      }
      if (/^[0-7]{3,4}$/.test(spec)) {
        n.mode = spec.slice(-3);
        continue;
      }
      const m = n.mode.padStart(3, "0").split("").map(Number);
      let ok = true;
      for (const part of spec.split(",")) {
        const mm = part.match(/^([ugoa]*)([+\-=])([rwx]*)$/);
        if (!mm) {
          ok = false;
          break;
        }
        const who = mm[1] === "" || mm[1].includes("a") ? "ugo" : mm[1];
        const bits = (mm[3].includes("r") ? 4 : 0) | (mm[3].includes("w") ? 2 : 0) | (mm[3].includes("x") ? 1 : 0);
        ["u", "g", "o"].forEach((w, idx) => {
          if (!who.includes(w)) return;
          if (mm[2] === "+") m[idx] |= bits;
          else if (mm[2] === "-") m[idx] &= ~bits;
          else m[idx] = bits;
        });
      }
      if (!ok) {
        errs.push(`chmod: invalid mode: '${spec}'`);
        break;
      }
      n.mode = m.join("");
    }
    return { out: "", err: errs.join("\n") };
  },
  chown: (a, i, c) => {
    if (a.length < 2) return { err: "chown: missing operand" };
    if (c.who !== "root") return { err: `chown: changing ownership of '${a[1]}': Operation not permitted` };
    const [spec, ...files] = a;
    const [u, g] = spec.split(":");
    for (const f of files) {
      const n = c.st.fs[c.resolve(f)];
      if (!n) return { err: `chown: cannot access '${f}': No such file or directory` };
      if (u) n.owner = u;
      if (g) n.group = g;
    }
    return { out: "" };
  },
  mkdir: (a, i, c) => {
    const { flags, rest } = flagsOf(a);
    const errs = [];
    for (const d of rest) {
      const p = c.resolve(d);
      if (c.st.fs[p]) {
        if (!flags.has("p")) errs.push(`mkdir: cannot create directory '${d}': File exists`);
        continue;
      }
      const chain = [];
      let q = p;
      while (!c.st.fs[q]) {
        chain.unshift(q);
        q = parent(q);
      }
      if (chain.length > 1 && !flags.has("p")) {
        errs.push(`mkdir: cannot create directory '${d}': No such file or directory`);
        continue;
      }
      if (!canDo(c.st, c.st.fs[q], c.who, Wb)) {
        errs.push(`mkdir: cannot create directory '${d}': Permission denied`);
        continue;
      }
      for (const x of chain) c.st.fs[x] = { type: "dir", mode: "755", owner: c.who, group: c.who };
    }
    return { out: "", err: errs.join("\n") };
  },
  touch: (a, i, c) => {
    const errs = [];
    for (const f of a) if (!c.st.fs[c.resolve(f)]) {
      const e = c.writeFile(f, "", false);
      if (e) errs.push("touch: cannot touch " + e);
    }
    return { out: "", err: errs.join("\n") };
  },
  rm: (a, i, c) => {
    const { flags, rest } = flagsOf(a);
    const errs = [];
    for (const f of rest) {
      const p = c.resolve(f);
      const n = c.st.fs[p];
      if (!n) {
        if (!flags.has("f")) errs.push(`rm: cannot remove '${f}': No such file or directory`);
        continue;
      }
      if (n.type === "dir" && !flags.has("r")) {
        errs.push(`rm: cannot remove '${f}': Is a directory`);
        continue;
      }
      if (!canDo(c.st, c.st.fs[parent(p)], c.who, Wb)) {
        errs.push(`rm: cannot remove '${f}': Permission denied`);
        continue;
      }
      for (const k of Object.keys(c.st.fs)) if (k === p || k.startsWith(p + "/")) delete c.st.fs[k];
    }
    return { out: "", err: errs.join("\n") };
  },
  cp: (a, i, c) => copyMove(a, c, false),
  mv: (a, i, c) => copyMove(a, c, true),
  ps: (a, i, c) => {
    const ef = a.includes("-ef");
    const head = ef ? "UID          PID    PPID  CMD" : "USER         PID %CPU %MEM COMMAND";
    const rows = c.st.procs.map((p) =>
      ef ? `${p.user.padEnd(12)} ${String(p.pid).padStart(4)} ${String(p.ppid ?? 1).padStart(7)}  ${p.cmd}` : `${p.user.padEnd(12)} ${String(p.pid).padStart(4)} ${String(p.cpu ?? 0.0).padStart(4)} ${String(p.mem ?? 0.1).padStart(4)} ${p.cmd}`,
    );
    return { out: [head, ...rows].join("\n") };
  },
  kill: (a, i, c) => {
    const pids = a.filter((x) => /^\d+$/.test(x)).map(Number);
    if (!pids.length) return { err: "kill: usage: kill [-9] pid" };
    const errs = [];
    for (const pid of pids) {
      const p = c.st.procs.find((x) => x.pid === pid);
      if (!p) errs.push(`kill: (${pid}) - No such process`);
      else if (c.who !== "root" && p.user !== c.who) errs.push(`kill: (${pid}) - Operation not permitted`);
      else c.st.procs = c.st.procs.filter((x) => x.pid !== pid && x.ppid !== pid);
    }
    return { out: "", err: errs.join("\n") };
  },
  sha256sum: (a, stdin, c) => {
    if (!a.length) return { out: sha256(stdin ?? "") + "  -" };
    const out = [];
    const errs = [];
    for (const f of a) {
      const r = c.readFile(f);
      if (r.err) errs.push("sha256sum: " + r.err);
      else out.push(sha256(r.text) + "  " + f);
    }
    return { out: out.join("\n"), err: errs.join("\n") };
  },
};

function headTail(a, stdin, c, cmd) {
  let n = 10;
  const files = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "-n") n = +a[++i];
    else if (/^-n?\d+$/.test(a[i])) n = +a[i].replace(/^-n?/, "");
    else files.push(a[i]);
  }
  const r = inputText(c, files, stdin, cmd);
  const ls = r.text ? lines(r.text) : [];
  return { out: (cmd === "head" ? ls.slice(0, n) : ls.slice(-n)).join("\n"), err: r.err };
}

function copyMove(a, c, move) {
  const { rest } = flagsOf(a);
  const name = move ? "mv" : "cp";
  if (rest.length < 2) return { err: `${name}: missing file operand` };
  const dst = rest[rest.length - 1];
  const errs = [];
  for (const s of rest.slice(0, -1)) {
    const sp = c.resolve(s);
    const n = c.st.fs[sp];
    if (!n) {
      errs.push(`${name}: cannot stat '${s}': No such file or directory`);
      continue;
    }
    if (n.type === "dir" && !move) {
      errs.push(`cp: -r not specified; omitting directory '${s}'`);
      continue;
    }
    let dp = c.resolve(dst);
    if (c.st.fs[dp]?.type === "dir") dp = dp + "/" + base(sp);
    if (!c.st.fs[parent(dp)]) {
      errs.push(`${name}: cannot create '${dst}': No such file or directory`);
      continue;
    }
    if (!canDo(c.st, c.st.fs[parent(dp)], c.who, Wb)) {
      errs.push(`${name}: cannot create '${dst}': Permission denied`);
      continue;
    }
    if (move) {
      for (const k of Object.keys(c.st.fs))
        if (k === sp || k.startsWith(sp + "/")) {
          c.st.fs[dp + k.slice(sp.length)] = c.st.fs[k];
          delete c.st.fs[k];
        }
    } else {
      if (!canDo(c.st, n, c.who, R)) {
        errs.push(`cp: cannot open '${s}' for reading: Permission denied`);
        continue;
      }
      c.st.fs[dp] = { ...n, owner: c.who, group: c.who };
    }
  }
  return { out: "", err: errs.join("\n") };
}

export function shellPrompt(st, step) {
  const dir = st.cwd === st.home ? "~" : st.cwd.startsWith(st.home + "/") ? "~" + st.cwd.slice(st.home.length) : st.cwd;
  return `${st.user}@${step.host || "lab"}:${dir}${st.user === "root" ? "#" : "$"}`;
}

export function runShell(prev, step, line) {
  const st = structuredClone(prev);
  const raw = line.trim();
  if (!raw) return { state: st, out: "" };
  st.cmds = [...st.cmds, raw];
  // canned programs defined by the step (e.g. "ip a", "systemctl status ssh")
  if (step.programs && Object.prototype.hasOwnProperty.call(step.programs, raw)) return { state: st, out: step.programs[raw] };
  const toks = tokenize(raw);
  const segs = [[]];
  let redirect = null;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (typeof t === "object") {
      if (t.op === "|") segs.push([]);
      else {
        redirect = { append: t.op === ">>", file: toks[i + 1] };
        i++;
      }
    } else segs[segs.length - 1].push(t);
  }
  let stdin = null;
  let errs = [];
  let clear = false;
  for (const seg of segs) {
    let args = seg;
    let who = st.user;
    if (args[0] === "sudo") {
      if (step.noSudo) {
        errs.push(`${st.user} is not in the sudoers file. This incident will be reported.`);
        stdin = "";
        continue;
      }
      who = "root";
      args = args.slice(1);
    }
    const [cmd, ...rest] = args;
    if (!cmd) {
      errs.push("bash: syntax error near unexpected token `|'");
      stdin = "";
      continue;
    }
    const fn = CMDS[cmd];
    const ctx = makeCtx(st, step, who);
    let r;
    if (fn) r = fn(rest, stdin, ctx);
    else if (step.programs && step.programs[cmd + " *"] !== undefined) r = { out: step.programs[cmd + " *"] };
        else if (step.programs && Object.keys(step.programs).some((k) => k === cmd || k.startsWith(cmd + " ")))
      r = { err: `${cmd}: this tool is available in this lab, but not with these options. Check the task for the exact command.` };
    else r = { err: unknownCommandMessage(cmd, { available: Object.keys(CMDS) }) };
    if (r.clear) clear = true;
    if (r.err) errs.push(r.err);
    stdin = r.out ?? "";
  }
  let out = stdin ?? "";
  if (redirect) {
    if (!redirect.file || typeof redirect.file !== "string") errs.push("bash: syntax error near unexpected token `newline'");
    else {
      const e = makeCtx(st, step, st.user).writeFile(redirect.file, out ? out + "\n" : "", redirect.append);
      if (e) errs.push("bash: " + e);
    }
    out = "";
  }
  return { state: st, out: [out, ...errs].filter(Boolean).join("\n"), clear, err: errs.length > 0 };
}

export function evaluateShell(step, state) {
  const st = state || initShell(step);
  const problems = [];
  const res = (p) => norm(p.startsWith("/") ? p : st.home + "/" + p.replace(/^~\//, ""));
  for (const g of step.goals || []) {
    const n = g.path ? st.fs[res(g.path)] : null;
    let ok = true;
    if (g.type === "mode") ok = !!n && n.mode === g.mode;
    else if (g.type === "exists") ok = !!n === (g.expect !== false) && (!g.kind || !n || n.type === g.kind);
    else if (g.type === "contains") ok = !!n && n.type === "file" && new RegExp(g.test, g.flags || "i").test(n.content);
    else if (g.type === "owner") ok = !!n && n.owner === g.owner;
    else if (g.type === "killed") ok = !st.procs.some((p) => p.pid === g.pid);
    else if (g.type === "alive") ok = st.procs.some((p) => p.pid === g.pid);
    else if (g.type === "cmd") ok = st.cmds.some((c) => new RegExp(g.test, "i").test(c));
    else if (g.type === "cwd") ok = st.cwd === res(g.path);
    if (!ok) problems.push(g.fail || "A goal is not reached yet.");
  }
  return problems;
}

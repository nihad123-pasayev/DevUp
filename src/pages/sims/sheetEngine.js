// Spreadsheet sim engine: a small Excel/Google Sheets compatible formula engine plus sort, filter,
// conditional formatting, pivot and the check evaluator. Pure JS, no dependencies.

export const colName = (c) => {
  let s = "";
  c++;
  while (c > 0) {
    const m = (c - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    c = Math.floor((c - 1) / 26);
  }
  return s;
};
export const colIndex = (s) => {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};
export const refKey = (r, c) => colName(c) + (r + 1);
export function parseRef(s) {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(s).trim());
  return m ? { r: +m[2] - 1, c: colIndex(m[1]) } : null;
}
export function parseRange(s) {
  const [a, b] = String(s).split(":");
  const p = parseRef(a);
  const q = parseRef(b || a);
  if (!p || !q) return null;
  return { r1: Math.min(p.r, q.r), c1: Math.min(p.c, q.c), r2: Math.max(p.r, q.r), c2: Math.max(p.c, q.c) };
}
export const rangeText = (g) => refKey(g.r1, g.c1) + ":" + refKey(g.r2, g.c2);
export function refsIn(range) {
  const g = typeof range === "string" ? parseRange(range) : range;
  const out = [];
  if (!g) return out;
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) out.push(refKey(r, c));
  return out;
}

class XlErr extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const E = (c) => new XlErr(c);
export const isErr = (v) => v !== null && typeof v === "object" && "err" in v;
const isRange = (v) => v !== null && typeof v === "object" && "range" in v;

const EPOCH = Date.UTC(1899, 11, 30);
export const toSerial = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5);
export const fromSerial = (n) => new Date(EPOCH + Math.floor(n) * 864e5);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const numStr = (n) => (Number.isInteger(n) && Math.abs(n) < 1e15 ? String(n) : String(+n.toPrecision(15)));
function rnd(x, n) {
  const f = Math.pow(10, n);
  return (Math.sign(x) * Math.floor(Math.abs(x) * f + 0.5 + 1e-9)) / f;
}

function fmtDate(n, pat) {
  const d = fromSerial(n);
  const Y = d.getUTCFullYear();
  const M = d.getUTCMonth();
  const D = d.getUTCDate();
  const W = d.getUTCDay();
  const p2 = (x) => String(x).padStart(2, "0");
  return pat.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/gi, (t) => {
    switch (t.toLowerCase()) {
      case "yyyy": return String(Y);
      case "yy": return p2(Y % 100);
      case "mmmm": return MONTHS[M];
      case "mmm": return MONTHS[M].slice(0, 3);
      case "mm": return p2(M + 1);
      case "m": return String(M + 1);
      case "dddd": return DAYS[W];
      case "ddd": return DAYS[W].slice(0, 3);
      case "dd": return p2(D);
      default: return String(D);
    }
  });
}

export function fmtValue(v, f) {
  if (v === null || v === undefined) return "";
  if (isErr(v)) return v.err;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "string") return v;
  if (!f || f === "general") return String(+v.toPrecision(10));
  if (f === "text") return numStr(v);
  if (f === "date") return fmtDate(v, "yyyy-mm-dd");
  if (/[ymd]/i.test(f) && !/[0#]/.test(f)) return fmtDate(v, f);
  const pct = f.includes("%");
  const dec = ((f.split(".")[1] || "").match(/[0#]/g) || []).length;
  const x = pct ? v * 100 : v;
  let s = rnd(Math.abs(x), dec).toFixed(dec);
  if (f.includes(",")) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, (m, off) => (s.indexOf(".") === -1 || off < s.indexOf(".") ? "," : ""));
  const pre = (/^[^0#,.%]+/.exec(f) || [""])[0];
  return (x < 0 && +s !== 0 ? "-" : "") + pre + s + (pct ? "%" : "");
}

// ---------- parsing ----------
function tokenize(src) {
  const t = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let s = "";
      for (;;) {
        if (j >= src.length) throw new Error("unterminated text");
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            s += '"';
            j += 2;
            continue;
          }
          break;
        }
        s += src[j++];
      }
      t.push({ k: "str", v: s, s: i, e: j + 1 });
      i = j + 1;
      continue;
    }
    const rest = src.slice(i);
    let m;
    if ((m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(rest))) {
      t.push({ k: "num", v: parseFloat(m[0]), s: i, e: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if ((m = /^#(N\/A|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|NULL!)/i.exec(rest))) {
      t.push({ k: "err", v: m[0].toUpperCase(), s: i, e: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if ((m = /^\$?[A-Za-z]{1,3}\$?\d+(?![A-Za-z0-9_(])/.exec(rest))) {
      t.push({ k: "ref", v: m[0], s: i, e: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if ((m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest))) {
      const nm = m[0];
      const s0 = i;
      i += nm.length;
      if (src[i] === "(") t.push({ k: "fn", v: nm.toUpperCase(), s: s0, e: i });
      else if (/^(TRUE|FALSE)$/i.test(nm)) t.push({ k: "bool", v: nm.toUpperCase() === "TRUE", s: s0, e: i });
      else t.push({ k: "name", v: nm, s: s0, e: i });
      continue;
    }
    if ((m = /^(<>|<=|>=|[-+*/^&=<>():,;%])/.exec(rest))) {
      t.push({ k: "op", v: m[0] === ";" ? "," : m[0], s: i, e: i + m[0].length });
      i += m[0].length;
      continue;
    }
    throw new Error("unexpected " + ch);
  }
  return t;
}

const AST = new Map();
function parse(f) {
  if (AST.has(f)) return AST.get(f);
  let node;
  try {
    const t = tokenize(f.slice(1));
    let p = 0;
    const isOp = (v) => t[p] && t[p].k === "op" && t[p].v === v;
    const cmp = () => {
      let a = cat();
      while (t[p] && t[p].k === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(t[p].v)) {
        const op = t[p++].v;
        a = { t: "bin", op, a, b: cat() };
      }
      return a;
    };
    const cat = () => {
      let a = add();
      while (isOp("&")) {
        p++;
        a = { t: "bin", op: "&", a, b: add() };
      }
      return a;
    };
    const add = () => {
      let a = mul();
      while (isOp("+") || isOp("-")) {
        const op = t[p++].v;
        a = { t: "bin", op, a, b: mul() };
      }
      return a;
    };
    const mul = () => {
      let a = pow();
      while (isOp("*") || isOp("/")) {
        const op = t[p++].v;
        a = { t: "bin", op, a, b: pow() };
      }
      return a;
    };
    const pow = () => {
      let a = unary();
      while (isOp("^")) {
        p++;
        a = { t: "bin", op: "^", a, b: unary() };
      }
      return a;
    };
    const unary = () => {
      if (isOp("-")) {
        p++;
        return { t: "neg", a: unary() };
      }
      if (isOp("+")) {
        p++;
        return unary();
      }
      return post();
    };
    const post = () => {
      let a = prim();
      while (isOp("%")) {
        p++;
        a = { t: "pct", a };
      }
      return a;
    };
    const prim = () => {
      const k = t[p++];
      if (!k) throw new Error("unexpected end");
      if (k.k === "num") return { t: "lit", v: k.v };
      if (k.k === "str") return { t: "lit", v: k.v };
      if (k.k === "bool") return { t: "lit", v: k.v };
      if (k.k === "err") return { t: "err", v: k.v };
      if (k.k === "ref") {
        const a = parseRef(k.v);
        if (isOp(":") && t[p + 1] && t[p + 1].k === "ref") {
          p++;
          const b = parseRef(t[p++].v);
          return { t: "range", r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
        }
        return { t: "range", r1: a.r, c1: a.c, r2: a.r, c2: a.c };
      }
      if (k.k === "fn") {
        if (!isOp("(")) throw new Error("expected (");
        p++;
        const args = [];
        if (!isOp(")")) {
          for (;;) {
            if (isOp(",") || isOp(")")) args.push({ t: "empty" });
            else args.push(cmp());
            if (isOp(",")) {
              p++;
              continue;
            }
            break;
          }
        }
        if (!isOp(")")) throw new Error("expected )");
        p++;
        return { t: "fn", name: k.v, args };
      }
      if (k.k === "op" && k.v === "(") {
        const a = cmp();
        if (!isOp(")")) throw new Error("expected )");
        p++;
        return a;
      }
      throw new Error("unexpected token");
    };
    node = cmp();
    if (p < t.length) throw new Error("unexpected token");
  } catch {
    node = { t: "err", v: "#NAME?" };
  }
  AST.set(f, node);
  return node;
}

// Shift the relative references of a formula (copy / fill / sort).
export function shiftFormula(f, dr, dc) {
  if (typeof f !== "string" || f[0] !== "=") return f;
  let toks;
  try {
    toks = tokenize(f.slice(1));
  } catch {
    return f;
  }
  let out = "=";
  let last = 0;
  const body = f.slice(1);
  for (const k of toks) {
    if (k.k !== "ref") continue;
    const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(k.v);
    let c = colIndex(m[2]);
    let r = +m[4] - 1;
    if (!m[1]) c += dc;
    if (!m[3]) r += dr;
    out += body.slice(last, k.s) + (r < 0 || c < 0 ? "#REF!" : (m[1] ? "$" : "") + colName(c) + (m[3] ? "$" : "") + (r + 1));
    last = k.e;
  }
  return out + body.slice(last);
}

// ---------- values ----------
export function interp(rv) {
  if (rv === undefined || rv === null || rv === "") return { v: null };
  if (typeof rv === "number" || typeof rv === "boolean") return { v: rv };
  const s = String(rv);
  if (s[0] === "=" && s.length > 1) return { f: s };
  if (s[0] === "'") return { v: s.slice(1) };
  if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return { v: Number(s) };
  if (/^[-+]?\d+(\.\d+)?%$/.test(s)) return { v: parseFloat(s) / 100 };
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return { v: toSerial(+m[1], +m[2], +m[3]) };
  m = /^(true|false)$/i.exec(s);
  if (m) return { v: m[1].toLowerCase() === "true" };
  return { v: s };
}
export function autoFmt(rv) {
  if (typeof rv !== "string") return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(rv) && interp(rv).v !== rv) return "date";
  if (/^[-+]?\d+(\.\d+)?%$/.test(rv)) return "0%";
  return undefined;
}

const cmpRank = (v) => (typeof v === "number" ? 1 : typeof v === "string" ? 2 : 3);
function cmpVals(a, b) {
  if (a === null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b === null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  const ra = cmpRank(a);
  const rb = cmpRank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 2) {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  return +a - +b;
}

const wildRe = (s) => new RegExp("^" + s.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");

// COUNTIF style criteria
export function critFn(c) {
  if (typeof c === "number") return (v) => typeof v === "number" && v === c;
  if (typeof c === "boolean") return (v) => v === c;
  let s = c === null ? "" : String(c);
  let op = "=";
  const m = /^(<>|<=|>=|=|<|>)([\s\S]*)$/.exec(s);
  if (m) {
    op = m[1];
    s = m[2];
  }
  const isNum = s.trim() !== "" && !isNaN(Number(s));
  const n = isNum ? Number(s) : null;
  const wild = /[*?]/.test(s);
  const re = wild ? wildRe(s) : null;
  const same = (v) => {
    if (n !== null) return (typeof v === "number" && v === n) || (typeof v === "string" && v.trim() === s.trim());
    if (s === "") return v === null || v === "";
    if (typeof v !== "string") return false;
    return re ? re.test(v) : v.toLowerCase() === s.toLowerCase();
  };
  return (v) => {
    if (isErr(v)) return false;
    if (op === "=") return same(v);
    if (op === "<>") return !same(v);
    if (n !== null) {
      if (typeof v !== "number") return false;
      return op === "<" ? v < n : op === ">" ? v > n : op === "<=" ? v <= n : v >= n;
    }
    if (typeof v !== "string") return false;
    const x = v.toLowerCase();
    const y = s.toLowerCase();
    return op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y;
  };
}

// ---------- the sheet ----------
export function makeSheet(raw) {
  const cache = new Map();
  const stack = new Set();
  const rawAt = (r, c) => raw[refKey(r, c)];

  function cell(r, c) {
    const k = refKey(r, c);
    if (cache.has(k)) return cache.get(k);
    const p = interp(rawAt(r, c));
    if (!p.f) {
      cache.set(k, p.v);
      return p.v;
    }
    if (stack.has(k)) return { err: "#CIRC!" };
    stack.add(k);
    let v;
    try {
      v = sc(ev(parse(p.f)));
      if (isErr(v)) v = { err: v.err };
      else if (v === null || v === undefined) v = 0;
    } catch (e) {
      if (e instanceof XlErr) v = { err: e.code };
      else throw e;
    }
    stack.delete(k);
    cache.set(k, v);
    return v;
  }
  const sc = (v) => (isRange(v) ? cell(v.range.r1, v.range.c1) : v);
  const val = (v) => {
    v = sc(v);
    if (isErr(v)) throw E(v.err);
    return v === undefined ? null : v;
  };
  const num = (v) => {
    v = val(v);
    if (v === null) return 0;
    if (typeof v === "number") return v;
    if (typeof v === "boolean") return +v;
    const s = v.trim();
    if (s === "" || isNaN(Number(s))) throw E("#VALUE!");
    return Number(s);
  };
  const txt = (v) => {
    v = val(v);
    return v === null ? "" : typeof v === "string" ? v : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : numStr(v);
  };
  const bool = (v) => {
    v = val(v);
    if (v === null) return false;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    if (/^true$/i.test(v)) return true;
    if (/^false$/i.test(v)) return false;
    throw E("#VALUE!");
  };
  const grid = (v) => {
    if (!isRange(v)) return [[val(v)]];
    const { r1, c1, r2, c2 } = v.range;
    const out = [];
    for (let r = r1; r <= r2; r++) {
      const row = [];
      for (let c = c1; c <= c2; c++) row.push(cell(r, c));
      out.push(row);
    }
    return out;
  };
  const flatCells = (v) => grid(v).flat();
  const eachNum = (args, f) => {
    for (const a of args) {
      if (isRange(a)) {
        for (const v of flatCells(a)) {
          if (isErr(v)) throw E(v.err);
          if (typeof v === "number") f(v);
        }
      } else {
        const v = val(a);
        if (v === null) continue;
        f(num(v));
      }
    }
  };
  const nums = (args) => {
    const o = [];
    eachNum(args, (x) => o.push(x));
    return o;
  };
  const same = (a, b) => {
    if (a === null || b === null) return a === b;
    if (typeof a === "string" && typeof b === "string") return a.toLowerCase() === b.toLowerCase();
    return typeof a === typeof b && a === b;
  };
  function findIdx(key, arr, mode) {
    if (mode === 0) {
      if (typeof key === "string" && /[*?]/.test(key)) {
        const re = wildRe(key);
        return arr.findIndex((v) => typeof v === "string" && re.test(v));
      }
      return arr.findIndex((v) => same(v, key));
    }
    let best = -1;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (v === null || isErr(v) || cmpRank(v) !== cmpRank(key)) continue;
      const d = cmpVals(v, key);
      if (mode === 1) {
        if (d <= 0) best = i;
        else break;
      } else if (d >= 0 && (best < 0 || cmpVals(v, arr[best]) < 0)) best = i;
    }
    return best;
  }
  const crit = (rng, c) => {
    const f = critFn(val(c));
    return flatCells(rng).map((v) => f(v));
  };
  const condSets = (pairs) => {
    let mask = null;
    for (let i = 0; i < pairs.length; i += 2) {
      const m = crit(pairs[i], pairs[i + 1]);
      if (mask && m.length !== mask.length) throw E("#VALUE!");
      mask = mask ? mask.map((x, j) => x && m[j]) : m;
    }
    return mask;
  };
  const pick = (rng, mask) => flatCells(rng).filter((_, i) => mask[i]);
  const numsOf = (arr) => arr.filter((v) => typeof v === "number");
  const cellText = (v) => {
    if (isErr(v)) throw E(v.err);
    return v === null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : typeof v === "number" ? numStr(v) : v;
  };
  const text = (args) => args.map((a) => txt(a));
  const logic = (a) => {
    const v = a.flatMap((x) => flatCells(x)).filter((x) => x !== null && typeof x !== "string");
    const e = v.find((x) => isErr(x));
    if (e) throw E(e.err);
    return v;
  };

  const FN = {
    SUM: (a) => nums(a).reduce((x, y) => x + y, 0),
    AVERAGE: (a) => {
      const n = nums(a);
      if (!n.length) throw E("#DIV/0!");
      return n.reduce((x, y) => x + y, 0) / n.length;
    },
    MIN: (a) => Math.min(...nums(a), ...(nums(a).length ? [] : [0])),
    MAX: (a) => Math.max(...nums(a), ...(nums(a).length ? [] : [0])),
    PRODUCT: (a) => nums(a).reduce((x, y) => x * y, 1),
    MEDIAN: (a) => {
      const n = nums(a).sort((x, y) => x - y);
      if (!n.length) throw E("#NUM!");
      const m = n.length >> 1;
      return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2;
    },
    COUNT: (a) => {
      let k = 0;
      for (const x of a) {
        if (isRange(x)) k += flatCells(x).filter((v) => typeof v === "number").length;
        else {
          const v = val(x);
          if (typeof v === "number" || typeof v === "boolean") k++;
        }
      }
      return k;
    },
    COUNTA: (a) => a.reduce((k, x) => k + flatCells(x).filter((v) => v !== null).length, 0),
    COUNTBLANK: (a) => a.reduce((k, x) => k + flatCells(x).filter((v) => v === null || v === "").length, 0),
    ROUND: (a) => rnd(num(a[0]), a.length > 1 ? Math.trunc(num(a[1])) : 0),
    ROUNDUP: (a) => {
      const f = Math.pow(10, a.length > 1 ? Math.trunc(num(a[1])) : 0);
      const x = num(a[0]);
      return (Math.sign(x) * Math.ceil(Math.abs(x) * f - 1e-9)) / f;
    },
    ROUNDDOWN: (a) => {
      const f = Math.pow(10, a.length > 1 ? Math.trunc(num(a[1])) : 0);
      const x = num(a[0]);
      return (Math.sign(x) * Math.floor(Math.abs(x) * f + 1e-9)) / f;
    },
    ABS: (a) => Math.abs(num(a[0])),
    INT: (a) => Math.floor(num(a[0])),
    MOD: (a) => {
      const x = num(a[0]);
      const y = num(a[1]);
      if (y === 0) throw E("#DIV/0!");
      return x - y * Math.floor(x / y);
    },
    POWER: (a) => {
      const r = Math.pow(num(a[0]), num(a[1]));
      if (!isFinite(r)) throw E("#NUM!");
      return r;
    },
    SQRT: (a) => {
      const x = num(a[0]);
      if (x < 0) throw E("#NUM!");
      return Math.sqrt(x);
    },
    SUMPRODUCT: (a) => {
      const gs = a.map((x) => grid(x).flat());
      if (gs.some((g) => g.length !== gs[0].length)) throw E("#VALUE!");
      let s = 0;
      for (let i = 0; i < gs[0].length; i++) {
        let p = 1;
        for (const g of gs) {
          if (isErr(g[i])) throw E(g[i].err);
          p *= typeof g[i] === "number" ? g[i] : 0;
        }
        s += p;
      }
      return s;
    },
    COUNTIF: (a) => crit(a[0], a[1]).filter(Boolean).length,
    SUMIF: (a) => {
      const m = crit(a[0], a[1]);
      return numsOf(pick(a.length > 2 ? a[2] : a[0], m)).reduce((x, y) => x + y, 0);
    },
    AVERAGEIF: (a) => {
      const n = numsOf(pick(a.length > 2 ? a[2] : a[0], crit(a[0], a[1])));
      if (!n.length) throw E("#DIV/0!");
      return n.reduce((x, y) => x + y, 0) / n.length;
    },
    COUNTIFS: (a) => condSets(a).filter(Boolean).length,
    SUMIFS: (a) => numsOf(pick(a[0], condSets(a.slice(1)))).reduce((x, y) => x + y, 0),
    AVERAGEIFS: (a) => {
      const n = numsOf(pick(a[0], condSets(a.slice(1))));
      if (!n.length) throw E("#DIV/0!");
      return n.reduce((x, y) => x + y, 0) / n.length;
    },
    MAXIFS: (a) => Math.max(0, ...numsOf(pick(a[0], condSets(a.slice(1))))),
    MINIFS: (a) => {
      const n = numsOf(pick(a[0], condSets(a.slice(1))));
      return n.length ? Math.min(...n) : 0;
    },
    AND: (a) => logic(a).every((x) => !!x),
    OR: (a) => logic(a).some((x) => !!x),
    NOT: (a) => !bool(a[0]),
    VLOOKUP: (a) => {
      const key = val(a[0]);
      const t = grid(a[1]);
      const ci = Math.trunc(num(a[2]));
      const approx = a.length > 3 && a[3] !== null ? bool(a[3]) : true;
      if (ci < 1) throw E("#VALUE!");
      if (!t.length || ci > t[0].length) throw E("#REF!");
      const i = findIdx(key, t.map((r) => r[0]), approx ? 1 : 0);
      if (i < 0) throw E("#N/A");
      const v = t[i][ci - 1];
      if (isErr(v)) throw E(v.err);
      return v === null ? 0 : v;
    },
    HLOOKUP: (a) => {
      const key = val(a[0]);
      const t = grid(a[1]);
      const ri = Math.trunc(num(a[2]));
      const approx = a.length > 3 && a[3] !== null ? bool(a[3]) : true;
      if (ri < 1) throw E("#VALUE!");
      if (ri > t.length) throw E("#REF!");
      const i = findIdx(key, t[0], approx ? 1 : 0);
      if (i < 0) throw E("#N/A");
      const v = t[ri - 1][i];
      if (isErr(v)) throw E(v.err);
      return v === null ? 0 : v;
    },
    XLOOKUP: (a) => {
      const key = val(a[0]);
      const lk = grid(a[1]);
      const rt = grid(a[2]);
      const vertical = lk.length > 1 || lk[0].length === 1;
      const arr = lk.flat();
      const mm = a.length > 4 && a[4] !== null ? Math.trunc(num(a[4])) : 0;
      const sm = a.length > 5 && a[5] !== null ? Math.trunc(num(a[5])) : 1;
      let i;
      if (sm === -1) {
        const j = findIdx(key, arr.slice().reverse(), 0);
        i = j < 0 ? -1 : arr.length - 1 - j;
      } else i = findIdx(key, arr, 0);
      if (i < 0 && (mm === -1 || mm === 1)) {
        arr.forEach((v, j) => {
          if (v === null || isErr(v) || cmpRank(v) !== cmpRank(key)) return;
          const d = cmpVals(v, key);
          if (mm === -1 ? d < 0 && (i < 0 || cmpVals(v, arr[i]) > 0) : d > 0 && (i < 0 || cmpVals(v, arr[i]) < 0)) i = j;
        });
      }
      if (i < 0) {
        if (a.length > 3 && a[3] !== null) return val(a[3]);
        throw E("#N/A");
      }
      const v = vertical ? rt[i] && rt[i][0] : rt[0] && rt[0][i];
      if (v === undefined) throw E("#VALUE!");
      if (isErr(v)) throw E(v.err);
      return v === null ? 0 : v;
    },
    MATCH: (a) => {
      const key = val(a[0]);
      const arr = flatCells(a[1]);
      const t = a.length > 2 && a[2] !== null ? Math.trunc(num(a[2])) : 1;
      const i = t === 0 ? findIdx(key, arr, 0) : findIdx(key, arr, t > 0 ? 1 : -1);
      if (i < 0) throw E("#N/A");
      return i + 1;
    },
    INDEX: (a) => {
      const g = grid(a[0]);
      let r = a.length > 1 && a[1] !== null ? Math.trunc(num(a[1])) : 0;
      let c = a.length > 2 && a[2] !== null ? Math.trunc(num(a[2])) : 0;
      if (a.length < 3 && g.length === 1) {
        c = r;
        r = 1;
      }
      if (r === 0) r = 1;
      if (c === 0) c = 1;
      if (r < 1 || c < 1 || r > g.length || c > g[0].length) throw E("#REF!");
      const v = g[r - 1][c - 1];
      if (isErr(v)) throw E(v.err);
      return v === null ? 0 : v;
    },
    CHOOSE: (a) => {
      const i = Math.trunc(num(a[0]));
      if (i < 1 || i >= a.length) throw E("#VALUE!");
      return val(a[i]);
    },
    LEFT: (a) => txt(a[0]).slice(0, a.length > 1 ? Math.max(0, num(a[1])) : 1),
    RIGHT: (a) => {
      const s = txt(a[0]);
      const n = a.length > 1 ? Math.max(0, num(a[1])) : 1;
      return n === 0 ? "" : s.slice(-n);
    },
    MID: (a) => {
      const st = num(a[1]);
      if (st < 1) throw E("#VALUE!");
      return txt(a[0]).substr(st - 1, Math.max(0, num(a[2])));
    },
    LEN: (a) => txt(a[0]).length,
    UPPER: (a) => txt(a[0]).toUpperCase(),
    LOWER: (a) => txt(a[0]).toLowerCase(),
    PROPER: (a) => txt(a[0]).toLowerCase().replace(/(^|[^a-z0-9À-ɏ])([a-zß-ɏ])/g, (m, p, c) => p + c.toUpperCase()),
    TRIM: (a) => txt(a[0]).replace(/ +/g, " ").trim(),
    CLEAN: (a) => txt(a[0]).replace(/\p{Cc}/gu, ""),
    CONCATENATE: (a) => text(a).join(""),
    CONCAT: (a) => a.flatMap((x) => flatCells(x)).map(cellText).join(""),
    TEXTJOIN: (a) => {
      const d = txt(a[0]);
      const skip = bool(a[1]);
      return a
        .slice(2)
        .flatMap((x) => flatCells(x))
        .map(cellText)
        .filter((s) => !(skip && s === ""))
        .join(d);
    },
    SUBSTITUTE: (a) => {
      const s = txt(a[0]);
      const o = txt(a[1]);
      const n = txt(a[2]);
      if (o === "") return s;
      if (a.length > 3 && a[3] !== null) {
        let k = Math.trunc(num(a[3]));
        let out = "";
        let i = 0;
        for (;;) {
          const j = s.indexOf(o, i);
          if (j < 0) return out + s.slice(i);
          k--;
          out += s.slice(i, j) + (k === 0 ? n : o);
          i = j + o.length;
        }
      }
      return s.split(o).join(n);
    },
    FIND: (a) => {
      const i = txt(a[1]).indexOf(txt(a[0]), a.length > 2 ? num(a[2]) - 1 : 0);
      if (i < 0) throw E("#VALUE!");
      return i + 1;
    },
    SEARCH: (a) => {
      const i = txt(a[1]).toLowerCase().indexOf(txt(a[0]).toLowerCase(), a.length > 2 ? num(a[2]) - 1 : 0);
      if (i < 0) throw E("#VALUE!");
      return i + 1;
    },
    EXACT: (a) => txt(a[0]) === txt(a[1]),
    REPT: (a) => txt(a[0]).repeat(Math.max(0, num(a[1]))),
    VALUE: (a) => {
      const v = val(a[0]);
      if (typeof v === "number") return v;
      const p = interp(String(v === null ? "" : v).trim());
      if (typeof p.v === "number") return p.v;
      throw E("#VALUE!");
    },
    TEXT: (a) => {
      const v = val(a[0]);
      return typeof v === "number" ? fmtValue(v, txt(a[1]).replace(/\\/g, "")) : txt(a[0]);
    },
    DATE: (a) => {
      const y = Math.trunc(num(a[0]));
      const m = Math.trunc(num(a[1]));
      const d = Math.trunc(num(a[2]));
      return Math.round((Date.UTC(y < 1900 ? y + 1900 : y, m - 1, d) - EPOCH) / 864e5);
    },
    YEAR: (a) => fromSerial(num(a[0])).getUTCFullYear(),
    MONTH: (a) => fromSerial(num(a[0])).getUTCMonth() + 1,
    DAY: (a) => fromSerial(num(a[0])).getUTCDate(),
    WEEKDAY: (a) => {
      const d = fromSerial(num(a[0])).getUTCDay();
      const t = a.length > 1 && a[1] !== null ? num(a[1]) : 1;
      return t === 2 ? ((d + 6) % 7) + 1 : t === 3 ? (d + 6) % 7 : d + 1;
    },
    TODAY: () => Math.floor((Date.now() - EPOCH) / 864e5),
    ISNUMBER: (a) => typeof sc(a[0]) === "number",
    ISTEXT: (a) => typeof sc(a[0]) === "string",
    ISBLANK: (a) => sc(a[0]) === null,
    ISERROR: (a) => isErr(sc(a[0])),
    ISNA: (a) => isErr(sc(a[0])) && sc(a[0]).err === "#N/A",
  };
  // lazy functions receive the AST nodes
  const LAZY = {
    IF: (n) => {
      if (n.length < 2) throw E("#VALUE!");
      const c = bool(ev(n[0]));
      if (c) return ev(n[1]);
      return n.length > 2 ? ev(n[2]) : false;
    },
    IFS: (n) => {
      for (let i = 0; i + 1 < n.length; i += 2) if (bool(ev(n[i]))) return ev(n[i + 1]);
      throw E("#N/A");
    },
    IFERROR: (n) => {
      try {
        const v = ev(n[0]);
        const s = sc(v);
        if (isErr(s)) return ev(n[1]);
        return v;
      } catch (e) {
        if (e instanceof XlErr) return ev(n[1]);
        throw e;
      }
    },
    IFNA: (n) => {
      try {
        const v = ev(n[0]);
        const s = sc(v);
        if (isErr(s) && s.err === "#N/A") return ev(n[1]);
        return v;
      } catch (e) {
        if (e instanceof XlErr && e.code === "#N/A") return ev(n[1]);
        throw e;
      }
    },
  };
  const SAFE = new Set(["ISNUMBER", "ISTEXT", "ISBLANK", "ISERROR", "ISNA"]);

  function ev(n) {
    switch (n.t) {
      case "lit":
        return n.v;
      case "empty":
        return null;
      case "err":
        throw E(n.v);
      case "range":
        return { range: { r1: n.r1, c1: n.c1, r2: n.r2, c2: n.c2 } };
      case "neg":
        return -num(ev(n.a));
      case "pct":
        return num(ev(n.a)) / 100;
      case "bin": {
        const op = n.op;
        if (op === "&") return txt(ev(n.a)) + txt(ev(n.b));
        if (["=", "<>", "<", ">", "<=", ">="].includes(op)) {
          const d = cmpVals(val(ev(n.a)), val(ev(n.b)));
          return op === "=" ? d === 0 : op === "<>" ? d !== 0 : op === "<" ? d < 0 : op === ">" ? d > 0 : op === "<=" ? d <= 0 : d >= 0;
        }
        const x = num(ev(n.a));
        const y = num(ev(n.b));
        if (op === "+") return x + y;
        if (op === "-") return x - y;
        if (op === "*") return x * y;
        if (op === "/") {
          if (y === 0) throw E("#DIV/0!");
          return x / y;
        }
        const r = Math.pow(x, y);
        if (!isFinite(r)) throw E("#NUM!");
        return r;
      }
      case "fn": {
        if (LAZY[n.name]) return LAZY[n.name](n.args);
        const f = FN[n.name];
        if (!f) throw E("#NAME?");
        if (SAFE.has(n.name)) {
          try {
            return f(n.args.map(ev));
          } catch (e) {
            if (e instanceof XlErr) return n.name === "ISERROR" ? true : n.name === "ISNA" ? e.code === "#N/A" : false;
            throw e;
          }
        }
        return f(n.args.map(ev));
      }
      default:
        throw E("#NAME?");
    }
  }

  const api = {
    raw,
    cell,
    value: (ref) => {
      const p = parseRef(ref);
      return p ? cell(p.r, p.c) : null;
    },
    evalFormula: (f) => {
      try {
        const v = sc(ev(parse(f[0] === "=" ? f : "=" + f)));
        return v === undefined ? null : v;
      } catch (e) {
        if (e instanceof XlErr) return { err: e.code };
        throw e;
      }
    },
    grid: (range) => {
      const g = typeof range === "string" ? parseRange(range) : range;
      return grid({ range: g });
    },
  };
  return api;
}

// ---------- table tools ----------
export function usedExtent(raw) {
  let r2 = -1;
  let c2 = -1;
  for (const k of Object.keys(raw)) {
    const p = parseRef(k);
    if (p && raw[k] !== "" && raw[k] !== null && raw[k] !== undefined) {
      r2 = Math.max(r2, p.r);
      c2 = Math.max(c2, p.c);
    }
  }
  return { r2, c2 };
}
export function detectTable(raw, r, c) {
  const has = (rr, cc) => {
    const v = raw[refKey(rr, cc)];
    return v !== undefined && v !== null && v !== "";
  };
  let g = { r1: r, c1: c, r2: r, c2: c };
  const ext = usedExtent(raw);
  for (let guard = 0; guard < 200; guard++) {
    let ch = false;
    const any = (rr1, rr2, cc1, cc2) => {
      for (let a = rr1; a <= rr2; a++) for (let b = cc1; b <= cc2; b++) if (a >= 0 && b >= 0 && has(a, b)) return true;
      return false;
    };
    if (g.r1 > 0 && any(g.r1 - 1, g.r1 - 1, g.c1 - 1, g.c2 + 1)) {
      g.r1--;
      ch = true;
    }
    if (g.r2 < ext.r2 && any(g.r2 + 1, g.r2 + 1, g.c1 - 1, g.c2 + 1)) {
      g.r2++;
      ch = true;
    }
    if (g.c1 > 0 && any(g.r1 - 1, g.r2 + 1, g.c1 - 1, g.c1 - 1)) {
      g.c1--;
      ch = true;
    }
    if (g.c2 < ext.c2 && any(g.r1 - 1, g.r2 + 1, g.c2 + 1, g.c2 + 1)) {
      g.c2++;
      ch = true;
    }
    if (!ch) break;
  }
  return g;
}

function sortKey(v) {
  if (v === null) return [4, 0];
  if (isErr(v)) return [3, 0];
  if (typeof v === "number") return [0, v];
  if (typeof v === "string") return [1, v.toLowerCase()];
  return [2, +v];
}
// Reorders the data rows (below the header) of `table` by the column `c`. Returns new raw/fmt/style maps.
export function sortTable(state, table, c, dir) {
  const sh = makeSheet(state.raw);
  const rows = [];
  for (let r = table.r1 + 1; r <= table.r2; r++) rows.push({ r, k: sortKey(sh.cell(r, c)) });
  const sign = dir === "desc" ? -1 : 1;
  rows.sort((a, b) => {
    if (a.k[0] === 4 || b.k[0] === 4) return a.k[0] === b.k[0] ? a.r - b.r : a.k[0] === 4 ? 1 : -1;
    if (a.k[0] !== b.k[0]) return (a.k[0] - b.k[0]) * sign;
    const d = a.k[1] < b.k[1] ? -1 : a.k[1] > b.k[1] ? 1 : 0;
    return d ? d * sign : a.r - b.r;
  });
  const next = { ...state, raw: { ...state.raw }, fmt: { ...(state.fmt || {}) }, style: { ...(state.style || {}) } };
  rows.forEach((row, i) => {
    const nr = table.r1 + 1 + i;
    for (let cc = table.c1; cc <= table.c2; cc++) {
      const from = refKey(row.r, cc);
      const to = refKey(nr, cc);
      const rv = state.raw[from];
      if (rv === undefined || rv === "") delete next.raw[to];
      else next.raw[to] = shiftFormula(rv, nr - row.r, 0);
      if (state.fmt && state.fmt[from]) next.fmt[to] = state.fmt[from];
      else delete next.fmt[to];
      if (state.style && state.style[from]) next.style[to] = state.style[from];
      else delete next.style[to];
    }
  });
  return next;
}

export function removeDuplicates(state, table) {
  const sh = makeSheet(state.raw);
  const seen = new Set();
  const keep = [];
  for (let r = table.r1 + 1; r <= table.r2; r++) {
    const parts = [];
    for (let c = table.c1; c <= table.c2; c++) {
      const v = sh.cell(r, c);
      parts.push(v === null ? "" : typeof v === "string" ? v.toLowerCase() : String(isErr(v) ? v.err : v));
    }
    const k = parts.join("\u0001");
    if (!seen.has(k)) {
      seen.add(k);
      keep.push(r);
    }
  }
  const next = { ...state, raw: { ...state.raw } };
  keep.forEach((r, i) => {
    const nr = table.r1 + 1 + i;
    for (let c = table.c1; c <= table.c2; c++) {
      const rv = state.raw[refKey(r, c)];
      if (rv === undefined || rv === "") delete next.raw[refKey(nr, c)];
      else next.raw[refKey(nr, c)] = shiftFormula(rv, nr - r, 0);
    }
  });
  for (let r = table.r1 + 1 + keep.length; r <= table.r2; r++) for (let c = table.c1; c <= table.c2; c++) delete next.raw[refKey(r, c)];
  return { state: next, removed: table.r2 - table.r1 - keep.length };
}

export function findReplace(state, find, rep) {
  if (!find) return { state, n: 0 };
  const next = { ...state, raw: { ...state.raw } };
  let n = 0;
  const lf = find.toLowerCase();
  for (const k of Object.keys(next.raw)) {
    const v = next.raw[k];
    if (typeof v !== "string" || v[0] === "=") continue;
    if (v.toLowerCase().includes(lf)) {
      const parts = v.split(new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"));
      n += parts.length - 1;
      next.raw[k] = parts.join(rep);
    }
  }
  return { state: next, n };
}

export function visibleRows(sh, table, filter) {
  const out = [];
  const keys = Object.keys(filter || {}).filter((k) => String(filter[k]).trim() !== "");
  for (let r = table.r1 + 1; r <= table.r2; r++) {
    if (keys.every((k) => critFn(filter[k])(sh.cell(r, colIndex(k))))) out.push(r + 1);
  }
  return out;
}

export function cfHit(rule, v, values) {
  if (v === null || isErr(v)) return false;
  const x = rule.val;
  const n = Number(x);
  switch (rule.op) {
    case "gt": return typeof v === "number" && v > n;
    case "lt": return typeof v === "number" && v < n;
    case "ge": return typeof v === "number" && v >= n;
    case "le": return typeof v === "number" && v <= n;
    case "eq": return typeof v === "number" ? v === n : String(v).toLowerCase() === String(x).toLowerCase();
    case "between": return typeof v === "number" && v >= Math.min(n, Number(rule.val2)) && v <= Math.max(n, Number(rule.val2));
    case "contains": return typeof v === "string" && v.toLowerCase().includes(String(x).toLowerCase());
    case "dup": return values.filter((o) => o !== null && cmpVals(o, v) === 0).length > 1;
    case "top": {
      const ns = values.filter((o) => typeof o === "number").sort((a, b) => b - a);
      return typeof v === "number" && ns.length > 0 && v >= ns[Math.min(n, ns.length) - 1];
    }
    default: return false;
  }
}
export function cfCells(sh, rules) {
  const out = {};
  for (const rule of rules || []) {
    const g = parseRange(rule.range);
    if (!g) continue;
    const vals = [];
    for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) vals.push(sh.cell(r, c));
    for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) if (cfHit(rule, sh.cell(r, c), vals)) out[refKey(r, c)] = rule.color || "#fde68a";
  }
  return out;
}

export function buildPivot(sh, source, cfg) {
  const g = typeof source === "string" ? parseRange(source) : source;
  const heads = [];
  for (let c = g.c1; c <= g.c2; c++) heads.push(String(sh.cell(g.r1, c) ?? ""));
  const ri = heads.indexOf(cfg.rows);
  const ci = cfg.cols ? heads.indexOf(cfg.cols) : -1;
  const vi = heads.indexOf(cfg.values);
  if (ri < 0 || vi < 0) return null;
  const key = (v) => (v === null ? "(blank)" : String(v));
  const rowKeys = [];
  const colKeys = [];
  const bucket = {};
  const rowB = {};
  const colB = {};
  const all = [];
  const add = (o, k, v) => (o[k] = o[k] || []).push(v);
  for (let r = g.r1 + 1; r <= g.r2; r++) {
    const rk = key(sh.cell(r, g.c1 + ri));
    const ck = ci >= 0 ? key(sh.cell(r, g.c1 + ci)) : "";
    const v = sh.cell(r, g.c1 + vi);
    if (!rowKeys.includes(rk)) rowKeys.push(rk);
    if (ci >= 0 && !colKeys.includes(ck)) colKeys.push(ck);
    add(bucket, rk + "\u0001" + ck, v);
    add(rowB, rk, v);
    add(colB, ck, v);
    all.push(v);
  }
  const sortK = (a, b) => cmpVals(a, b);
  rowKeys.sort(sortK);
  colKeys.sort(sortK);
  const agg = (list) => {
    if (!list) return null;
    const n = list.filter((x) => typeof x === "number");
    switch (cfg.agg) {
      case "count": return list.filter((x) => x !== null).length;
      case "average": return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
      case "min": return n.length ? Math.min(...n) : null;
      case "max": return n.length ? Math.max(...n) : null;
      default: return n.reduce((a, b) => a + b, 0);
    }
  };
  const cells = {};
  rowKeys.forEach((rk) => (ci >= 0 ? colKeys : [""]).forEach((ck) => (cells[rk + "\u0001" + ck] = agg(bucket[rk + "\u0001" + ck]))));
  const rowTotals = {};
  rowKeys.forEach((rk) => (rowTotals[rk] = agg(rowB[rk])));
  const colTotals = {};
  colKeys.forEach((ck) => (colTotals[ck] = agg(colB[ck])));
  return { rowKeys, colKeys, cells, rowTotals, colTotals, grand: agg(all), heads };
}

// ---------- checks ----------
const closeTo = (a, b, tol) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= (tol === undefined ? 1e-6 : tol) * Math.max(1, Math.abs(b) > 1e6 ? 1 : 1);
function matches(v, exp, tol) {
  if (exp === null) return v === null || v === "";
  if (typeof exp === "number") return closeTo(v, exp, tol);
  if (typeof exp === "boolean") return v === exp;
  if (isErr(v)) return false;
  return typeof v === "string" && v === exp;
}
export function sheetState(step, saved) {
  if (saved && saved.raw) return saved;
  const s = step.sheet || {};
  const raw = {};
  (s.rows || []).forEach((row, r) => row.forEach((v, c) => {
    if (v !== null && v !== undefined && v !== "") raw[refKey(r, c)] = v;
  }));
  return { raw, fmt: { ...(s.fmt || {}) }, style: {}, cf: [], filter: {}, pivot: null, chart: null, sel: { r: 0, c: 0, r2: 0, c2: 0 } };
}
export function evaluateSheet(step, state) {
  const st = sheetState(step, state);
  const sh = makeSheet(st.raw);
  const probs = [];
  const bad = (ck, d) => probs.push(ck.fail || d);
  for (const ck of step.checks || []) {
    const range = ck.range || ck.ref;
    const refs = range ? refsIn(range) : [];
    switch (ck.type) {
      case "cell":
        if (!matches(sh.value(ck.ref), ck.expect, ck.tol)) bad(ck, "Cell " + ck.ref + " does not have the expected result yet.");
        break;
      case "cells":
        if (!refs.every((rf, i) => matches(sh.value(rf), ck.expect[i], ck.tol))) bad(ck, "Some cells in " + range + " are not right yet.");
        break;
      case "expr":
        if (!matches(sh.evalFormula(ck.f), ck.expect, ck.tol)) bad(ck, "The sheet does not give the expected result yet.");
        break;
      case "formula": {
        const re = new RegExp(ck.test, ck.flags || "i");
        if (!refs.every((rf) => typeof st.raw[rf] === "string" && st.raw[rf][0] === "=" && re.test(st.raw[rf]))) bad(ck, "Cell " + range + " must use a formula.");
        break;
      }
      case "noerr":
        if (refs.some((rf) => isErr(sh.value(rf)))) bad(ck, "There are still error values in " + range + ".");
        break;
      case "format": {
        const ok = refs.every((rf) => {
          const f = (st.fmt || {})[rf] || autoFmt(st.raw[rf]) || "general";
          return (Array.isArray(ck.fmt) ? ck.fmt : [ck.fmt]).includes(f);
        });
        if (!ok) bad(ck, "The number format of " + range + " is not right yet.");
        break;
      }
      case "style": {
        const ok = refs.every((rf) => {
          const s = (st.style || {})[rf] || {};
          return (!ck.bold || s.b) && (!ck.fill || s.bg);
        });
        if (!ok) bad(ck, "The style of " + range + " is not right yet.");
        break;
      }
      case "cf": {
        const hit = Object.keys(cfCells(sh, st.cf)).filter((k) => refs.includes(k)).sort();
        const exp = (ck.expect || []).slice().sort();
        if (hit.join() !== exp.join()) bad(ck, "The highlighted cells are not the ones the task asks for.");
        break;
      }
      case "filter": {
        const tb = parseRange(ck.table || step.table);
        const vis = visibleRows(sh, tb, st.filter).sort((a, b) => a - b);
        if (vis.join() !== ck.visible.slice().sort((a, b) => a - b).join()) bad(ck, "The rows that stay visible are not right yet.");
        break;
      }
      case "sorted": {
        const vals = refs.map((rf) => sh.value(rf));
        const ok = vals.every((v, i) => i === 0 || (ck.dir === "desc" ? cmpVals(vals[i - 1], v) >= 0 : cmpVals(vals[i - 1], v) <= 0));
        if (!ok) bad(ck, "The rows are not sorted as the task asks.");
        break;
      }
      case "pivot": {
        const p = st.pivot;
        const ok = p && p.rows === ck.rows && (ck.cols || null) === (p.cols || null) && p.values === ck.values && (!ck.agg || p.agg === ck.agg);
        if (!ok) bad(ck, "The pivot table is not built the way the task asks.");
        break;
      }
      case "chart": {
        const c = st.chart;
        const types = Array.isArray(ck.kind) ? ck.kind : [ck.kind];
        const ok = c && (!ck.kind || types.includes(c.type)) && (!ck.range || (c.range || "").replace(/\$/g, "").toUpperCase() === ck.range) && (!ck.title || new RegExp(ck.title, "i").test(c.title || ""));
        if (!ok) bad(ck, "The chart is not set up the way the task asks.");
        break;
      }
      default:
        break;
    }
  }
  return probs;
}

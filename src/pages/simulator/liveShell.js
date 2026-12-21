// Mini shell for the live incident. It understands a realistic subset of Linux and Windows commands
// and pipes (cat | grep | awk | sort | uniq -c ...). Read-only commands only print; commands that change
// something return an "action" that the incident engine replays and grades.
import { HOSTS, isWin, LOG_FILES, fileOf, renderLine, procInfo } from "./liveEngine.js";

export const CONSOLE = "soc-console";
export const promptOf = (host) =>
  host === CONSOLE ? "analyst@soc-console:~$" : isWin(host) ? "PS C:\\Users\\Administrator>" : `root@${host}:~#`;

const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const hostIp = (h) => `10.0.${1 + (hash(h) % 9)}.${10 + (hash(h) % 200)}`;
const MAX_LINES = 200;
const IP4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const LEGIT_USERS = ["emma.carter", "liam.nguyen", "olivia.martin", "noah.schmidt", "ava.rossi", "lucas.silva", "mia.kowalski", "ethan.brown", "sofia.lopez", "james.wilson"];
const KNOWN_ACCTS = [...LEGIT_USERS, "deploy", "administrator", "root"];
const LIN_PROCS = [[612, "root", "/usr/sbin/sshd -D"], [540, "syslog", "/usr/sbin/rsyslogd -n"], [844, "www-data", "nginx: worker process"], [1203, "postgres", "postgres: main process"], [1500, "root", "/usr/sbin/cron -f"]];
const WIN_PROCS = [[4, "System", "System"], [664, "Services", "services.exe"], [700, "Services", "lsass.exe"], [880, "Services", "svchost.exe"], [2100, "Console", "explorer.exe"]];

export function tokenize(s) {
  const out = [];
  let cur = "", q = null, has = false;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; else cur += ch; has = true; }
    else if (ch === '"' || ch === "'") { q = ch; has = true; }
    else if (/\s/.test(ch)) { if (has) { out.push(cur); cur = ""; has = false; } }
    else { cur += ch; has = true; }
  }
  if (has) out.push(cur);
  return out;
}
function splitPipes(s) {
  const parts = [];
  let cur = "", q = null;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; cur += ch; }
    else if (ch === '"' || ch === "'") { q = ch; cur += ch; }
    else if (ch === "|") { parts.push(cur); cur = ""; }
    else cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

// ---- helpers over the incident state --------------------------------------------------------
function view(ctx) {
  const { S, st, host } = ctx;
  const objStarted = st.inside && st.objAt !== null && st.t >= st.objAt && (!S.lateral || st.latDone);
  const malHere = host === S.objHost && objStarted && !st.killed;
  const connHere = (host === S.host && st.inside && !st.blocked.has(S.ips[st.ipIdx])) || (S.lateral && host === S.objHost && st.latDone);
  return { objStarted, malHere, connHere, ip: S.ips[Math.min(st.ipIdx, S.ips.length - 1)] };
}
function logLines(ctx, name) {
  const base = name.replace(/^.*[\\/]/, "").toLowerCase();
  if (!LOG_FILES.includes(base)) return null;
  const { S, st, host } = ctx;
  let ls = st.log.filter((l) => fileOf(l) === base);
  if (host !== CONSOLE) {
    ls = ls.filter((l) => l.host === host);
    if (host === S.objHost && st.wiped) {
      const w = st.log.find((l) => l.host === host && /audit log cleared/.test(l.msg));
      if (w) ls = ls.filter((l) => l.t >= w.t);
    }
  }
  return ls.map((l) => renderLine(S, l));
}

function sysFile(ctx, path) {
  const { S, st, host } = ctx;
  const here = host === S.host && st.persist;
  if (/(^|[\\/])passwd$/.test(path)) {
    const out = ["root:x:0:0:root:/root:/bin/bash", "syslog:x:104:110::/home/syslog:/usr/sbin/nologin", "www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin", "deploy:x:1001:1001::/home/deploy:/bin/bash", ...LEGIT_USERS.slice(0, 4).map((u, k) => `${u}:x:${1100 + k}:${1100 + k}::/home/${u}:/bin/bash`)];
    if (S.persistence === "new_user" && here) out.push(`${S.pname}:x:0:0::/home/${S.pname}:/bin/bash`);
    return out;
  }
  if (/authorized_keys$/.test(path)) {
    const out = ["ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK9f... admin@corp-laptop"];
    if (S.persistence === "key" && here) out.push("ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQC8x... attacker@kali");
    return out;
  }
  return null;
}

// ---- text filters -----------------------------------------------------------------------------
function grepRe(pat, { i, w, E }) {
  let src = pat;
  if (!E) src = src.replace(/\\\|/g, "|");
  if (w) src = `\\b(?:${src})\\b`;
  return new RegExp(src, i ? "i" : "");
}
function fields(line, sep) {
  if (sep === undefined || sep === " ") return line.trim().split(/\s+/);
  return line.split(sep);
}
function awkOut(prog, line, sep) {
  const m = prog.match(/\{\s*print\s*([^}]*)\}/);
  if (!m) throw "awk: only '{print $N}' style programs are supported here";
  const f = fields(line, sep);
  const get = (e) => {
    e = e.trim();
    if (e === "$0") return line;
    if (e === "$NF") return f[f.length - 1] ?? "";
    let n = e.match(/^\$\(NF-(\d+)\)$/);
    if (n) return f[f.length - 1 - Number(n[1])] ?? "";
    n = e.match(/^\$(\d+)$/);
    if (n) return f[Number(n[1]) - 1] ?? "";
    if (/^".*"$/.test(e)) return e.slice(1, -1);
    throw `awk: unsupported expression ${e}`;
  };
  if (!m[1].trim()) return line;
  return m[1].split(",").map(get).join(" ");
}

function filters(cmd, a, input, env) {
  const flags = a.filter((x) => /^-[a-zA-Z]+$/.test(x));
  const has = (c) => flags.some((x) => x.slice(1).includes(c));
  const rest = a.filter((x) => !/^-[a-zA-Z]+$/.test(x));
  const needIn = () => { if (input === null) throw `${cmd}: missing input (use a file or a pipe)`; return input; };
  switch (cmd) {
    case "grep": case "egrep": {
      let i = 0, pat = null, files = [];
      const args = a;
      const fl = { i: false, v: false, c: false, o: false, w: false, E: cmd === "egrep", n: false };
      for (; i < args.length; i++) {
        const x = args[i];
        if (x === "-e") { pat = args[++i]; continue; }
        if (/^-[a-zA-Z]+$/.test(x)) { for (const c of x.slice(1)) if (c in fl) fl[c] = true; continue; }
        if (pat === null) pat = x; else files.push(x);
      }
      if (pat === null) throw "Usage: grep [OPTION]... PATTERN [FILE]...";
      let src = input;
      if (files.length) { src = []; for (const f of files) { const l = env.file(f); if (!l) throw `grep: ${f}: No such file or directory`; src.push(...l); } }
      if (src === null) throw "grep: no input (give a file or use a pipe)";
      let re; try { re = grepRe(pat, fl); } catch { throw "grep: Invalid regular expression"; }
      let out = src.filter((l) => re.test(l) !== fl.v);
      if (fl.o && !fl.v) out = out.flatMap((l) => l.match(new RegExp(re.source, re.flags + "g")) || []);
      if (fl.c) return [String(out.length)];
      return fl.n ? out.map((l, k) => `${k + 1}:${l}`) : out;
    }
    case "awk": {
      let sep, prog = null;
      for (let i = 0; i < a.length; i++) {
        if (a[i] === "-F") sep = a[++i];
        else if (a[i].startsWith("-F")) sep = a[i].slice(2);
        else if (prog === null) prog = a[i];
      }
      if (!prog) throw "Usage: awk '{print $1}'";
      return needIn().map((l) => awkOut(prog, l, sep));
    }
    case "cut": {
      let d = "\t", fl = null;
      for (let i = 0; i < a.length; i++) {
        if (a[i] === "-d") d = a[++i];
        else if (a[i].startsWith("-d")) d = a[i].slice(2);
        else if (a[i] === "-f") fl = a[++i];
        else if (a[i].startsWith("-f")) fl = a[i].slice(2);
      }
      if (!fl) throw "cut: you must specify a list of fields (-f)";
      const idx = fl.split(",").map((x) => Number(x) - 1);
      return needIn().map((l) => idx.map((k) => l.split(d)[k] ?? "").join(d));
    }
    case "sort": {
      const lines = [...needIn()];
      const key = (l) => parseFloat(l.trim());
      lines.sort(has("n") ? (x, y) => (key(x) || 0) - (key(y) || 0) : (x, y) => (x < y ? -1 : x > y ? 1 : 0));
      if (has("r")) lines.reverse();
      return has("u") ? lines.filter((l, k) => l !== lines[k - 1]) : lines;
    }
    case "uniq": {
      const out = [];
      for (const l of needIn()) { const last = out[out.length - 1]; if (last && last.l === l) last.n++; else out.push({ l, n: 1 }); }
      return out.map((o) => (has("c") ? `${String(o.n).padStart(7)} ${o.l}` : o.l));
    }
    case "wc": {
      const n = needIn().length;
      return [has("l") ? String(n) : `${n}`];
    }
    case "head": case "tail": {
      let n = 10, file = null;
      for (let i = 0; i < a.length; i++) {
        if (a[i] === "-n") n = Number(a[++i]);
        else if (/^-\d+$/.test(a[i])) n = Number(a[i].slice(1));
        else if (!a[i].startsWith("-")) file = a[i];
      }
      let src = input;
      if (file) { src = env.file(file); if (!src) throw `${cmd}: cannot open '${file}' for reading: No such file or directory`; }
      if (src === null) throw `${cmd}: missing input`;
      return cmd === "head" ? src.slice(0, n) : src.slice(-n);
    }
    case "cat": case "less": case "more": {
      if (!rest.length) return needIn();
      const out = [];
      for (const f of rest) { const l = env.file(f); if (!l) throw `${cmd}: ${f}: No such file or directory`; out.push(...l); }
      return out;
    }
    case "tr": case "sed": throw `${cmd}: not available in this training shell. Use grep, awk, cut, sort and uniq`;
    default: return undefined;
  }
}

// ---- main entry --------------------------------------------------------------------------------
// ctx = { S, st, host }  ->  { out: string[], actions: [], host?: string, clear?: bool }
export function execLine(line, ctx) {
  const { S, st } = ctx;
  const res = { out: [], actions: [] };
  const raw = line.trim();
  if (!raw) return res;
  const env = { file: (f) => logLines(ctx, f) || sysFile(ctx, f) };
  const stages = splitPipes(raw);
  let data = null;
  try {
    for (let si = 0; si < stages.length; si++) {
      let tk = tokenize(stages[si]);
      while (tk[0] === "sudo") tk = tk.slice(1);
      if (!tk.length) continue;
      const win = isWin(ctx.host);
      const cmd = (win ? tk[0].toLowerCase() : tk[0]);
      const a = tk.slice(1);
      const last = si === stages.length - 1;
      let r;
      if (win && ["findstr", "select-string", "type", "get-content", "gc", "sort", "sort-object", "more", "measure-object"].includes(cmd)) r = winFilter(cmd, a, data, env);
      else if (!win && ["grep", "egrep", "awk", "cut", "sort", "uniq", "wc", "head", "tail", "cat", "less", "more", "tr", "sed"].includes(cmd)) r = filters(cmd, a, data, env);
      if (r === undefined) r = command(cmd, a, data, ctx, res, last);
      if (r && r.clear) { res.clear = true; r = []; }
      data = r || [];
    }
  } catch (e) {
    data = [String(e)];
  }
  res.out = (data || []).flatMap((x) => String(x).split("\n"));
  if (res.out.length > MAX_LINES) {
    const n = res.out.length;
    res.out = [...res.out.slice(0, MAX_LINES), `[${n - MAX_LINES} more lines hidden. Narrow it down with grep, head, tail or sort | uniq -c]`];
  }
  return res;
}

function winFilter(cmd, a, input, env) {
  const nonFlag = a.filter((x) => !/^\/[a-z]/i.test(x) && !/^-[a-z]+$/i.test(x));
  switch (cmd) {
    case "type": case "get-content": case "gc": {
      const f = a.find((x) => !x.startsWith("-"));
      const tail = a.indexOf("-Tail") >= 0 ? Number(a[a.indexOf("-Tail") + 1]) : null;
      const l = f && env.file(f);
      if (!l) throw `Cannot find path '${f}' because it does not exist.`;
      return tail ? l.slice(-tail) : l;
    }
    case "findstr": case "select-string": {
      let ci = cmd === "select-string" || a.some((x) => /^\/i$/i.test(x));
      let pats = null, files = [];
      for (let i = 0; i < a.length; i++) {
        if (/^\/c:/i.test(a[i])) pats = [a[i].slice(3)];
        else if (/^-pattern$/i.test(a[i])) pats = [a[++i]];
        else if (/^-path$/i.test(a[i])) files.push(a[++i]);
        else if (/^[/-]/.test(a[i])) continue;
        else if (pats === null) pats = cmd === "findstr" ? a[i].split(" ") : [a[i]];
        else files.push(a[i]);
      }
      if (!pats) throw "Usage: findstr [/i] \"text\" file";
      let src = input;
      if (files.length) { src = []; for (const f of files) { const l = env.file(f); if (!l) throw `Cannot find file ${f}.`; src.push(...l); } }
      if (src === null) throw "No input (give a file or use a pipe)";
      const res = pats.map((p) => { try { return new RegExp(cmd === "findstr" && !/[\\^$.*+?()[\]{}|]/.test(p) ? p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : p, ci ? "i" : ""); } catch { return null; } }).filter(Boolean);
      return src.filter((l) => res.some((re) => re.test(l)));
    }
    case "sort": case "sort-object": {
      if (input === null) throw "sort: missing input";
      return [...input].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    }
    case "more": return input || [];
    case "measure-object": return [`Count    : ${(input || []).length}`];
    default: return [];
  }
}

function command(cmd, a, input, ctx, res, last) {
  const { S, st, host } = ctx;
  const win = isWin(host);
  const v = view(ctx);
  const pi = procInfo(S);
  const act = (type, target, extra = {}) => res.actions.push({ type, target, ...extra });
  const argStr = a.join(" ");
  const ipIn = (s) => (s.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/) || [])[0];
  const needLast = () => { if (!last) throw `${cmd}: this command changes the system, so it must be the last part of the line`; };
  const nf = () => `bash: ${cmd}: command not found`;
  const nfWin = () => `${cmd} : The term '${cmd}' is not recognized as the name of a cmdlet, function, script file, or operable program.`;
  const notFound = () => { throw win ? nfWin() : nf(); };
  const wrongOS = (use) => { throw win ? `'${cmd}' is not recognized here. On Windows use: ${use}` : `bash: ${cmd}: command not found (this is a Linux host; use: ${use})`; };

  switch (cmd) {
    case "help": case "?": return HELP;
    case "clear": case "cls": return { clear: true };
    case "exit": case "logout": {
      if (host === CONSOLE) return ["You are already on soc-console."];
      res.host = CONSOLE; return [`logout\nConnection to ${host} closed.`];
    }
    case "hostname": return [host];
    case "whoami": return [host === CONSOLE ? "analyst" : win ? `${host.toLowerCase()}\\administrator` : "root"];
    case "id": return win ? notFound() : [host === CONSOLE ? "uid=1001(analyst) gid=1001(analyst) groups=1001(analyst),27(sudo)" : "uid=0(root) gid=0(root) groups=0(root)"];
    case "date": return [`Mon Dec 21 ${renderLine(S, { t: st.t, host: "", msg: "", source: "x" }).slice(7, 15)} UTC 2026`];
    case "uname": return win ? notFound() : [`Linux ${host} 5.15.0-91-generic x86_64 GNU/Linux`];
    case "pwd": return [win ? "C:\\Users\\Administrator" : host === CONSOLE ? "/home/analyst" : "/root"];
    case "ls": case "dir": {
      const p = a.filter((x) => !x.startsWith("-"))[0] || "";
      if (/var\/log|logs/i.test(p)) return LOG_FILES;
      if (/\.ssh/.test(p)) return ["authorized_keys", "known_hosts"];
      if (!p) return win ? ["Desktop", "Documents", "Logs"] : host === CONSOLE ? ["notes.txt", "playbook.md"] : ["backup", "scripts"];
      throw `ls: cannot access '${p}': No such file or directory`;
    }
    case "hosts": case "inventory": {
      const lines = ["HOST          OS       IP            STATUS"];
      for (const h of HOSTS) lines.push(`${h.padEnd(13)} ${(isWin(h) ? "Windows" : "Linux").padEnd(8)} ${hostIp(h).padEnd(13)} ${st.isolated.has(h) ? "ISOLATED" : "online"}`);
      return lines;
    }
    case "alerts": {
      if (!st.alerts.length) return ["No alerts."];
      return st.alerts.map((x) => `${renderLine(S, { t: x.t, host: "", msg: "", source: "x" }).slice(7, 15)}  [${x.sev.toUpperCase()}]  ${x.title}`);
    }
    case "ssh": {
      if (!a.length) throw "usage: ssh [user@]host";
      const h = a[a.length - 1].split("@").pop();
      const real = HOSTS.find((x) => x.toLowerCase() === h.toLowerCase());
      if (!real) throw `ssh: Could not resolve hostname ${h}: Name or service not known. Try the command: hosts`;
      if (st.isolated.has(real)) throw `ssh: connect to host ${real} port 22: Connection timed out (the host is isolated)`;
      if (real === host) throw `You are already on ${real}.`;
      res.host = real;
      return [`Connected to ${real} (${hostIp(real)}).`, isWin(real) ? "Microsoft Windows [Version 10.0.20348]. PowerShell session started." : "Welcome to Ubuntu 22.04.3 LTS (GNU/Linux 5.15.0-91-generic x86_64)"];
    }
    case "whois": case "geoip": {
      const ip = ipIn(argStr);
      if (!ip) throw "usage: whois <ip address>";
      const k = S.ips.indexOf(ip);
      if (k >= 0) return [`inetnum: ${ip}`, `netname: ${["CHEAP-VPS-HOSTING", "ANON-PROXY-NET", "BULLETPROOF-HOST"][k % 3]}`, `country: ${S.country}`, "abuse reports: 214 in the last 30 days (brute force, web scanning)", "threat intel: KNOWN MALICIOUS"];
      if (ip === S.partner) return [`inetnum: ${ip}`, "netname: PARTNER-OFFICE-BERLIN", "country: Germany", "note: allow-listed partner VPN. Do not block."];
      if (ip.startsWith("10.")) return [`inetnum: ${ip}`, "netname: CORP-INTERNAL", "note: internal address (employee or server)"];
      return [`inetnum: ${ip}`, "no abuse reports, no threat intel hits"];
    }
    case "hint": {
      act("hint", host);
      return [hintText(ctx)];
    }
    case "ps": case "tasklist": case "get-process": {
      if (cmd === "ps" && win) return notFound();
      if (cmd !== "ps" && !win) return notFound();
      if (host === CONSOLE) return ["PID USER COMMAND", "  1 root /sbin/init", "812 analyst -bash"];
      const rows = win ? WIN_PROCS : LIN_PROCS;
      const out = win ? ["Image Name                PID  Session Name"] : ["USER       PID %CPU %MEM COMMAND"];
      for (const [pid, u, c] of rows) out.push(win ? `${c.padEnd(24)} ${String(pid).padStart(5)}  ${u}` : `${u.padEnd(10)} ${String(pid).padStart(3)}  0.1  0.3 ${c}`);
      if (v.malHere) out.push(win ? `${pi.name.padEnd(24)} ${String(pi.pid).padStart(5)}  Services` : `root      ${String(pi.pid).padStart(5)} ${S.obj === "miner" ? "98.7" : "41.2"}  2.4 ${pi.cmd}`);
      return out;
    }
    case "ss": case "netstat": {
      if (host === CONSOLE) return ["No connections of interest."];
      const me = hostIp(host);
      const out = win ? ["Proto  Local Address          Foreign Address        State        PID"] : ["State  Recv-Q Send-Q Local Address:Port   Peer Address:Port   Process"];
      const row = (lp, peer, pp, pid, name) => out.push(win ? `TCP    ${me}:${lp}`.padEnd(30) + `${peer}:${pp}`.padEnd(23) + `ESTABLISHED  ${pid}` : `ESTAB  0      0      ${`${me}:${lp}`.padEnd(19)} ${`${peer}:${pp}`.padEnd(19)} users:(("${name}",pid=${pid}))`);
      row(win ? 3389 : 22, S.hip, 51022, win ? 880 : 612, "sshd");
      if (v.connHere && host === S.host) row({ ssh: 22, rdp: 3389, sqli: 443, phish: 443, key: 22, attach: 443 }[S.vk] || 22, v.ip, 49822 + (hash(v.ip) % 900), win ? 880 : 612, "sshd");
      if (S.lateral && host === S.objHost && st.latDone) row(win ? 445 : 22, S.hip1, 50344, win ? 4 : 612, "sshd");
      if (v.malHere && S.obj !== "ransom") row(443, v.ip, 44310, pi.pid, pi.name);
      if (v.malHere && S.obj === "miner") row(4444, "185.220.101.7", 4444, pi.pid, pi.name);
      return out;
    }
    case "w": case "who": case "last": case "query": case "quser": {
      if (cmd === "query" || cmd === "quser") { if (!win) return notFound(); } else if (win) return notFound();
      if (host === CONSOLE) return ["analyst  pts/0  10.0.1.20"];
      const out = win ? [" USERNAME   SESSIONNAME  ID  STATE  LOGON TIME", " administrator  console  1  Active  02:00"] : ["USER     TTY    FROM          LOGIN@"];
      if (!win) out.push(`root     pts/0  ${S.hip}  01:10`);
      if (v.connHere && host === S.host && ["ssh", "key", "rdp"].includes(S.vk)) out.push(win ? ` ${S.acct}  rdp-tcp#4  2  Active  ${renderLine(S, { t: st.insideAt, host: "", msg: "", source: "x" }).slice(7, 15)}  (from ${v.ip})` : `${S.acct.padEnd(8)} pts/1  ${v.ip}  ${renderLine(S, { t: st.insideAt, host: "", msg: "", source: "x" }).slice(7, 15)}`);
      return out;
    }
    case "crontab": {
      if (win || host === CONSOLE) return notFound();
      if (a.includes("-l")) {
        const out = ["0 2 * * * /usr/local/bin/backup.sh"];
        if (S.persistence === "task" && st.persist && host === S.host) out.push("* * * * * /tmp/.upd >/dev/null 2>&1");
        return out;
      }
      if (a.includes("-r")) {
        needLast();
        if (S.persistence === "task" && st.persist && host === S.host) { act("remove_persistence", S.host); return ["Cron table cleared."]; }
        return [];
      }
      return ["crontab: use -l to list or -r to remove the table (interactive editing is not available here)"];
    }
    case "systemctl": {
      if (win || host === CONSOLE) return notFound();
      const sub = a[0];
      const svc = [["ssh.service", "OpenBSD Secure Shell server"], ["cron.service", "Regular background program processing daemon"], ["rsyslog.service", "System Logging Service"]];
      if (S.persistence === "service" && st.persist && host === S.host) svc.push(["updater-svc.service", "System Update Helper"]);
      if (sub === "list-units" || sub === "list-unit-files") return ["UNIT                     LOAD   ACTIVE SUB     DESCRIPTION", ...svc.map(([u, d]) => `${u.padEnd(24)} loaded active running ${d}`)];
      if ((sub === "disable" || sub === "stop") && /updater-svc/.test(argStr)) {
        needLast();
        if (S.persistence === "service" && st.persist && host === S.host) { act("remove_persistence", S.host); return ["Removed /etc/systemd/system/multi-user.target.wants/updater-svc.service."]; }
        throw "Failed to disable unit: Unit file updater-svc.service does not exist.";
      }
      if (sub === "status") return [`● ${a[1] || "ssh"}.service - active (running)`];
      return ["Usage: systemctl list-units | disable --now <unit> | stop <unit>"];
    }
    case "cat": case "less": return [];
    case "rm": {
      if (win) return notFound();
      if (/authorized_keys/.test(argStr)) {
        needLast();
        if (S.persistence === "key" && st.persist && host === S.host && !win) { act("remove_persistence", S.host); return []; }
        return host === S.host || true ? ["rm: removed the file. (Warning: legitimate admin keys are gone too.)"] : [];
      }
      if (/updater-svc/.test(argStr)) { needLast(); if (S.persistence === "service" && st.persist && host === S.host) { act("remove_persistence", S.host); return []; } }
      throw `rm: cannot remove '${a.filter((x) => !x.startsWith("-"))[0] || ""}': No such file or directory`;
    }
    case "userdel": case "deluser": {
      if (win) return notFound();
      const u = a.filter((x) => !x.startsWith("-"))[0];
      if (!u) throw "Usage: userdel [-r] <user>";
      needLast();
      if (u === S.pname && S.persistence === "new_user" && st.persist && host === S.host) { act("remove_persistence", S.host); return [`userdel: user '${u}' removed`]; }
      if (KNOWN_ACCTS.includes(u)) { act("mistake", host, { reason: `Deleted the legitimate account ${u}` }); return [`userdel: user '${u}' removed`]; }
      throw `userdel: user '${u}' does not exist`;
    }
    case "net": {
      if (!win) return notFound();
      const sub = (a[0] || "").toLowerCase();
      if (sub === "user" && a.length === 1) {
        const out = ["User accounts for \\\\" + host, "-----------------------------", "Administrator   Guest   DefaultAccount", ...LEGIT_USERS.slice(0, 4).map((u) => u)];
        if (S.persistence === "new_user" && st.persist && host === S.host) out.push(S.pname);
        return out;
      }
      if (sub === "user" && /\/delete/i.test(argStr)) {
        needLast();
        const u = a[1];
        if (u === S.pname && S.persistence === "new_user" && st.persist && host === S.host) { act("remove_persistence", S.host); return ["The command completed successfully."]; }
        if (KNOWN_ACCTS.includes(u)) { act("mistake", host, { reason: `Deleted the legitimate account ${u}` }); return ["The command completed successfully."]; }
        throw "The user name could not be found.";
      }
      if (sub === "user" && /\/active:no/i.test(argStr)) return disableAcct(a[1], act, needLast, () => ["The command completed successfully."]);
      return ["Usage: net user | net user <name> /active:no | net user <name> /delete"];
    }
    case "schtasks": {
      if (!win) return notFound();
      const out = ["TaskName                 Next Run Time        Status", "\\Microsoft\\Windows\\Defrag   N/A                  Ready"];
      if (/\/query/i.test(argStr)) { if (S.persistence === "task" && st.persist && host === S.host) out.push("\\Updater                 every minute         Ready"); return out; }
      if (/\/delete/i.test(argStr)) {
        needLast();
        if (/updater/i.test(argStr) && S.persistence === "task" && st.persist && host === S.host) { act("remove_persistence", S.host); return ["SUCCESS: The scheduled task was deleted."]; }
        throw "ERROR: The system cannot find the file specified.";
      }
      return ["Usage: schtasks /query | schtasks /delete /tn <name> /f"];
    }
    case "sc": case "sc.exe": case "get-service": {
      if (!win) return notFound();
      const sub = (a[0] || "").toLowerCase();
      if (cmd === "get-service" || sub === "query") {
        const out = ["SERVICE_NAME: Spooler  STATE: RUNNING", "SERVICE_NAME: W32Time  STATE: RUNNING", "SERVICE_NAME: Dnscache STATE: RUNNING"];
        if ((S.persistence === "service" || S.persistence === "key") && st.persist && host === S.host) out.push("SERVICE_NAME: UpdaterSvc  STATE: RUNNING");
        return out;
      }
      if ((sub === "delete" || sub === "stop") && /updatersvc/i.test(argStr)) {
        needLast();
        if ((S.persistence === "service" || S.persistence === "key") && st.persist && host === S.host) { act("remove_persistence", S.host); return ["[SC] DeleteService SUCCESS"]; }
        throw "[SC] OpenService FAILED 1060: The specified service does not exist as an installed service.";
      }
      return ["Usage: sc query | sc delete <service>"];
    }
    case "iptables": case "ufw": case "ip": case "fw": case "netsh": {
      if (cmd === "netsh" ? !win : win) return cmd === "netsh" ? wrongOS("iptables -A INPUT -s <ip> -j DROP") : wrongOS("netsh advfirewall firewall add rule name=\"block\" dir=in action=block remoteip=<ip>");
      const ip = ipIn(argStr);
      if (/-L|-S|status|show/.test(argStr) && !/-A|deny|add rule/.test(argStr)) return ["Chain INPUT (policy ACCEPT)", ...[...st.blocked].map((x) => `DROP  all  --  ${x}  anywhere`)];
      const ok = cmd === "iptables" ? /-A\s+INPUT/.test(argStr) && /-j\s+(DROP|REJECT)/.test(argStr) && /-s\s/.test(argStr)
        : cmd === "ufw" ? /deny/.test(argStr) && /from/.test(argStr)
        : cmd === "netsh" ? /action=block/i.test(argStr) && /remoteip=/i.test(argStr)
        : cmd === "ip" ? /route\s+add\s+blackhole/.test(argStr) : /^block\b/.test(argStr);
      if (!ok) return cmd === "iptables" ? ["Usage: iptables -A INPUT -s <ip> -j DROP"] : cmd === "ufw" ? ["Usage: ufw deny from <ip>"] : cmd === "netsh" ? ["Usage: netsh advfirewall firewall add rule name=\"block\" dir=in action=block remoteip=<ip>"] : ["Usage: ip route add blackhole <ip>"];
      if (!ip || !IP4.test(ip)) throw "Invalid or missing IP address";
      needLast();
      act("block_ip", ip);
      return cmd === "ufw" ? [`Rule added\nRule updated (v6)`.split("\n")[0]] : cmd === "netsh" ? ["Ok."] : [];
    }
    case "passwd": case "usermod": case "chage": {
      if (win) return notFound();
      const u = a.filter((x) => !x.startsWith("-") && x !== "0").slice(-1)[0];
      const lock = cmd === "passwd" ? a.includes("-l") : cmd === "usermod" ? a.includes("-L") || a.includes("--lock") : a.includes("-E");
      if (!lock || !u) return [`Usage: ${cmd === "passwd" ? "passwd -l" : cmd === "usermod" ? "usermod -L" : "chage -E 0"} <user>`];
      return disableAcct(u, act, needLast, () => (cmd === "passwd" ? [`passwd: password expiry information changed.`] : []));
    }
    case "disable-adaccount": case "disable-localuser": {
      if (!win) return notFound();
      const u = a.filter((x) => !x.startsWith("-")).slice(-1)[0];
      if (!u) return ["Usage: Disable-ADAccount -Identity <user>"];
      return disableAcct(u, act, needLast, () => []);
    }
    case "edr": case "isolate": {
      const args = cmd === "edr" ? a : ["isolate", ...a];
      if (args[0] === "status" || !args.length) return ["EDR agent: connected", ...HOSTS.filter((h) => st.isolated.has(h)).map((h) => `${h}: ISOLATED`)];
      if (args[0] !== "isolate") return ["Usage: edr isolate <host>   (cuts the host off the network, it also stops business work there)"];
      const h = HOSTS.find((x) => x.toLowerCase() === (args[1] || "").toLowerCase());
      if (!h) throw `edr: unknown host '${args[1] || ""}'. Run: hosts`;
      needLast();
      act("isolate_host", h);
      if (h === host) res.host = CONSOLE;
      return [`${h}: network isolation requested. Only the EDR channel stays up.`];
    }
    case "kill": case "pkill": case "killall": case "taskkill": case "stop-process": {
      const isWinCmd = cmd === "taskkill" || cmd === "stop-process";
      if (isWinCmd !== win) return win ? wrongOS("taskkill /PID <pid> /F") : wrongOS("kill -9 <pid>");
      if (host === CONSOLE) throw "Nothing to kill here. ssh to the affected host first.";
      needLast();
      const rows = (win ? WIN_PROCS : LIN_PROCS).map(([pid, , name]) => ({ pid, name: name.split(" ")[0].split("/").pop().replace(":", "") }));
      let target = null;
      if (cmd === "kill" || cmd === "taskkill" || cmd === "stop-process") {
        const pidTok = cmd === "taskkill" ? a[a.findIndex((x) => /^\/pid$/i.test(x)) + 1] : cmd === "stop-process" ? a[a.findIndex((x) => /^-id$/i.test(x)) + 1] : a.filter((x) => !x.startsWith("-"))[0];
        const imTok = cmd === "taskkill" ? a[a.findIndex((x) => /^\/im$/i.test(x)) + 1] : cmd === "stop-process" ? a[a.findIndex((x) => /^-name$/i.test(x)) + 1] : null;
        if (pidTok && /^\d+$/.test(pidTok)) target = { pid: Number(pidTok) };
        else if (imTok) target = { name: imTok.replace(/\.exe$/i, "").toLowerCase() };
        else throw cmd === "kill" ? "Usage: kill -9 <pid>" : cmd === "taskkill" ? "Usage: taskkill /PID <pid> /F" : "Usage: Stop-Process -Id <pid>";
      } else {
        const n = a.filter((x) => !x.startsWith("-"))[0];
        if (!n) throw `Usage: ${cmd} <process name>`;
        target = { name: n.toLowerCase() };
      }
      const evil = v.malHere ? { pid: pi.pid, name: pi.name.replace(/\.exe$/i, "").toLowerCase() } : null;
      const hitEvil = evil && ((target.pid && target.pid === evil.pid) || (target.name && (evil.name === target.name || evil.name.includes(target.name.replace(/^\./, "")))));
      if (hitEvil) { act("kill_process", S.objHost); return win ? [`SUCCESS: The process with PID ${evil.pid} has been terminated.`] : []; }
      const legit = rows.find((r) => (target.pid && r.pid === target.pid) || (target.name && r.name.toLowerCase() === target.name));
      if (legit) { act("kill_legit", host); return win ? [`SUCCESS: The process "${legit.name}" with PID ${legit.pid} has been terminated.`] : []; }
      if (cmd === "kill") throw `bash: kill: (${target.pid}) - No such process`;
      if (win) throw "ERROR: The process was not found.";
      return [];
    }
    case "reboot": case "shutdown": case "restart-computer": case "init": {
      if (host === CONSOLE) throw "Refusing to reboot the SOC console.";
      needLast();
      act("restart", host);
      return win ? ["The system is restarting."] : [`Broadcast message: ${host} is going down for reboot NOW`];
    }
    case "iptables-save": case "nmap": case "curl": case "wget": return [`${cmd}: disabled in this training environment`];
    case "echo": return [a.join(" ")];
    default: return notFound();
  }
}

function disableAcct(u, act, needLast, ok) {
  if (!KNOWN_ACCTS.includes(u)) throw `user '${u}' does not exist`;
  needLast();
  act("disable_account", u);
  return ok();
}

function hintText(ctx) {
  const { S, st } = ctx;
  const v = view(ctx);
  const blockedBad = S.ips.some((ip) => st.blocked.has(ip));
  if (st.contained && !st.persist && !v.objStarted) return "The attacker is out. Keep an eye on the stream and the alerts to be sure nothing else happens.";
  if (v.objStarted && !st.killed && !st.isolated.has(S.objHost)) return `The attack is already doing damage on ${S.objHost}. Run: ssh ${S.objHost}, find the bad process with ${isWin(S.objHost) ? "tasklist" : "ps aux"} and kill it. A faster but heavier option is: edr isolate ${S.objHost}`;
  if (st.persist && S.persistence !== "none") return `The attacker left a way back in on ${S.host}. ssh ${S.host} and look for: ${isWin(S.host) ? "net user, schtasks /query, sc query" : "cat /etc/passwd, crontab -l, cat ~/.ssh/authorized_keys, systemctl list-units"}. Remove only what does not belong.`;
  if (!blockedBad) {
    const q = { ssh: "grep 'Failed password' /var/log/auth.log | awk '{print $11}' | sort | uniq -c | sort -rn", rdp: "grep 'EventID 4625' /var/log/security.log | awk '{print $10}' | sort | uniq -c | sort -rn  (the address is in the src= field)", sqli: "grep -E 'sqlmap|cmd.php' /var/log/nginx.log | awk '{print $1}' | sort | uniq -c | sort -rn   (sqlmap is a scanner tool; cmd.php is a web shell the attacker uploaded)", phish: "grep 'VPN login success' /var/log/vpn.log   (look for a country that does not fit the employee, then whois the address)", key: "grep 'Accepted publickey' /var/log/auth.log | awk '{print $11}' | sort | uniq -c   (one address does not belong to the company, check with whois)", attach: "grep -i powershell /var/log/edr.log   then   grep -E 'stage2|gate' /var/log/proxy.log   (the outside address in the URL is the attacker's server)" }[S.vk];
    return `Find who the attacker is. Try: ${q}\nThen check the address with whois <ip> and block it.`;
  }
  return "Look at the alerts and the live stream. The attacker may switch to a new address. Run: alerts";
}

const HELP = [
  "SOC console. You can use real commands.",
  "",
  "Investigate:  cat/tail/head/grep/awk/cut/sort/uniq/wc (Linux hosts)  |  type/findstr (Windows hosts)",
  "              ls /var/log   hosts   alerts   whois <ip>   ssh <host>   exit",
  "On a host:    ps aux / tasklist     ss -tnp / netstat -ano     who / query user",
  "              cat /etc/passwd   crontab -l   systemctl list-units   (Windows: net user, schtasks /query, sc query)",
  "Contain:      iptables -A INPUT -s <ip> -j DROP    ufw deny from <ip>    netsh advfirewall firewall add rule ... action=block remoteip=<ip>",
  "              passwd -l <user>    usermod -L <user>    net user <user> /active:no",
  "              kill -9 <pid>    pkill <name>    taskkill /PID <pid> /F",
  "              edr isolate <host>    (big hammer: the host goes offline)",
  "Clean up:     userdel <user>   crontab -r   rm ~/.ssh/authorized_keys   systemctl disable --now <svc>",
  "              net user <user> /delete   schtasks /delete /tn <name> /f   sc delete <svc>",
  "Other:        hint (costs 3 points)   clear",
  "Tip: pipes work. Example: grep 'Failed password' /var/log/auth.log | awk '{print $11}' | sort | uniq -c | sort -rn",
];

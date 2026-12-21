// @ts-nocheck
// Live incident engine. Deterministic: the same seed and the same actions give the same result.
// This file runs in the browser (to play) and, as a copy, in the soc edge function (to grade).
export const DURATION = 600;

const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pick = (r, a) => a[Math.floor(r() * a.length)];
const pad = (n) => String(n).padStart(2, "0");
export const mmss = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
const extIp = (r) => `${pick(r, [45, 62, 77, 91, 103, 141, 185, 194, 203])}.${int(r, 1, 254)}.${int(r, 1, 254)}.${int(r, 1, 254)}`;
const intIp = (r) => `10.0.${int(r, 1, 9)}.${int(r, 10, 240)}`;

const USERS = ["emma.carter", "liam.nguyen", "olivia.martin", "noah.schmidt", "ava.rossi", "lucas.silva", "mia.kowalski", "ethan.brown", "sofia.lopez", "james.wilson"];
const WIN = ["RDP-GW", "WIN-FS01", "hr-pc-07", "dev-pc-12"];
export const HOSTS = ["srv-prod-01", "app-02", "db-01", "files-01", "RDP-GW", "WIN-FS01", "web-01", "vpn-gw", "hr-pc-07", "dev-pc-12", "mail-gw", "proxy", "fw-01"];
export const isWin = (h) => WIN.includes(h);
const IPRE = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;

const V = {
  ssh: {
    title: "SSH password guessing", uses: true, hosts: ["srv-prod-01", "app-02", "db-01"],
    recon: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Failed password for ${r() < 0.5 ? "root" : S.acct} from ${ip} port ${int(r, 30000, 64000)} ssh2`]],
    foothold: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Accepted password for ${S.acct} from ${ip} port ${int(r, 30000, 64000)} ssh2`], ["auth.log", S.host, `sudo: ${S.acct} : COMMAND=/bin/bash`]],
    pivot: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Accepted password for ${S.acct} from ${ip} port ${int(r, 30000, 64000)} ssh2`]],
    denied: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Failed password for ${S.acct} from ${ip} (account disabled)`]],
  },
  rdp: {
    title: "Remote Desktop password spraying", uses: true, hosts: ["RDP-GW", "WIN-FS01"],
    recon: (S, r, ip) => [["security", S.host, `EventID 4625 Failed logon user=${r() < 0.5 ? "administrator" : S.acct} src=${ip} type=10`]],
    foothold: (S, r, ip) => [["security", S.host, `EventID 4624 Successful logon user=${S.acct} src=${ip} type=10`], ["security", S.host, `EventID 4672 Special privileges assigned to ${S.acct}`]],
    pivot: (S, r, ip) => [["security", S.host, `EventID 4624 Successful logon user=${S.acct} src=${ip} type=10`]],
    denied: (S, r, ip) => [["security", S.host, `EventID 4625 Logon failure user=${S.acct} src=${ip} (account disabled)`]],
  },
  sqli: {
    title: "SQL injection on the web shop", uses: false, hosts: ["web-01"],
    recon: (S, r, ip) => [["nginx", S.host, `${ip} "GET /products?id=${int(r, 1, 80)}' HTTP/1.1" 500 612 "sqlmap/1.7"`]],
    foothold: (S, r, ip) => [["nginx", S.host, `${ip} "GET /products?id=5%20UNION%20SELECT%20username,password%20FROM%20users-- HTTP/1.1" 200 91544 "sqlmap/1.7"`], ["nginx", S.host, `${ip} "GET /uploads/cmd.php?c=id HTTP/1.1" 200 38 "sqlmap/1.7"`]],
    pivot: (S, r, ip) => [["nginx", S.host, `${ip} "GET /uploads/cmd.php?c=whoami HTTP/1.1" 200 12 "curl/8.1"`]],
    denied: (S, r, ip) => [["nginx", S.host, `${ip} "GET /uploads/cmd.php HTTP/1.1" 403 0 "curl/8.1"`]],
  },
  phish: {
    title: "Phished employee, stolen VPN login", uses: true, hosts: ["vpn-gw"],
    recon: (S, r) => [["mail-gw", "mail-gw", `Delivered from billing@${S.dom} to ${S.acct}@corp.local subject="Invoice overdue"`]],
    foothold: (S, r, ip) => [["vpn-gw", S.host, `VPN login success user=${S.acct} src=${ip} country=${S.country}`], ["mail-gw", "mail-gw", `Inbox rule created for ${S.acct}: forward all messages to drop@mail-drop.example`]],
    pivot: (S, r, ip) => [["vpn-gw", S.host, `VPN login success user=${S.acct} src=${ip} country=${S.country}`]],
    denied: (S, r, ip) => [["vpn-gw", S.host, `VPN login denied user=${S.acct} src=${ip} (account disabled)`]],
  },
  key: {
    title: "Stolen SSH key", uses: true, hosts: ["srv-prod-01", "app-02"], acct: "deploy",
    recon: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Connection closed by invalid user ${pick(r, ["git", "backup", "admin"])} ${ip} port ${int(r, 30000, 64000)} [preauth]`]],
    foothold: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Accepted publickey for deploy from ${ip} port ${int(r, 30000, 64000)} ssh2`]],
    pivot: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: Accepted publickey for deploy from ${ip} port ${int(r, 30000, 64000)} ssh2`]],
    denied: (S, r, ip) => [["auth.log", S.host, `sshd[${int(r, 1000, 9999)}]: User deploy not allowed because account is disabled (${ip})`]],
  },
  attach: {
    title: "Malicious attachment on a workstation", uses: false, hosts: ["hr-pc-07", "dev-pc-12"],
    recon: (S, r) => [["mail-gw", "mail-gw", `Delivered from accounts@${S.dom} to ${S.acct}@corp.local attachment="invoice_${int(r, 100, 999)}.docm"`]],
    foothold: (S, r, ip) => [["edr", S.host, `winword.exe spawned powershell.exe -enc JABzAD0ATgBl...`], ["proxy", "proxy", `${S.hip} GET http://${ip}/stage2.bin 200`]],
    pivot: (S, r, ip) => [["proxy", "proxy", `${S.hip} POST http://${ip}/gate 200`]],
    denied: (S, r, ip) => [["proxy", "proxy", `${S.hip} POST http://${ip}/gate 403`]],
  },
};

const PERSIST = {
  new_user: (S, r) => [S.win ? ["security", S.host, `EventID 4720 User account created: ${S.pname}`] : ["auth.log", S.host, `useradd[${int(r, 1000, 9999)}]: new user: name=${S.pname}, UID=0`]],
  task: (S, r) => [S.win ? ["security", S.host, "EventID 4698 Scheduled task created: \\Updater"] : ["cron", S.host, "crontab: (root) REPLACE (root) CMD (/tmp/.upd)"]],
  key: (S, r) => [S.win ? ["security", S.host, "EventID 7045 Service installed: UpdaterSvc"] : ["auth.log", S.host, `sshd: authorized_keys of ${S.acct || "root"} was modified`]],
  service: (S, r) => [S.win ? ["security", S.host, "EventID 7045 Service installed: UpdaterSvc"] : ["systemd", S.host, "Started updater-svc.service"]],
};

const OBJ = {
  exfil: { label: "Data stolen", alert: "Data exfiltration to an external address", local: false,
    start: (S) => [["netflow", S.host, `${S.host} compressing customer records`]],
    tick: (S, r, ip) => [["netflow", S.host, `${S.host} -> ${ip} bytes_out=${int(r, 80, 400)}MB`]] },
  ransom: { label: "Files encrypted", alert: "Ransomware behavior: mass file renames", local: true,
    start: (S) => [["edr", S.host, `${S.host}: unknown process started encrypting files`]],
    tick: (S, r) => [["edr", S.host, `${S.host}: ${int(r, 200, 900)} files renamed to .locked`]] },
  miner: { label: "CPU hijacked", alert: "Cryptominer detected", local: true,
    start: (S) => [["edr", S.host, `${S.host}: process xmrig started`]],
    tick: (S, r) => [["edr", S.host, `${S.host}: cpu usage 98% (xmrig)`]] },
};

export function makeLive(seed, tier) {
  const r = rng(seed);
  const vk = pick(r, Object.keys(V));
  const v = V[vk];
  const host = pick(r, v.hosts);
  const persistence = tier === 1 ? "none" : tier === 2 ? pick(r, ["none", "new_user", "task", "key", "service"]) : pick(r, ["new_user", "task", "key", "service"]);
  const ok = Object.keys(OBJ);
  const lateral = tier === 3;
  const host2 = lateral ? pick(r, ["db-01", "files-01", "WIN-FS01"].filter((h) => h !== host)) : host;
  return {
    seed, tier, vk, host, win: WIN.includes(host), lateral, objHost: host2, objWin: WIN.includes(host2), hip1: intIp(r),
    base: 2 * 3600 + (seed % 3000), tLat: int(r, 25, 40),
    acct: v.acct || pick(r, USERS), uses: v.uses,
    ips: [extIp(r), extIp(r), extIp(r)], partner: extIp(r), hip: intIp(r),
    dom: `${pick(r, ["paypa1", "micros0ft", "dropb0x", "g00gle"])}-secure.${pick(r, ["com", "net", "top"])}`,
    country: pick(r, ["Romania", "Vietnam", "Brazil", "Nigeria"]),
    pname: pick(r, ["support", "svc_backup", "helpdesk2", "sysupdate"]),
    obj: pick(r, ok), persistence,
    evasion: tier >= 2 && r() < 0.5 ? "logwipe" : "none",
    tIn: [0, 80, 66, 52][tier] + int(r, 0, 10),
    tPersist: int(r, 15, 28),
    objDelay: persistence === "none" ? int(r, 20, 35) : int(r, 45, 70),
    rate: 100 / [0, 420, 320, 240][tier],
    title: v.title,
  };
}

const lineAt = (S, t) => rng((S.seed + Math.imul(t + 1, 2654435761)) >>> 0);

export function run(S, actions, upTo = DURATION) {
  const v = V[S.vk], o = OBJ[S.obj];
  const acts = [...actions].sort((a, b) => a.t - b.t);
  const st = {
    t: 0, ipIdx: 0, inside: false, insideAt: null, footAt: S.tIn, pivotAt: null, persist: false, killed: false,
    contained: false, containedAt: null, wiped: false, blocked: new Set(), disabled: new Set(), isolated: new Set(),
    damage: 0, downtime: 0, mistakes: 0, hints: 0, latDone: false, log: [], alerts: [], events: [], done: false, outcome: null, doneAt: null,
    objAt: null, seen: { ip: new Set(), acct: new Set(), host: new Set() },
  };
  const emit = (t, lines, attacker) => {
    for (const [source, host, msg] of lines) {
      st.log.push({ t, source, host, msg, attacker: !!attacker });
      for (const ip of msg.match(IPRE) || []) st.seen.ip.add(ip);
      for (const u of [...USERS, "deploy", "administrator"]) if (msg.includes(u)) st.seen.acct.add(u);
      for (const h of HOSTS) if (host === h || msg.includes(h)) st.seen.host.add(h);
    }
  };
  const ev = (t, who, text) => st.events.push({ t, who, text });
  const alert = (t, sev, title) => st.alerts.push({ t, sev, title });
  const ip = () => S.ips[st.ipIdx];
  const hostIso = () => st.isolated.has(S.host);
  const alive = () => !st.blocked.has(ip()) && !hostIso() && (!S.uses || !st.disabled.has(S.acct) || st.persist);
  const objStarted = () => st.inside && st.t >= st.objAt && (!S.lateral || st.latDone);
  const exfilAlive = () => (S.lateral && st.latDone ? !st.blocked.has(ip()) : alive());
  const damageOn = () => objStarted() && !st.isolated.has(S.objHost) && !st.killed && (o.local || exfilAlive());
  const finish = (t, outcome) => { st.done = true; st.outcome = outcome; st.doneAt = t; };
  const contain = (t, why) => { if (st.contained) return; st.contained = true; st.containedAt = t; ev(t, "attacker", why); };

  const apply = (a, t) => {
    const tg = a.target;
    if (a.type === "block_ip") {
      st.blocked.add(tg);
      emit(t, [["firewall", "fw-01", `Rule added: deny from ${tg}`]]);
      if (S.ips.includes(tg)) ev(t, "you", `Blocked attacker IP ${tg}`);
      else { st.mistakes++; ev(t, "you", `Blocked ${tg}, a legitimate address (service disruption)`); }
    } else if (a.type === "disable_account") {
      st.disabled.add(tg);
      emit(t, [["iam", "dc-01", `Account ${tg} disabled`]]);
      if (tg === S.acct && S.uses) ev(t, "you", `Disabled the compromised account ${tg}`);
      else { st.mistakes++; ev(t, "you", `Disabled ${tg}, which was not the compromised account`); }
    } else if (a.type === "isolate_host") {
      st.isolated.add(tg);
      emit(t, [["edr", tg, `${tg} isolated from the network`]]);
      if (tg === S.host) { ev(t, "you", `Isolated ${tg} (cuts the attacker's entry point, but the host is down)`); contain(t, "Attacker lost access when the host was isolated"); }
      else if (tg === S.objHost) ev(t, "you", `Isolated ${tg} (stops the damage there, but the host is down)`);
      else { st.mistakes++; ev(t, "you", `Isolated ${tg}, a healthy host (business downtime)`); }
    } else if (a.type === "kill_process") {
      if (tg === S.objHost && st.inside && !st.killed) { st.killed = true; emit(t, [["edr", tg, `${tg}: malicious process terminated`]]); ev(t, "you", `Killed the malicious process on ${tg}`); }
      else { st.mistakes++; ev(t, "you", `Kill process on ${tg} had no effect`); }
    } else if (a.type === "remove_persistence") {
      if (tg === S.host && st.persist) { st.persist = false; emit(t, [["edr", tg, `${tg}: persistence removed`]]); ev(t, "you", `Removed the backdoor on ${tg}`); }
      else { st.mistakes++; ev(t, "you", `Nothing to remove on ${tg}`); }
    } else if (a.type === "mistake") {
      st.mistakes++; ev(t, "you", String(a.reason || "A harmful action"));
    } else if (a.type === "kill_legit") {
      st.mistakes++; ev(t, "you", `Killed a legitimate process on ${tg}`);
    } else if (a.type === "hint") {
      st.hints++;
    } else if (a.type === "restart") {
      st.mistakes++;
      if (S.obj === "ransom" && tg === S.objHost) st.damage = Math.min(99, st.damage + 5);
      emit(t, [["system", tg, `${tg} restarted`]]);
      ev(t, "you", `Restarted ${tg}. It did not stop the attacker`);
    }
  };

  let ai = 0;
  for (let t = 0; t <= upTo && !st.done; t++) {
    st.t = t;
    const r = lineAt(S, t);
    if (t === 0) alert(0, "High", "Suspicious activity detected");
    while (ai < acts.length && acts[ai].t <= t) apply(acts[ai++], t);

    if (!st.contained) {
      // channel loss and the attacker's reaction
      if (!alive() && st.pivotAt === null) st.pivotAt = t + 15;
      if (st.pivotAt === t) {
        st.pivotAt = null;
        if (!alive()) {
          const limit = st.persist ? 2 : st.inside ? 1 : 2;
          if (hostIso()) contain(t, "Attacker lost access when the host was isolated");
          else if (st.ipIdx >= limit) { emit(t, v.denied(S, r, ip()), true); contain(t, "Attacker ran out of addresses and gave up"); }
          else if (!st.persist && S.uses && st.disabled.has(S.acct)) { st.ipIdx++; emit(t, v.denied(S, r, ip()), true); contain(t, "The disabled account locked the attacker out"); }
          else { st.ipIdx++; ev(t, "attacker", `Attacker switched to ${ip()}`); if (!st.inside) st.footAt = t + 18; else emit(t, v.pivot(S, r, ip()), true); }
        }
      }
      if (!st.contained) {
        if (!st.inside) {
          if (t === st.footAt && alive()) {
            st.inside = true; st.insideAt = t; st.objAt = t + (S.lateral ? S.tLat + S.objDelay : S.objDelay);
            emit(t, v.foothold(S, r, ip()), true);
            alert(t, "Critical", `Successful access from an unusual source`);
            ev(t, "attacker", `Attacker got in from ${ip()}`);
          } else if (t < st.footAt && t % 2 === 0 && alive()) emit(t, v.recon(S, r, ip()), true);
        } else if (!hostIso()) {
          if (S.persistence !== "none" && !st.persist && !st.persistDone && t === st.insideAt + S.tPersist) {
            st.persist = true; st.persistDone = true;
            emit(t, PERSIST[S.persistence](S, r), true);
            ev(t, "attacker", "Attacker installed a backdoor");
          }
          if (S.lateral && !st.latDone && t === st.insideAt + S.tLat) {
            st.latDone = true;
            emit(t, S.objWin
              ? [["security", S.objHost, `EventID 4624 Successful logon user=${S.acct} src=${S.hip1} type=3`]]
              : [["auth.log", S.objHost, `sshd[${int(r, 1000, 9999)}]: Accepted password for ${S.acct} from ${S.hip1} port ${int(r, 30000, 64000)} ssh2`]], true);
            ev(t, "attacker", `Attacker moved sideways to ${S.objHost}`);
            alert(t, "High", `Internal login to ${S.objHost} from another server`);
          }
          if (t === st.objAt) {
            emit(t, o.start({ ...S, host: S.objHost }, r, ip()), true);
            alert(t, "Critical", o.alert);
            ev(t, "attacker", o.alert);
            if (S.evasion === "logwipe") { st.wiped = true; emit(t, [["auth.log", S.objHost, `audit log cleared by ${S.acct || "root"}`]], true); ev(t, "attacker", "Attacker cleared the host logs"); }
          }
          if (t > st.objAt && t % (S.obj === "ransom" ? 3 : 4) === 0 && damageOn()) emit(t, o.tick({ ...S, host: S.objHost }, r, ip()), true);
        }
      }
    }
    if (damageOn()) st.damage = Math.min(100, st.damage + S.rate);
    st.downtime += st.isolated.size;
    // normal background traffic, including a harmless address that should not be blocked
    if (r() < [0, 0.3, 0.45, 0.6][S.tier]) {
      const u = USERS[int(r, 0, USERS.length - 1)];
      const k = r();
      emit(t, [k < 0.3 ? ["auth.log", "srv-prod-01", `sshd[${int(r, 1000, 9999)}]: Accepted publickey for ${u} from ${S.hip} port ${int(r, 30000, 64000)} ssh2`]
        : k < 0.5 ? ["vpn-gw", "vpn-gw", `VPN login success user=${u} src=${S.partner} country=Germany`]
        : k < 0.8 ? ["nginx", "web-01", `${intIp(r)} "GET /products?id=${int(r, 1, 80)} HTTP/1.1" 200 ${int(r, 900, 14000)} "Mozilla/5.0"`]
        : ["cron", "app-02", `CRON[${int(r, 1000, 9999)}]: (root) CMD (/usr/local/bin/backup.sh)`]]);
    }
    if (st.damage >= 100) { finish(t, "breached"); break; }
    if (st.contained && !damageOn()) { finish(t, "stopped"); break; }
  }
  if (!st.done && upTo >= DURATION) finish(DURATION, "breached");
  return st;
}

export const LOG_FILES = ["auth.log", "nginx.log", "security.log", "vpn.log", "mail.log", "proxy.log", "netflow.log", "edr.log", "firewall.log", "cron.log", "system.log"];
const FILE_OF = { "auth.log": "auth.log", nginx: "nginx.log", security: "security.log", "vpn-gw": "vpn.log", "mail-gw": "mail.log", proxy: "proxy.log", netflow: "netflow.log", edr: "edr.log", firewall: "firewall.log", cron: "cron.log" };
export const fileOf = (l) => FILE_OF[l.source] || "system.log";
const hms = (sec) => `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
export const stamp = (S, t) => `Dec 21 ${hms(S.base + t)}`;
export function renderLine(S, l) {
  if (l.source === "nginx") return l.msg.replace(/^(\S+) /, `$1 - - [21/Dec/2026:${hms(S.base + l.t)} +0000] `);
  return `${stamp(S, l.t)} ${l.host} ${l.msg}`;
}
export function procInfo(S) {
  const pid = 3000 + (S.seed % 900);
  const names = { exfil: ["/tmp/.sync rclone copy /var/lib/customers remote:", "rclone.exe copy D:\\customers remote:"], ransom: ["/tmp/.lockd --encrypt /var/lib/data", "lockd.exe --encrypt D:\\data"], miner: ["/tmp/.xmrig -o pool.minexmr.example:4444", "xmrig.exe -o pool.minexmr.example:4444"] };
  const [lin, win] = names[S.obj];
  return { pid, cmd: S.objWin ? win : lin, name: (S.objWin ? win : lin).split(" ")[0].split("/").pop() };
}

const LESSONS = {
  ssh: "Password guessing works against weak passwords. Defend with long passwords, key-only SSH, fail2ban and MFA.",
  rdp: "Never expose Remote Desktop to the internet. Put it behind a VPN, require MFA and lock accounts after failed attempts.",
  sqli: "SQL injection comes from building queries out of user input. Use parameterized queries and a web application firewall.",
  phish: "Phishing steals passwords. Train users, require MFA (a stolen password alone is then useless) and block look-alike domains.",
  key: "A stolen SSH key gives quiet access. Protect keys with passphrases, rotate them and limit what the deploy account can do.",
  attach: "Macro documents start most malware. Block macros from email and run an EDR that flags Office spawning PowerShell.",
  exfil: "Data theft shows in network flow as large outbound transfers. Alert on them and cut the connection.",
  ransom: "Ransomware is stopped by isolating the host and killing the process quickly. Offline backups let you recover without paying.",
  miner: "Cryptominers show up as 98% CPU and an odd process. Kill it, then find out how it got there.",
  persistence: "Always hunt for backdoors: new users, cron jobs, SSH keys, services. If you only block the IP, the attacker comes back from another address.",
  logwipe: "Attackers clear logs to hide. Send logs to a central server so they cannot erase the evidence.",
  lateral: "Attackers move sideways to reach valuable servers. Watch for internal logins between servers that never talk to each other.",
};

export function evaluate(S, actions) {
  const st = run(S, actions, DURATION);
  const stopped = st.outcome === "stopped";
  const score = stopped
    ? Math.max(10, Math.round(100 - st.damage * 0.7 - st.downtime * 0.1 - st.mistakes * 6 - st.hints * 3))
    : Math.max(0, Math.round(20 - st.mistakes * 4 - st.damage * 0.1 - st.hints * 2));
  return {
    outcome: st.outcome, score, damage: Math.round(st.damage), downtime: st.downtime, mistakes: st.mistakes, hints: st.hints,
    lessons: [LESSONS[S.vk], LESSONS[S.obj], S.persistence !== "none" && LESSONS.persistence, S.evasion === "logwipe" && LESSONS.logwipe, S.lateral && LESSONS.lateral].filter(Boolean),
    doneAt: st.doneAt, label: OBJ[S.obj].label, events: st.events,
    story: `${S.title}. The attacker came from ${S.ips[0]}${S.persistence !== "none" ? " and planted a backdoor so they could return from another address" : ""}. Goal: ${OBJ[S.obj].label.toLowerCase()}${S.evasion === "logwipe" ? ", and the host logs were wiped to hide it" : ""}. ${S.lateral ? `The attacker then moved to ${S.objHost}, where the real damage happened. ` : ""}${OBJ[S.obj].local ? "The damage ran on the host itself, so blocking the address was not enough: the process had to be killed or the host isolated." : "The damage needed the connection, so cutting the attacker's channel or killing the process stopped it."}`,
  };
}

export const objectiveLabel = (S) => OBJ[S.obj].label;

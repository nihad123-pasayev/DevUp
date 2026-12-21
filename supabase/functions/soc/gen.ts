// SOC Center: builds an incident case from a seed. Pure code, no AI, so every answer can be checked.
type Rng = () => number;
type Log = { t: number; src: string; host: string; msg: string };

const rng = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: Rng, a: T[]): T => a[Math.floor(r() * a.length)];
const shuffle = <T>(r: Rng, a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (s: number) => `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
const extIp = (r: Rng) => `${pick(r, [45, 62, 77, 91, 103, 141, 185, 194, 203])}.${int(r, 1, 254)}.${int(r, 1, 254)}.${int(r, 1, 254)}`;
const intIp = (r: Rng) => `10.0.${int(r, 1, 9)}.${int(r, 10, 240)}`;
const uniq = (a: string[]) => [...new Set(a)];

const USERS = ["emma.carter", "liam.nguyen", "olivia.martin", "noah.schmidt", "ava.rossi", "lucas.silva", "mia.kowalski", "ethan.brown", "sofia.lopez", "james.wilson"];
const VECTORS = ["Brute-force password guessing", "Phishing email", "SQL injection", "Malware infection", "Stolen VPN token", "Insider misuse"];
const BAD_ACTIONS = [
  "Delete all logs to free disk space",
  "Reboot every server in the company",
  "Ignore it and wait for more alerts",
  "Email the attacker and ask them to stop",
  "Turn the firewall off to see what happens",
  "Give the user admin rights to speed things up",
];

type Alert = { title: string; detail: string; sev: string; real: boolean; why: string };
const FALSE_ALERTS = (r: Rng): Alert[] => {
  const u = pick(r, USERS), scanner = intIp(r), tool = intIp(r);
  return [
    { sev: "Medium", real: false, title: "Port scan detected on the internal network", detail: `${scanner} scanned 1,200 ports on 10.0.4.0/24. Source is the IT inventory server.`, why: "The IT inventory server scans the network every week. It is expected and approved." },
    { sev: "High", real: false, title: "Large data transfer at night", detail: `files-01 sent 40 GB to backup-02 at 01:00. Job name: nightly-backup, ticket CHG-${int(r, 1000, 9999)}.`, why: "It is the scheduled nightly backup with an approved change ticket." },
    { sev: "Low", real: false, title: "Several failed logins for one user", detail: `${u} failed 3 logins, then logged in successfully from the office IP ${intIp(r)}. The user was on holiday last week.`, why: "Three typos followed by a login from the usual office IP is a forgotten password, not an attack." },
    { sev: "Medium", real: false, title: "Admin login from a new laptop", detail: `${pick(r, USERS)} (IT admin) signed in from a new device. Approved device request REQ-${int(r, 100, 999)}.`, why: "The device was approved in a request, and the user is a real admin." },
    { sev: "Low", real: false, title: "Vulnerability scan against the web server", detail: `${tool} sent many requests to web-01. Source is the security team's scheduled scanner.`, why: "The security team runs this scanner on a schedule. It is authorized." },
    { sev: "Medium", real: false, title: "Large download by one user", detail: `${pick(r, USERS)} (HR) exported the monthly payroll file, 18 MB. This happens on the 1st of every month.`, why: "A monthly export by the HR owner of that file is normal work." },
  ];
};
const extraReal = (r: Rng): Alert => ({
  sev: "High", real: true,
  title: "Beaconing to a rare domain",
  detail: `dev-pc-12 contacts ${pick(r, ["cdn-update", "sync-svc", "metrics-api"])}-${int(r, 100, 999)}.top every 60 seconds with tiny packets. The domain was registered 2 days ago.`,
  why: "Regular tiny connections to a brand-new domain are typical command-and-control beaconing from malware.",
});

type Built = {
  title: string; q2: string; qTime: string; mainAlert: Alert; logs: Log[]; attacker: string; target: string;
  vector: string; time: number; ips: string[]; targets: string[]; times: number[]; good: string[]; story: string;
};

function noiseTimes(r: Rng, from: number, to: number, n: number) {
  return Array.from({ length: n }, () => int(r, from, to));
}

function ssh(r: Rng, tier: number): Built {
  const host = "srv-prod-01", attacker = extIp(r), partner = extIp(r), acct = pick(r, USERS);
  const others = shuffle(r, USERS.filter((u) => u !== acct));
  const start = int(r, 1, 4) * 3600 + int(r, 0, 3000);
  const n = [0, 24, 42, 70][tier];
  const L: Log[] = [];
  let t = start;
  const firstFail = start + 1;
  for (let i = 0; i < n; i++) {
    t += int(r, 1, 3);
    const k = r();
    const msg = k < 0.45 ? `Failed password for root from ${attacker} port ${int(r, 30000, 64000)} ssh2`
      : k < 0.7 ? `Failed password for ${acct} from ${attacker} port ${int(r, 30000, 64000)} ssh2`
      : `Failed password for invalid user ${pick(r, ["admin", "test", "oracle", "ubuntu", "postgres"])} from ${attacker} port ${int(r, 30000, 64000)} ssh2`;
    L.push({ t, src: "auth.log", host, msg });
  }
  t += int(r, 1, 3);
  const ok = t;
  L.push({ t, src: "auth.log", host, msg: `Accepted password for ${acct} from ${attacker} port ${int(r, 30000, 64000)} ssh2` });
  t += int(r, 20, 90);
  const sudo = t;
  L.push({ t, src: "auth.log", host, msg: `sudo: ${acct} : TTY=pts/0 ; PWD=/home/${acct} ; USER=root ; COMMAND=/usr/bin/tar czf /tmp/export.tgz /var/lib/customers` });
  t += int(r, 30, 120);
  const exfil = t;
  L.push({ t, src: "netflow", host, msg: `${host} -> ${attacker} tcp/22 bytes=${int(r, 1800, 2600)}MB` });
  const noise = [0, 30, 60, 110][tier];
  for (const nt of noiseTimes(r, start - 3000, t + 3000, noise)) {
    const k = r();
    const u = pick(r, others);
    L.push({ t: nt, src: k < 0.2 ? "cron" : "auth.log", host, msg:
      k < 0.35 ? `Accepted publickey for ${u} from ${intIp(r)} port ${int(r, 30000, 64000)} ssh2`
      : k < 0.5 ? `Accepted publickey for deploy from ${partner} port ${int(r, 30000, 64000)} ssh2`
      : k < 0.65 ? `Failed password for ${u} from ${intIp(r)} port ${int(r, 30000, 64000)} ssh2`
      : `CRON[${int(r, 1000, 9999)}]: (root) CMD (/usr/local/bin/backup.sh)` });
  }
  return {
    title: "SSH login on a production server", q2: "Which account was compromised?", qTime: "When did the attacker get in?",
    mainAlert: { sev: "Critical", real: true, title: "Many failed SSH logins, then a successful one", detail: `${host} saw ${n}+ failed logins from ${attacker} in a few minutes, followed by an accepted password login.`,
      why: "A burst of failed logins from one IP followed by a success is a password-guessing attack that worked." },
    logs: L, attacker, target: acct, vector: "Brute-force password guessing", time: ok,
    ips: [attacker, partner, intIp(r), intIp(r)], targets: [acct, ...others.slice(0, 3)], times: [ok, firstFail, sudo, exfil],
    good: ["Block the attacker IP at the firewall", "Reset the password of the compromised account", "Disable SSH password login and use keys only", "Keep the logs as evidence"],
    story: `${attacker} guessed passwords against ${host} until ${acct} accepted one at ${clock(ok)}. The attacker then used sudo to pack the customer data and sent it out over SSH at ${clock(exfil)}. Partner ${partner} was a normal key-based login and was not part of the attack.`,
  };
}

function sqli(r: Rng, tier: number): Built {
  const host = "web-01", attacker = extIp(r), bot = `66.249.${int(r, 60, 90)}.${int(r, 1, 254)}`;
  const start = int(r, 1, 4) * 3600 + int(r, 0, 3000);
  const L: Log[] = [];
  const line = (ip: string, path: string, code: number, bytes: number, ua: string) => `${ip} "GET ${path} HTTP/1.1" ${code} ${bytes} "${ua}"`;
  const SQLMAP = "sqlmap/1.7";
  let t = start;
  const firstProbe = t;
  const probes = [0, 6, 10, 16][tier];
  for (let i = 0; i < probes; i++) {
    t += int(r, 1, 4);
    L.push({ t, src: "nginx", host, msg: line(attacker, `/products?id=${int(r, 1, 80)}'`, 500, 612, SQLMAP) });
  }
  t += int(r, 1, 4);
  L.push({ t, src: "nginx", host, msg: line(attacker, "/products?id=5%20OR%201=1--", 200, 9120, SQLMAP) });
  t += int(r, 2, 6);
  const hit = t;
  L.push({ t, src: "nginx", host, msg: line(attacker, "/products?id=5%20UNION%20SELECT%20username,password%20FROM%20users--", 200, 48210, SQLMAP) });
  t += int(r, 20, 80);
  const dump = t;
  L.push({ t, src: "nginx", host, msg: line(attacker, "/products?id=5%20UNION%20SELECT%20email,card_last4%20FROM%20orders--", 200, 91544, SQLMAP) });
  const noise = [0, 40, 80, 130][tier];
  for (const nt of noiseTimes(r, start - 3000, t + 3000, noise)) {
    const k = r();
    const ua = k < 0.15 ? "Googlebot/2.1" : "Mozilla/5.0";
    const ip = k < 0.15 ? bot : extIp(r);
    const p = k < 0.4 ? `/products?id=${int(r, 1, 80)}` : k < 0.6 ? `/search?q=${pick(r, ["laptop", "mouse", "cable", "desk"])}` : k < 0.8 ? "/" : `/contact?ref=${pick(r, ["home", "footer"])}`;
    L.push({ t: nt, src: "nginx", host, msg: line(ip, p, 200, int(r, 900, 14000), ua) });
  }
  return {
    title: "Strange requests on the web shop", q2: "Which endpoint was vulnerable?", qTime: "When did the injection first return data?",
    mainAlert: { sev: "Critical", real: true, title: "SQL injection patterns in web requests", detail: `${host} received requests with OR 1=1 and UNION SELECT from ${attacker}. Responses grew from 600 bytes to 90 KB.`,
      why: "UNION SELECT in a URL that returns more data is a successful SQL injection." },
    logs: L, attacker, target: "/products?id", vector: "SQL injection", time: hit,
    ips: [attacker, bot, intIp(r), extIp(r)], targets: ["/products?id", "/search?q", "/contact?ref", "/login?next"], times: [hit, firstProbe, dump, start - 5],
    good: ["Block the attacker IP at the WAF or firewall", "Fix the query with parameterized statements", "Rotate the database passwords that were exposed", "Keep the logs as evidence"],
    story: `${attacker} (tool: sqlmap) tested /products?id with a quote, then used UNION SELECT at ${clock(hit)} to read usernames and password hashes, and later order data at ${clock(dump)}. ${bot} is Googlebot, a normal crawler.`,
  };
}

function phish(r: Rng, tier: number): Built {
  const attacker = extIp(r), home = extIp(r), acct = pick(r, USERS);
  const others = shuffle(r, USERS.filter((u) => u !== acct));
  const dom = `${pick(r, ["paypa1", "micros0ft", "dropb0x", "g00gle"])}-secure.${pick(r, ["com", "net", "top"])}`;
  const country = pick(r, ["Romania", "Vietnam", "Brazil", "Nigeria"]);
  const pc = intIp(r);
  const start = int(r, 1, 3) * 3600 + int(r, 0, 3000);
  const L: Log[] = [];
  let t = start;
  const mail = t;
  L.push({ t, src: "mail-gw", host: "mail-gw", msg: `Delivered from billing@${dom} to ${acct}@corp.local subject="Invoice overdue - action required"` });
  t += int(r, 120, 900);
  L.push({ t, src: "proxy", host: "proxy-01", msg: `${pc} ${acct} GET http://${dom}/login 200` });
  t += int(r, 20, 60);
  L.push({ t, src: "proxy", host: "proxy-01", msg: `${pc} ${acct} POST http://${dom}/login 200 (form data sent)` });
  t += int(r, 600, 3000);
  const vpn = t;
  L.push({ t, src: "vpn-gw", host: "vpn-gw", msg: `VPN login success user=${acct} src=${attacker} country=${country}` });
  t += int(r, 30, 100);
  const rule = t;
  L.push({ t, src: "mail-01", host: "mail-01", msg: `Inbox rule created for ${acct}: forward all messages to ${pick(r, ["a1", "x77", "k9"])}@mail-drop.example` });
  t += int(r, 60, 300);
  L.push({ t, src: "mail-01", host: "mail-01", msg: `${acct} downloaded ${int(r, 600, 900)} messages over IMAP from ${attacker}` });
  L.push({ t: start - int(r, 3600, 20000), src: "vpn-gw", host: "vpn-gw", msg: `VPN login success user=${acct} src=${home} country=Germany` });
  const noise = [0, 30, 60, 100][tier];
  for (const nt of noiseTimes(r, start - 5000, t + 3000, noise)) {
    const k = r();
    const u = pick(r, others);
    L.push({ t: nt, src: k < 0.4 ? "vpn-gw" : k < 0.7 ? "mail-gw" : "proxy", host: "gw",
      msg: k < 0.4 ? `VPN login success user=${u} src=${extIp(r)} country=Germany`
        : k < 0.7 ? `Delivered from newsletter@${pick(r, ["news", "updates"])}.example to ${u}@corp.local subject="Weekly digest"`
        : `${intIp(r)} ${u} GET https://${pick(r, ["docs", "wiki", "git"])}.corp.local/ 200` });
  }
  return {
    title: "Odd VPN login for an employee", q2: "Which account was compromised?", qTime: "When did the attacker log in?",
    mainAlert: { sev: "High", real: true, title: "Impossible travel: VPN login from a new country", detail: `${acct} logged in from ${country} a few hours after a login from Germany. A new inbox rule appeared on the same account.`,
      why: "Two countries in a few hours and a new forwarding rule mean someone else is using the account." },
    logs: L, attacker, target: acct, vector: "Phishing email", time: vpn,
    ips: [attacker, home, pc, extIp(r)], targets: [acct, ...others.slice(0, 3)], times: [vpn, mail, rule, start + 1],
    good: ["Reset the password and revoke active sessions", "Remove the malicious forwarding rule", "Block the phishing domain on the proxy", "Require MFA for VPN logins"],
    story: `${acct} received a fake invoice mail from ${dom} and typed the password into its login page. ${attacker} used it for a VPN login from ${country} at ${clock(vpn)}, created a forwarding rule and downloaded the mailbox. ${home} was the user's normal home IP.`,
  };
}

export function makeCase(seed: number, tier: number) {
  const r = rng(seed);
  const b = pick(r, [ssh, sqli, phish])(r, tier);
  const alerts: Alert[] = [b.mainAlert, ...(tier >= 2 ? [extraReal(r)] : [])];
  const fa = shuffle(r, FALSE_ALERTS(r));
  alerts.push(...fa.slice(0, 6 - alerts.length));
  const order = shuffle(r, alerts).map((a, i) => ({ ...a, id: `a${i + 1}`, time: clock(int(r, 0, 86399)) }));
  order.sort((x, y) => (x.time < y.time ? -1 : 1));
  const vectors = shuffle(r, [b.vector, ...shuffle(r, VECTORS.filter((v) => v !== b.vector)).slice(0, 3)]);
  const actionPool = shuffle(r, [...b.good, ...shuffle(r, BAD_ACTIONS).slice(0, 4)]);
  const logs = b.logs.sort((x, y) => x.t - y.t).map((l) => ({ time: clock(l.t), source: l.src, host: l.host, msg: l.msg }));
  const timeOpts = shuffle(r, uniq(b.times.map(clock)));
  const view = {
    title: b.title, tier,
    alerts: order.map((a) => ({ id: a.id, time: a.time, sev: a.sev, title: a.title, detail: a.detail })),
    logs,
    questions: [
      { id: "ip", label: "Which IP address is the attacker?", options: shuffle(r, uniq(b.ips)) },
      { id: "target", label: b.q2, options: shuffle(r, uniq(b.targets)) },
      { id: "vector", label: "How did the attacker get in?", options: vectors },
      { id: "time", label: b.qTime, options: timeOpts },
    ],
    actions: actionPool,
  };
  const key = {
    alerts: Object.fromEntries(order.map((a) => [a.id, a.real ? "real" : "false"])),
    why: Object.fromEntries(order.map((a) => [a.id, a.why])),
    ip: b.attacker, target: b.target, vector: b.vector, time: clock(b.time), actions: b.good, story: b.story,
  };
  return { view, key };
}

type Key = ReturnType<typeof makeCase>["key"];
export type Answers = { alerts?: Record<string, string>; ip?: string; target?: string; vector?: string; time?: string; actions?: string[]; rule?: string; report?: string };

export function grade(key: Key, a: Answers) {
  const ids = Object.keys(key.alerts);
  const triageOk = ids.filter((id) => a.alerts?.[id] === (key.alerts as Record<string, string>)[id]).length;
  const triage = Math.round((20 * triageOk) / ids.length);
  const qs: [keyof Key & keyof Answers, string][] = [["ip", "attacker IP"], ["target", "target"], ["vector", "attack vector"], ["time", "time"]];
  const right = qs.filter(([k]) => a[k] === key[k]);
  const investigate = right.length * 10;
  const picked = new Set(a.actions ?? []);
  const good = key.actions.filter((x) => picked.has(x)).length;
  const bad = [...picked].filter((x) => !key.actions.includes(x)).length;
  const respond = Math.max(0, Math.round((15 * (good - bad)) / key.actions.length));
  const esc = key.ip.replace(/\./g, "\\.");
  const ruleOk = new RegExp(`^\\s*(deny|block|drop|reject)\\b[^\\n]*\\b${esc}\\b`, "i").test(a.rule ?? "") && !/0\.0\.0\.0\/0|\bany\b/i.test(a.rule ?? "");
  const rep = (a.report ?? "").trim();
  const mentionsIp = rep.includes(key.ip);
  const mentionsTarget = rep.toLowerCase().includes(key.target.toLowerCase());
  const mentionsFix = /\b(block|reset|disable|rotate|revoke|patch|parameteri[sz]ed|mfa|remove)\w*/i.test(rep);
  const report = rep.length >= 40 ? (mentionsIp ? 5 : 0) + (mentionsTarget ? 5 : 0) + (mentionsFix ? 5 : 0) : 0;
  const score = triage + investigate + respond + (ruleOk ? 10 : 0) + report;
  return {
    score,
    parts: { triage: [triage, 20], investigate: [investigate, 40], respond: [respond + (ruleOk ? 10 : 0), 25], report: [report, 15] },
    wrong: { alerts: ids.filter((id) => a.alerts?.[id] !== (key.alerts as Record<string, string>)[id]), questions: qs.filter(([k]) => a[k] !== key[k]).map(([k]) => k) },
    answers: { ip: key.ip, target: key.target, vector: key.vector, time: key.time, actions: key.actions },
    why: key.why, alerts: key.alerts, story: key.story, ruleOk,
    reportNotes: rep.length < 40 ? ["The report is too short."] : [!mentionsIp && "Name the attacker IP.", !mentionsTarget && "Name the account or endpoint.", !mentionsFix && "Say what you did to fix it."].filter(Boolean),
  };
}

// NetLab engine: device state, a Cisco-IOS-like CLI and a ping/route simulator.
// Pure functions only, so the lab page can check goals without rendering.
import { unknownCommandMessage } from "../commandInfo";
// ---------- IP helpers ----------
export function ip2n(s) {
  const p = String(s || "").trim().split(".");
  if (p.length !== 4) return null;
  let n = 0;
  for (const x of p) {
    if (!/^\d{1,3}$/.test(x) || +x > 255) return null;
    n = n * 256 + +x;
  }
  return n;
}
export function n2ip(n) {
  return [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".");
}
export function maskLen(m) {
  const n = ip2n(m);
  if (n === null) return null;
  const b = n.toString(2).padStart(32, "0");
  if (!/^1*0*$/.test(b)) return null;
  return b.indexOf("0") === -1 ? 32 : b.indexOf("0");
}
function netOf(ip, len) {
  const n = ip2n(ip);
  if (len === 0) return 0;
  const block = 2 ** (32 - len);
  return Math.floor(n / block) * block;
}
function inNet(ip, net, len) {
  return netOf(ip, len) === net;
}

// ---------- interface names ----------
export function normIf(raw) {
  const s = String(raw || "").toLowerCase().replace(/\s+/g, "");
  let m = s.match(/^(g|gi|gig|giga|gigabit|gigabitethernet)(\d+\/\d+(\.\d+)?)$/);
  if (m) return "g" + m[2];
  m = s.match(/^(f|fa|fas|fast|fastethernet)(\d+\/\d+)$/);
  if (m) return "fa" + m[2];
  m = s.match(/^(s|se|ser|serial)(\d+\/\d+(\/\d+)?)$/);
  if (m) return "s" + m[2];
  m = s.match(/^(e|eth|ethernet)(\d+)$/);
  if (m) return "eth" + m[2];
  return null;
}
export function longIf(n) {
  if (n.startsWith("g")) return "GigabitEthernet" + n.slice(1);
  if (n.startsWith("fa")) return "FastEthernet" + n.slice(2);
  if (n.startsWith("s")) return "Serial" + n.slice(1);
  return n;
}
function shortIf(n) {
  if (n.startsWith("g")) return "Gi" + n.slice(1);
  if (n.startsWith("fa")) return "Fa" + n.slice(2);
  if (n.startsWith("s")) return "Se" + n.slice(1);
  return n;
}

// ---------- initial state ----------
function defaultPorts(type) {
  if (type === "router") return ["g0/0", "g0/1", "g0/2"];
  if (type === "switch") return ["fa0/1", "fa0/2", "fa0/3", "fa0/4", "fa0/5", "fa0/6", "fa0/7", "fa0/8", "g0/1", "g0/2"];
  return ["eth0"];
}

export function initNet(step) {
  const devs = {};
  for (const d of step.devices || []) {
    const ports = (d.ports || defaultPorts(d.type)).map((p) => normIf(p) || p);
    if (d.type === "pc" || d.type === "server") {
      devs[d.name] = { type: d.type, ip: d.ip || "", mask: d.mask || "", gw: d.gw || "", ports };
    } else if (d.type === "router") {
      const ifaces = {};
      for (const p of ports) {
        const c = d.config?.interfaces?.[p] || {};
        ifaces[p] = { ip: c.ip || "", mask: c.mask || "", up: !!c.up, desc: c.desc || "" };
      }
      devs[d.name] = {
        type: "router",
        hostname: d.config?.hostname || d.name,
        mode: "user",
        ctx: null,
        ifaces,
        routes: (d.config?.routes || []).map((r) => ({ ...r })),
        ports,
      };
    } else if (d.type === "switch") {
      const pp = {};
      for (const p of ports) {
        const c = d.config?.ports?.[p] || {};
        pp[p] = { vlan: c.vlan || 1, mode: c.mode || "access", up: c.up !== false, desc: c.desc || "" };
      }
      devs[d.name] = {
        type: "switch",
        hostname: d.config?.hostname || d.name,
        mode: "user",
        ctx: null,
        ports: pp,
        vlans: { 1: "default", ...(d.config?.vlans || {}) },
        portList: ports,
      };
    }
  }
  const logs = {};
  for (const name in devs) logs[name] = [];
  return { devs, logs, cmds: {}, path: null, links: (step.links || []).map((l) => [...l]), cur: (step.devices || [])[0]?.name || null };
}

// ---------- L2 / L3 model ----------
function portUp(devs, key) {
  const [dn, p] = key.split(":");
  const d = devs[dn];
  if (!d) return false;
  if (d.type === "router") return !!d.ifaces[p]?.up;
  if (d.type === "switch") return !!d.ports[p]?.up;
  return true;
}
const devClass = (devs, key) => (devs[key.split(":")[0]]?.type === "switch" ? "switch" : "host");
// Classic rule: different kinds of device (PC/router <-> switch) use straight-through,
// the same kind (PC-PC, PC-router, switch-switch, router-router) uses crossover.
export function rightCable(devs, link) {
  return devClass(devs, link[0]) === devClass(devs, link[1]) ? "crossover" : "straight";
}
export function cableOk(devs, link) {
  return !link[2] || link[2] === rightCable(devs, link);
}
export function linkUp(devs, link) {
  return cableOk(devs, link) && portUp(devs, link[0]) && portUp(devs, link[1]);
}
function peerUp(devs, links, key) {
  const l = links.find((x) => x[0] === key || x[1] === key);
  if (!l) return false;
  return linkUp(devs, l);
}

function buildDomains(devs, links) {
  const parent = {};
  const find = (x) => {
    if (parent[x] === undefined) parent[x] = x;
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    parent[find(a)] = find(b);
  };
  const sw = (key) => devs[key.split(":")[0]]?.type === "switch";
  const swPort = (key) => {
    const [dn, p] = key.split(":");
    return devs[dn].ports[p];
  };
  for (const dn in devs) {
    const d = devs[dn];
    if (d.type !== "switch") continue;
    for (const p in d.ports) if (d.ports[p].mode === "access") union(dn + ":" + p, dn + "#v" + d.ports[p].vlan);
  }
  for (const l of links) {
    if (!linkUp(devs, l)) continue;
    const [a, b] = l;
    const sa = sw(a);
    const sb = sw(b);
    if (sa && sb) {
      const pa = swPort(a);
      const pb = swPort(b);
      const da = a.split(":")[0];
      const db = b.split(":")[0];
      if (pa.mode === "trunk" && pb.mode === "trunk") {
        const vl = new Set([...Object.keys(devs[da].vlans), ...Object.keys(devs[db].vlans)]);
        for (const v of vl) union(da + "#v" + v, db + "#v" + v);
      } else if (pa.mode === "trunk") union(da + "#v1", b);
      else if (pb.mode === "trunk") union(a, db + "#v1");
      else union(a, b);
    } else if (sa || sb) {
      const s = sa ? a : b;
      const o = sa ? b : a;
      const ps = swPort(s);
      if (ps.mode === "trunk") union(s.split(":")[0] + "#v1", o);
      else union(s, o);
    } else union(a, b);
  }
  return find;
}

// L3 interfaces of a device: [{if, ip, mask, len}]
function l3ifs(devs, links, dn) {
  const d = devs[dn];
  const out = [];
  if (!d) return out;
  if (d.type === "pc" || d.type === "server") {
    const len = maskLen(d.mask);
    if (ip2n(d.ip) !== null && len !== null) out.push({ if: d.ports[0], ip: d.ip, len });
  } else if (d.type === "router") {
    for (const p in d.ifaces) {
      const f = d.ifaces[p];
      const len = maskLen(f.mask);
      if (f.up && ip2n(f.ip) !== null && len !== null && peerUp(devs, links, dn + ":" + p)) out.push({ if: p, ip: f.ip, len });
    }
  }
  return out;
}

function routeLookup(devs, links, dn, dst) {
  const d = devs[dn];
  const ifs = l3ifs(devs, links, dn);
  let best = null;
  for (const f of ifs) {
    const net = netOf(f.ip, f.len);
    if (inNet(dst, net, f.len) && (!best || f.len > best.len)) best = { len: f.len, if: f.if, nh: dst, src: f.ip };
  }
  if (best) return best;
  const statics =
    d.type === "router"
      ? d.routes
      : d.gw
        ? [{ net: "0.0.0.0", mask: "0.0.0.0", nh: d.gw }]
        : [];
  let bestS = null;
  for (const r of statics) {
    const len = maskLen(r.mask);
    if (len === null || ip2n(r.net) === null) continue;
    if (!inNet(dst, netOf(r.net, len), len)) continue;
    if (bestS && bestS.len >= len) continue;
    const via = ifs.find((f) => inNet(r.nh, netOf(f.ip, f.len), f.len));
    if (via) bestS = { len, if: via.if, nh: r.nh, src: via.ip };
  }
  return bestS;
}

function ownerIn(devs, links, find, dom, ip) {
  for (const dn in devs) {
    for (const f of l3ifs(devs, links, dn)) {
      if (f.ip === ip && find(dn + ":" + f.if) === dom) return dn;
    }
  }
  return null;
}
function owns(devs, links, dn, ip) {
  return l3ifs(devs, links, dn).some((f) => f.ip === ip);
}

// Trace a packet. Returns { ok, path, src, reason, stopAt }.
export function trace(devs, links, from, dst) {
  const find = buildDomains(devs, links);
  if (ip2n(dst) === null) return { ok: false, path: [from], reason: "bad" };
  const path = [from];
  let cur = from;
  let src = null;
  for (let ttl = 0; ttl < 16; ttl++) {
    if (owns(devs, links, cur, dst)) return { ok: true, path, src };
    const r = routeLookup(devs, links, cur, dst);
    if (!r) return { ok: false, path, src, reason: "noroute", stopAt: cur };
    if (src === null) src = r.src;
    const next = ownerIn(devs, links, find, find(cur + ":" + r.if), r.nh);
    if (!next) return { ok: false, path, src, reason: "arp", stopAt: cur };
    path.push(next);
    cur = next;
  }
  return { ok: false, path, src, reason: "ttl" };
}

export function ping(devs, links, from, dst) {
  const fwd = trace(devs, links, from, dst);
  if (!fwd.ok) return { ok: false, fwd };
  const target = fwd.path[fwd.path.length - 1];
  const back = trace(devs, links, target, fwd.src);
  return { ok: back.ok, fwd, back };
}

// ---------- running-config ----------
export function runningConfig(devs, dn) {
  const d = devs[dn];
  if (!d) return "";
  if (d.type === "pc" || d.type === "server") return `ip ${d.ip || "-"} ${d.mask || "-"} gateway ${d.gw || "-"}`;
  const L = ["!", "hostname " + d.hostname, "!"];
  if (d.type === "switch") {
    for (const v of Object.keys(d.vlans).sort((a, b) => a - b)) if (v !== "1") L.push("vlan " + v, " name " + d.vlans[v], "!");
    for (const p of d.portList) {
      const x = d.ports[p];
      L.push("interface " + longIf(p));
      if (x.desc) L.push(" description " + x.desc);
      if (x.mode === "trunk") L.push(" switchport mode trunk");
      else {
        if (x.vlan !== 1) L.push(" switchport access vlan " + x.vlan);
        L.push(" switchport mode access");
      }
      if (!x.up) L.push(" shutdown");
      L.push("!");
    }
  } else {
    for (const p of d.ports) {
      const x = d.ifaces[p];
      L.push("interface " + longIf(p));
      if (x.desc) L.push(" description " + x.desc);
      L.push(x.ip ? ` ip address ${x.ip} ${x.mask}` : " no ip address");
      if (!x.up) L.push(" shutdown");
      L.push("!");
    }
    for (const r of d.routes) L.push(`ip route ${r.net} ${r.mask} ${r.nh}`);
    if (d.routes.length) L.push("!");
  }
  L.push("end");
  return L.join("\n");
}

// ---------- CLI ----------
const kw = (tok, word, min = 1) => !!tok && tok.length >= min && word.startsWith(tok.toLowerCase());
const INVALID = "% Invalid input detected at '^' marker.";
const INCOMPLETE = "% Incomplete command.";

export function prompt(d) {
  if (d.type === "pc" || d.type === "server") return "C:\\>";
  const h = d.hostname;
  return { user: h + ">", priv: h + "#", config: h + "(config)#", if: h + "(config-if)#", range: h + "(config-if-range)#", vlan: h + "(config-vlan)#" }[d.mode];
}

function pad(s, n) {
  s = String(s);
  return s.length >= n ? s + " " : s + " ".repeat(n - s.length);
}

function showCmd(devs, links, dn, args) {
  const d = devs[dn];
  const [a, b, c] = args;
  if (kw(a, "running-config", 3)) return "Building configuration...\n\nCurrent configuration:\n" + runningConfig(devs, dn);
  if (kw(a, "ip", 2) && kw(b, "interface", 3) && kw(c, "brief", 2)) {
    const L = [pad("Interface", 23) + pad("IP-Address", 16) + "OK? Method " + pad("Status", 22) + "Protocol"];
    const list = d.type === "router" ? d.ports : d.portList;
    for (const p of list) {
      const x = d.type === "router" ? d.ifaces[p] : d.ports[p];
      const peer = peerUp(devs, links, dn + ":" + p);
      const status = !x.up ? "administratively down" : peer ? "up" : "down";
      L.push(pad(longIf(p), 23) + pad(x.ip || "unassigned", 16) + (x.ip ? "YES manual " : "YES unset  ") + pad(status, 22) + (x.up && peer ? "up" : "down"));
    }
    return L.join("\n");
  }
  if (kw(a, "ip", 2) && kw(b, "route", 2)) {
    if (d.type !== "router") return INVALID;
    const L = ["Codes: L - local, C - connected, S - static, * - candidate default", ""];
    const def = d.routes.find((r) => r.net === "0.0.0.0" && r.mask === "0.0.0.0");
    L.push(def ? `Gateway of last resort is ${def.nh} to network 0.0.0.0` : "Gateway of last resort is not set", "");
    const rows = [];
    for (const f of l3ifs(devs, links, dn)) {
      rows.push([netOf(f.ip, f.len), `C    ${n2ip(netOf(f.ip, f.len))}/${f.len} is directly connected, ${longIf(f.if)}`]);
      rows.push([ip2n(f.ip), `L    ${f.ip}/32 is directly connected, ${longIf(f.if)}`]);
    }
    for (const r of d.routes) {
      const len = maskLen(r.mask);
      const ok = !!routeLookup(devs, links, dn, r.nh) && l3ifs(devs, links, dn).some((f) => inNet(r.nh, netOf(f.ip, f.len), f.len));
      if (ok) rows.push([ip2n(r.net), `S${len === 0 ? "*" : " "}   ${r.net}/${len} [1/0] via ${r.nh}`]);
    }
    rows.sort((x, y) => x[0] - y[0]);
    return L.concat(rows.map((r) => r[1])).join("\n");
  }
  if (kw(a, "vlan", 2) && kw(b, "brief", 2)) {
    if (d.type !== "switch") return INVALID;
    const L = [pad("VLAN", 5) + pad("Name", 33) + pad("Status", 10) + "Ports", "---- -------------------------------- --------- -------------------------------"];
    for (const v of Object.keys(d.vlans).sort((x, y) => x - y)) {
      const ports = d.portList.filter((p) => d.ports[p].mode === "access" && String(d.ports[p].vlan) === String(v)).map(shortIf);
      L.push(pad(v, 5) + pad(d.vlans[v], 33) + pad("active", 10) + ports.join(", "));
    }
    return L.join("\n");
  }
  if (kw(a, "interfaces", 3) && kw(b, "trunk", 2)) {
    if (d.type !== "switch") return INVALID;
    const tr = d.portList.filter((p) => d.ports[p].mode === "trunk");
    if (!tr.length) return "";
    return ["Port        Mode         Encapsulation  Status        Native vlan"].concat(tr.map((p) => pad(shortIf(p), 12) + pad("on", 13) + pad("802.1q", 15) + pad(peerUp(devs, links, dn + ":" + p) ? "trunking" : "not-connect", 14) + "1")).join("\n");
  }
  if (!a) return INCOMPLETE;
  return INVALID;
}

function iosPing(devs, links, dn, ip) {
  if (ip2n(ip) === null) return "% Unrecognized host or address, or protocol not running.";
  const r = ping(devs, links, dn, ip);
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:\n${r.ok ? "!!!!!" : "....."}\nSuccess rate is ${r.ok ? "100 percent (5/5)" : "0 percent (0/5)"}`;
}
function iosTrace(devs, links, dn, ip) {
  if (ip2n(ip) === null) return "% Unrecognized host or address.";
  const t = trace(devs, links, dn, ip);
  const L = ["Type escape sequence to abort.", "Tracing the route to " + ip, ""];
  t.path.slice(1).forEach((h, i) => {
    const hopIp = l3ifs(devs, links, h)[0]?.ip || "?";
    L.push(`  ${i + 1} ${i === t.path.length - 2 && t.ok ? ip : hopIp} 1 msec 0 msec 1 msec`);
  });
  if (!t.ok) L.push(`  ${t.path.length} *  *  *`);
  return L.join("\n");
}

function parseRange(arg, rest) {
  // "fa0/1 - 4" or "fa0/1-4"
  const s = [arg, ...rest].join("").toLowerCase();
  const m = s.match(/^(.+\/)(\d+)-(\d+)$/);
  if (!m) return null;
  const base = normIf(m[1] + m[2]);
  if (!base) return null;
  const prefix = base.slice(0, base.lastIndexOf("/") + 1);
  const out = [];
  for (let i = +m[2]; i <= +m[3]; i++) out.push(prefix + i);
  return out;
}

// Runs one IOS command. Returns { devs, out, path }.
export function runIOS(state, links, dn, line) {
  const devs = structuredClone(state.devs);
  const d = devs[dn];
  const raw = line.trim();
  let tok = raw.split(/\s+/);
  let out = "";
  let path = null;
  const lower = tok.map((x) => x.toLowerCase());
  const isNo = kw(lower[0], "no", 2);
  if (!raw) return { devs, out: "" };

  if (["config", "if", "range", "vlan"].includes(d.mode) && lower[0] === "do") {
    tok = tok.slice(1);
    const saved = d.mode;
    d.mode = "priv";
    const r = runIOS({ ...state, devs }, links, dn, tok.join(" "));
    r.devs[dn].mode = saved;
    return r;
  }
  if (kw(lower[0], "end", 3) && d.mode !== "user" && d.mode !== "priv") {
    d.mode = "priv";
    d.ctx = null;
    return { devs, out: "" };
  }
  if (kw(lower[0], "exit", 3)) {
    if (d.mode === "if" || d.mode === "range" || d.mode === "vlan") d.mode = "config";
    else if (d.mode === "config") d.mode = "priv";
    else d.mode = "user";
    d.ctx = null;
    return { devs, out: "" };
  }

  if (d.mode === "user" || d.mode === "priv") {
    if (d.mode === "user" && kw(lower[0], "enable", 2)) d.mode = "priv";
    else if (d.mode === "priv" && kw(lower[0], "disable", 4)) d.mode = "user";
    else if (d.mode === "priv" && kw(lower[0], "configure", 4)) {
      if (!lower[1] || kw(lower[1], "terminal", 1)) {
        d.mode = "config";
        out = "Enter configuration commands, one per line.  End with CNTL/Z.";
      } else out = INVALID;
    } else if (kw(lower[0], "show", 2)) out = showCmd(devs, links, dn, lower.slice(1));
    else if (kw(lower[0], "ping", 2)) {
      if (!lower[1]) out = INCOMPLETE;
      else {
        out = d.type === "switch" ? "% This switch has no IP address configured." : iosPing(devs, links, dn, lower[1]);
        path = trace(devs, links, dn, lower[1]).path;
      }
    } else if (kw(lower[0], "traceroute", 4)) {
      if (!lower[1]) out = INCOMPLETE;
      else {
        out = d.type === "switch" ? "% This switch has no IP address configured." : iosTrace(devs, links, dn, lower[1]);
        path = trace(devs, links, dn, lower[1]).path;
      }
    } else if (d.mode === "priv" && (kw(lower[0], "write", 2) || (kw(lower[0], "copy", 2) && kw(lower[1], "running-config", 3)))) out = "Building configuration...\n[OK]";
    else if (d.mode === "user")
      out = `Translating "${tok[0]}"...domain server (255.255.255.255)\n% Unknown command or computer name, or unable to find computer address`;
    else out = INVALID;
    return { devs, out, path };
  }

  if (d.mode === "config") {
    const args = isNo ? lower.slice(1) : lower;
    if (kw(args[0], "hostname", 4)) {
      if (!tok[1]) out = INCOMPLETE;
      else d.hostname = tok[1];
    } else if (kw(args[0], "interface", 3)) {
      if (kw(args[1], "range", 2)) {
        const list = parseRange(args[2], args.slice(3));
        const own = d.type === "switch" ? d.portList : d.ports;
        if (!list || !list.every((p) => own.includes(p))) out = INVALID;
        else {
          d.mode = "range";
          d.ctx = list;
        }
      } else {
        const p = normIf(args.slice(1).join(""));
        const own = d.type === "switch" ? d.portList : d.ports;
        if (!args[1]) out = INCOMPLETE;
        else if (!p || !own.includes(p)) out = INVALID;
        else {
          d.mode = "if";
          d.ctx = [p];
        }
      }
    } else if (kw(args[0], "ip", 2) && kw(args[1], "route", 2) && d.type === "router") {
      const [, , net, mask, nh] = args;
      if (!nh) out = INCOMPLETE;
      else if (ip2n(net) === null || maskLen(mask) === null || ip2n(nh) === null) out = INVALID;
      else if (isNo) d.routes = d.routes.filter((r) => !(r.net === net && r.mask === mask && r.nh === nh));
      else if (netOf(net, maskLen(mask)) !== ip2n(net)) out = "%Inconsistent address and mask";
      else if (!d.routes.some((r) => r.net === net && r.mask === mask && r.nh === nh)) d.routes.push({ net, mask, nh });
    } else if (kw(args[0], "vlan", 2) && d.type === "switch") {
      const v = parseInt(args[1], 10);
      if (!args[1]) out = INCOMPLETE;
      else if (!(v >= 1 && v <= 4094)) out = INVALID;
      else if (isNo) {
        if (v !== 1) delete d.vlans[v];
      } else {
        if (!d.vlans[v]) d.vlans[v] = "VLAN" + String(v).padStart(4, "0");
        d.mode = "vlan";
        d.ctx = v;
      }
    } else out = INVALID;
    return { devs, out };
  }

  // Config-level commands typed inside a sub-mode drop back to config mode (like real IOS).
  if (d.mode === "if" || d.mode === "range" || d.mode === "vlan") {
    const a0 = isNo ? lower[1] : lower[0];
    const a1 = isNo ? lower[2] : lower[1];
    if (kw(a0, "interface", 3) || kw(a0, "hostname", 4) || (kw(a0, "ip", 2) && kw(a1, "route", 2)) || kw(a0, "vlan", 2)) {
      d.mode = "config";
      d.ctx = null;
      return runIOS({ ...state, devs }, links, dn, raw);
    }
  }

  if (d.mode === "vlan") {
    if (kw(lower[0], "name", 2) && tok[1]) d.vlans[d.ctx] = tok[1];
    else out = tok[1] || !kw(lower[0], "name", 2) ? INVALID : INCOMPLETE;
    return { devs, out };
  }

  // interface mode (single or range)
  const args = isNo ? lower.slice(1) : lower;
  const msgs = [];
  for (const p of d.ctx) {
    const x = d.type === "router" ? d.ifaces[p] : d.ports[p];
    if (kw(args[0], "shutdown", 2)) {
      const was = x.up;
      x.up = isNo;
      if (was !== x.up) {
        msgs.push(`%LINK-5-CHANGED: Interface ${longIf(p)}, changed state to ${x.up ? "up" : "administratively down"}`);
        if (x.up && peerUp(devs, links, dn + ":" + p)) msgs.push(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p)}, changed state to up`);
      }
    } else if (kw(args[0], "description", 4)) x.desc = isNo ? "" : tok.slice(1).join(" ");
    else if (kw(args[0], "ip", 2) && kw(args[1], "address", 3) && d.type === "router") {
      if (isNo) {
        x.ip = "";
        x.mask = "";
      } else if (!args[3]) return { devs, out: INCOMPLETE };
      else if (ip2n(args[2]) === null) return { devs, out: INVALID };
      else if (maskLen(args[3]) === null) return { devs, out: "% Bad mask " + args[3] + " for address " + args[2] };
      else {
        const len = maskLen(args[3]);
        const net = netOf(args[2], len);
        if (ip2n(args[2]) === net || (len < 31 && ip2n(args[2]) === net + 2 ** (32 - len) - 1))
          return { devs, out: "Bad mask /" + len + " for address " + args[2] };
        for (const q of d.ports) {
          const y = d.ifaces[q];
          if (q === p || !y.ip) continue;
          const ly = maskLen(y.mask);
          const m = Math.min(len, ly);
          if (netOf(y.ip, m) === netOf(args[2], m)) return { devs, out: `% ${n2ip(net)} overlaps with ${longIf(q)}` };
        }
        x.ip = args[2];
        x.mask = args[3];
      }
    } else if (kw(args[0], "switchport", 2) && d.type === "switch") {
      if (kw(args[1], "mode", 2) && kw(args[2], "access", 2)) x.mode = "access";
      else if (kw(args[1], "mode", 2) && kw(args[2], "trunk", 2)) x.mode = "trunk";
      else if (kw(args[1], "access", 2) && kw(args[2], "vlan", 2) && args[3]) {
        const v = parseInt(args[3], 10);
        if (!(v >= 1 && v <= 4094)) return { devs, out: INVALID };
        if (isNo) x.vlan = 1;
        else {
          if (!d.vlans[v]) {
            d.vlans[v] = "VLAN" + String(v).padStart(4, "0");
            msgs.push(`% Access VLAN does not exist. Creating vlan ${v}`);
          }
          x.vlan = v;
        }
      } else return { devs, out: args[1] ? INVALID : INCOMPLETE };
    } else return { devs, out: args[0] ? INVALID : INCOMPLETE };
  }
  return { devs, out: [...new Set(msgs)].join("\n") };
}

// PC command prompt (Windows-like)
export function runPC(state, links, dn, line) {
  const devs = structuredClone(state.devs);
  const d = devs[dn];
  const tok = line.trim().split(/\s+/);
  const c = (tok[0] || "").toLowerCase();
  let path = null;
  let out = "";
  if (!c) return { devs, out };
  if (c === "ipconfig") {
    out = `Ethernet adapter Ethernet0:\n\n   IPv4 Address. . . . . . . . . . . : ${d.ip || "0.0.0.0"}\n   Subnet Mask . . . . . . . . . . . : ${d.mask || "0.0.0.0"}\n   Default Gateway . . . . . . . . . : ${d.gw || ""}`;
  } else if (c === "ping" || c === "tracert") {
    const ip = tok[1];
    if (!ip) out = "Usage: " + c + " <IP address>";
    else if (ip2n(ip) === null) out = `Ping request could not find host ${ip}. Please check the name and try again.`;
    else if (!d.ip) out = "PING: transmit failed. General failure.";
    else {
      const r = ping(devs, links, dn, ip);
      path = r.fwd.path;
      if (c === "tracert") {
        const L = [`Tracing route to ${ip} over a maximum of 30 hops`, ""];
        r.fwd.path.slice(1).forEach((h, i) => {
          const hopIp = i === r.fwd.path.length - 2 && r.fwd.ok ? ip : l3ifs(devs, links, h)[0]?.ip || "?";
          L.push(`  ${i + 1}    <1 ms    <1 ms    <1 ms  ${hopIp}`);
        });
        if (!r.fwd.ok) L.push(`  ${r.fwd.path.length}     *        *        *     Request timed out.`);
        L.push("", "Trace complete.");
        out = L.join("\n");
      } else {
        const L = [`Pinging ${ip} with 32 bytes of data:`];
        let line4;
        if (r.ok) line4 = `Reply from ${ip}: bytes=32 time<1ms TTL=${128 - (r.fwd.path.length - 2)}`;
        else if (r.fwd.reason === "noroute" && r.fwd.stopAt !== dn) {
          const gwIp = d.gw || "?";
          line4 = `Reply from ${gwIp}: Destination host unreachable.`;
        } else line4 = "Request timed out.";
        for (let i = 0; i < 4; i++) L.push(line4);
        const okN = r.ok ? 4 : 0;
        L.push("", `Ping statistics for ${ip}:`, `    Packets: Sent = 4, Received = ${line4.includes("unreachable") ? 4 : okN}, Lost = ${line4.includes("unreachable") ? 0 : 4 - okN} (${line4.includes("unreachable") || r.ok ? 0 : 100}% loss)`);
        out = L.join("\n");
      }
    }
  } else if (c === "help") out = "Commands: ipconfig, ping <ip>, tracert <ip>, cls";
    else out = unknownCommandMessage(tok[0], { style: "windows", available: ["ipconfig", "ping", "tracert", "cls", "help"] });
  return { devs, out, path };
}

// ---------- goals ----------
export function evaluateNet(step, state) {
  const st = state || initNet(step);
  const links = step.wiring ? st.links || [] : step.links || [];
  const problems = [];
  for (const g of step.goals || []) {
    let ok = true;
    if (g.type === "ping") {
      ok = ping(st.devs, links, g.from, g.to).ok === (g.expect !== false);
    } else if (g.type === "config") {
      ok = new RegExp(g.test, "i").test(runningConfig(st.devs, g.device));
    } else if (g.type === "cmd") {
      ok = (st.cmds?.[g.device] || []).some((c) => new RegExp(g.test, "i").test(c));
    } else if (g.type === "cable") {
      const l = links.find((x) => [x[0], x[1]].map((k) => k.split(":")[0]).sort().join() === [g.a, g.b].sort().join());
      ok = !!l && cableOk(st.devs, l) && (!g.kind || l[2] === g.kind);
    } else if (g.type === "pc") {
      const d = st.devs[g.device];
      ok = !!d && (!g.gw || d.gw === g.gw) && (!g.ip || new RegExp(g.ip).test(d.ip));
    }
    if (!ok) problems.push(g.fail || "A goal is not reached yet.");
  }
  return problems;
}

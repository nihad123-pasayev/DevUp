import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";
import { DURATION, evaluate, makeLive, mmss, objectiveLabel, renderLine, run } from "./liveEngine";
import { CONSOLE, execLine, promptOf } from "./liveShell";

function useSiren() {
  const ref = useRef(null);
  const stop = () => {
    const s = ref.current;
    if (!s) return;
    clearInterval(s.timer);
    try { s.osc.stop(); s.ctx.close(); } catch { /* already closed */ }
    ref.current = null;
  };
  const start = (ms) => {
    stop();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      gain.gain.value = 0.035;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      let hi = false;
      const timer = setInterval(() => { hi = !hi; osc.frequency.value = hi ? 940 : 680; }, 380);
      ref.current = { ctx, osc, timer };
      setTimeout(stop, ms);
    } catch { /* no audio available */ }
  };
  useEffect(() => stop, []);
  return { start, stop };
}

function Map({ S, st }) {
  const open = !st.contained;
  const blocked = st.blocked.has(S.ips[st.ipIdx]);
  const iso = st.isolated.has(S.host);
  const iso2 = st.isolated.has(S.objHost);
  const flowIn = open && !blocked;
  const flowLat = S.lateral && st.latDone && open && !iso && !iso2;
  const nodes = S.lateral ? [40, 190, 340, 470] : [40, 220, 450];
  const hostX = nodes[S.lateral ? 2 : 2];
  return (
    <svg className="lv-map" viewBox="0 0 520 96" role="img" aria-label="Attack map">
      <line x1={nodes[0] + 24} y1="42" x2={nodes[1] - 12} y2="42" className={flowIn ? "lv-flow" : "lv-cut"} />
      <line x1={nodes[1] + 12} y1="42" x2={hostX - 28} y2="42" className={flowIn && !iso ? "lv-flow" : "lv-cut"} />
      {S.lateral && <line x1={hostX + 28} y1="42" x2={nodes[3] - 28} y2="42" className={flowLat ? "lv-flow" : "lv-cut"} />}
      <circle cx={nodes[0]} cy="42" r="22" className="lv-atk" />
      <text x={nodes[0]} y="47" textAnchor="middle" className="lv-ico">☠</text>
      <text x={nodes[0]} y="90" textAnchor="middle" className="lv-lbl">{st.t >= 4 ? S.ips[st.ipIdx] : "unknown"}</text>
      <rect x={nodes[1] - 12} y="22" width="24" height="40" rx="4" className={blocked ? "lv-fw on" : "lv-fw"} />
      <text x={nodes[1]} y="47" textAnchor="middle" className="lv-ico">{blocked ? "✕" : "▮"}</text>
      <text x={nodes[1]} y="90" textAnchor="middle" className="lv-lbl">firewall</text>
      <rect x={hostX - 28} y="20" width="56" height="44" rx="6" className={iso ? "lv-host iso" : st.inside ? "lv-host hit" : "lv-host"} />
      <text x={hostX} y="48" textAnchor="middle" className="lv-ico">{iso ? "⛔" : "🖥"}</text>
      <text x={hostX} y="90" textAnchor="middle" className="lv-lbl">{S.host}</text>
      {S.lateral && (
        <g>
          <rect x={nodes[3] - 28} y="20" width="56" height="44" rx="6" className={iso2 ? "lv-host iso" : st.latDone ? "lv-host hit" : "lv-host"} />
          <text x={nodes[3]} y="48" textAnchor="middle" className="lv-ico">{iso2 ? "⛔" : "🗄"}</text>
          <text x={nodes[3]} y="90" textAnchor="middle" className="lv-lbl">{st.latDone ? S.objHost : "?"}</text>
        </g>
      )}
    </svg>
  );
}

const CHEATS = [
  ["Read logs", [["ls /var/log", "ls /var/log"], ["Search a log", "grep 'Failed' /var/log/auth.log"], ["Count by address", "grep 'Failed' /var/log/auth.log | awk '{print $11}' | sort | uniq -c | sort -rn"], ["Last lines", "tail -n 20 /var/log/auth.log"], ["Who is this IP?", "whois <ip>"]]],
  ["Move around", [["List hosts", "hosts"], ["Go to a host", "ssh <host>"], ["Back to console", "exit"], ["Show alerts", "alerts"]]],
  ["Look on a host", [["Processes", "ps aux"], ["Connections", "ss -tnp"], ["Logged in users", "who"], ["Users", "cat /etc/passwd"], ["Cron jobs", "crontab -l"], ["SSH keys", "cat ~/.ssh/authorized_keys"], ["Services", "systemctl list-units"]]],
  ["Windows host", [["Processes", "tasklist"], ["Connections", "netstat -ano"], ["Users", "net user"], ["Tasks", "schtasks /query"], ["Services", "sc query"], ["Logs", "type C:\\Logs\\security.log | findstr 4625"]]],
  ["Contain", [["Block IP", "iptables -A INPUT -s <ip> -j DROP"], ["Block IP (Windows)", "netsh advfirewall firewall add rule name=\"block\" dir=in action=block remoteip=<ip>"], ["Lock account", "passwd -l <user>"], ["Disable account (Windows)", "net user <user> /active:no"], ["Isolate host", "edr isolate <host>"]]],
  ["Stop and clean", [["Kill process", "kill -9 <pid>"], ["Kill (Windows)", "taskkill /PID <pid> /F"], ["Delete user", "userdel -r <user>"], ["Clear cron", "crontab -r"], ["Remove SSH keys", "rm ~/.ssh/authorized_keys"], ["Stop service", "systemctl disable --now <service>"], ["Delete user (Windows)", "net user <user> /delete"], ["Delete task (Windows)", "schtasks /delete /tn <name> /f"], ["Delete service (Windows)", "sc delete <service>"]]],
];

function Result({ r, S, onBack }) {
  const res = r.result;
  const win = res.outcome === "stopped";
  return (
    <div className="lv lv-end">
      <h2 className={win ? "ok" : "bad"}>{win ? "ATTACK STOPPED" : "BREACHED"}</h2>
      <p className="lv-score">{res.score}/100</p>
      <p>{r.rewarded ? `Reputation ${r.rep >= 0 ? "+" : ""}${r.rep}, +${r.coins} coins.` : "Daily reward limit reached, so no reputation or coins this time."}</p>
      <div className="lv-stats">
        <div><b>{res.damage}%</b><small>{res.label}</small></div>
        <div><b>{res.downtime}s</b><small>host downtime</small></div>
        <div><b>{res.mistakes}</b><small>mistakes</small></div>
        <div><b>{mmss(res.doneAt)}</b><small>time</small></div>
      </div>
      {res.hints > 0 && <p className="lv-hintnote">Hints used: {res.hints} (each costs 3 points)</p>}
      <h3>What happened</h3>
      <p className="lv-story">{res.story}</p>
      <h3>What to remember</h3>
      <ul className="lv-lessons">{(res.lessons || []).map((l, i) => <li key={i}>{l}</li>)}</ul>
      <h3>Timeline</h3>
      <div className="lv-tl">
        {res.events.map((e, i) => (
          <div key={i} className={e.who === "you" ? "you" : "atk"}><time>{mmss(e.t)}</time> <b>{e.who === "you" ? "You" : "Attacker"}</b> {e.text}</div>
        ))}
      </div>
      <button type="button" className="ap-btn" onClick={onBack}>Back to SOC Center</button>
    </div>
  );
}

export default function LiveIncident({ live, onBack }) {
  const S = useMemo(() => makeLive(live.view.seed, live.tier), [live]);
  const startedAt = useRef(Date.now());
  const [now, setNow] = useState(0);
  const [actions, setActions] = useState([]);
  const [muted, setMuted] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("playbook");
  const [host, setHost] = useState(CONSOLE);
  const [lines, setLines] = useState(() => [
    { k: "sys", text: "SOC console. Alerts are firing. Find the attacker and stop them before the damage reaches 100%." },
    { k: "sys", text: "Type help for commands. Real Linux and Windows commands work here. Click a command in the Commands tab to paste it." },
  ]);
  const [input, setInput] = useState("");
  const [hist, setHist] = useState([]);
  const histPos = useRef(-1);
  const [ranRead, setRanRead] = useState(false);
  const sent = useRef(false);
  const logRef = useRef(null);
  const termRef = useRef(null);
  const inputRef = useRef(null);
  const siren = useSiren();
  const alerted = useRef(0);

  useEffect(() => {
    if (!muted) siren.start(3800);
    const id = setInterval(() => setNow(Math.min(DURATION, Math.floor((Date.now() - startedAt.current) / 1000))), 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const st = useMemo(() => run(S, actions, now), [S, actions, now]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [st.log.length]);
  useEffect(() => {
    if (termRef.current) termRef.current.scrollTop = termRef.current.scrollHeight;
  }, [lines.length]);

  useEffect(() => {
    const crit = st.alerts.filter((a) => a.sev === "Critical").length;
    if (crit > alerted.current && !muted && now > 4) siren.start(1800);
    alerted.current = crit;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.alerts.length]);

  useEffect(() => {
    if (!st.done || sent.current) return;
    sent.current = true;
    siren.stop();
    (async () => {
      const { data, error: err } = await supabase.functions.invoke("soc", { body: { action: "live_grade", id: live.id, actions } });
      if (err || data?.error) {
        let m = "Could not save the result.";
        try { m = (await err.context.json()).error || m; } catch { /* keep default */ }
        setError(data?.error || m);
        setResult({ result: evaluate(S, actions), rep: 0, coins: 0, rewarded: false });
      } else setResult(data);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.done]);

  const submit = (e) => {
    e?.preventDefault();
    const cmd = input.trim();
    if (!cmd || st.done) return;
    const t = Math.min(DURATION, Math.floor((Date.now() - startedAt.current) / 1000));
    const cur = run(S, actions, t);
    const r = execLine(cmd, { S, st: cur, host });
    const add = [{ k: "in", text: cmd, prompt: promptOf(host) }, ...r.out.map((x) => ({ k: "out", text: x }))];
    setLines((l) => (r.clear ? [] : [...l, ...add].slice(-400)));
    if (r.actions.length) setActions((a) => [...a, ...r.actions.map((x) => ({ ...x, t }))]);
    if (r.host) setHost(r.host);
    if (/^(sudo\s+)?(cat|tail|head|grep|egrep|type|findstr|get-content|select-string|whois|ps|ss|netstat|tasklist|who|w|crontab|systemctl|alerts|ls)\b/i.test(cmd)) setRanRead(true);
    setHist((h) => [cmd, ...h].slice(0, 60));
    histPos.current = -1;
    setInput("");
  };
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === "ArrowUp") { e.preventDefault(); const n = Math.min(hist.length - 1, histPos.current + 1); histPos.current = n; if (hist[n] !== undefined) setInput(hist[n]); }
    else if (e.key === "ArrowDown") { e.preventDefault(); const n = histPos.current - 1; histPos.current = n; setInput(n >= 0 ? hist[n] : ""); }
    else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); setLines([]); }
  };
  const paste = (cmd) => { setInput(cmd); inputRef.current?.focus(); };

  if (result) return (<><Result r={result} S={S} onBack={onBack} />{error && <p className="ch-error">{error}</p>}</>);

  const left = Math.max(0, DURATION - now);
  const active = !st.contained && !st.done;
  const dmgOn = st.damage > 0 && active;
  const label = objectiveLabel(S);
  const atkBlocked = S.ips.some((ip) => st.blocked.has(ip));
  const stopDmg = st.killed || st.isolated.has(S.objHost);
  const persistOk = S.persistence === "none" ? ranRead && st.t > 60 : st.persistDone && !st.persist;
  const steps = [
    ["Identify", "Read the alerts and logs. Who is the attacker?", ranRead],
    ["Contain", "Block the attacker's address (and lock a stolen account).", atkBlocked],
    ["Stop the damage", "Find the bad process on the affected host and kill it.", stopDmg],
    ["Hunt for backdoors", "Check the entry host: users, cron, SSH keys, services.", persistOk],
    ["Confirm", "The attacker has no way back in.", st.contained],
  ];

  return (
    <div className={`lv${active ? " hot" : ""}`}>
      {now < 4 && (
        <div className="lv-alarm" aria-live="assertive">
          <div className="lv-skull">💀</div>
          <b>BREACH IN PROGRESS</b>
          <span>Find the attacker and stop them</span>
        </div>
      )}
      <div className="lv-top">
        <span className={`lv-state${st.contained ? " ok" : ""}`}>{st.contained ? "ATTACKER CONTAINED" : st.inside ? "ATTACKER INSIDE" : "ATTACK IN PROGRESS"}</span>
        <button type="button" className="lv-mute" onClick={() => paste("hint")}>Hint (-3)</button>
        <button type="button" className="lv-mute" onClick={() => { setMuted(!muted); siren.stop(); }}>{muted ? "Sound off" : "Sound on"}</button>
        <span className="lv-time">{mmss(left)}</span>
      </div>
      <Map S={S} st={st} />
      <div className="lv-meter" aria-label={label}>
        <span>{label}</span>
        <div><i style={{ width: `${Math.round(st.damage)}%` }} className={dmgOn ? "rise" : ""} /></div>
        <b>{Math.round(st.damage)}%</b>
      </div>
      <div className="lv-main">
        <div className="lv-left">
          <div className="lv-feed">
            <div className="lv-alerts">
              {st.alerts.slice(-2).reverse().map((a, i) => <div key={i} className={`lv-al ${a.sev.toLowerCase()}`}><time>{mmss(a.t)}</time> {a.sev}: {a.title}</div>)}
            </div>
            <div className="lv-logs" ref={logRef}>
              {st.log.slice(-60).map((l, i) => <div key={i}>{renderLine(S, l)}</div>)}
            </div>
          </div>
          <div className="lv-term" onClick={() => inputRef.current?.focus()}>
            <div className="lv-termout" ref={termRef}>
              {lines.map((l, i) => l.k === "in"
                ? <div key={i} className="in"><span>{l.prompt}</span> {l.text}</div>
                : <div key={i} className={l.k}>{l.text || "\u00a0"}</div>)}
            </div>
            <form onSubmit={submit} className="lv-termin">
              <span>{promptOf(host)}</span>
              <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} onKeyUp={(e) => e.stopPropagation()} spellCheck={false} autoCapitalize="off" autoComplete="off" autoFocus aria-label="Terminal" />
            </form>
          </div>
        </div>
        <div className="lv-side">
          <div className="lv-tabs">
            {[["playbook", "Playbook"], ["cmds", "Commands"]].map(([k, n]) => <button type="button" key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{n}</button>)}
          </div>
          {tab === "playbook" ? (
            <div className="lv-play">
              {steps.map(([n, d, ok], i) => (
                <div key={n} className={ok ? "ok" : ""}><b>{ok ? "✔" : i + 1}</b><span><strong>{n}</strong><small>{d}</small></span></div>
              ))}
              <p className="lv-tip">You are on <code>{host}</code>. Logs on soc-console cover every host. Logs, processes and backdoors on a host need <code>ssh &lt;host&gt;</code> first.</p>
            </div>
          ) : (
            <div className="lv-cheat">
              {CHEATS.map(([g, items]) => (
                <div key={g}>
                  <h4>{g}</h4>
                  {items.map(([n, c]) => <button type="button" key={n + c} title={c} onClick={() => paste(c)}>{n}<code>{c.length > 44 ? c.slice(0, 42) + "…" : c}</code></button>)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

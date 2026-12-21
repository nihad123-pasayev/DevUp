import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";
import { DURATION, evaluate, makeLive, mmss, objectiveLabel, run } from "./liveEngine";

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
  const alive = st.inside || st.t < S.tIn + 8 ? !st.contained : false;
  const blocked = st.blocked.has(S.ips[st.ipIdx]);
  const iso = st.isolated.has(S.host);
  return (
    <svg className="lv-map" viewBox="0 0 520 110" role="img" aria-label="Attack map">
      <line x1="62" y1="55" x2="258" y2="55" className={alive && !blocked ? "lv-flow" : "lv-cut"} />
      <line x1="282" y1="55" x2="452" y2="55" className={alive && !blocked && !iso ? "lv-flow" : "lv-cut"} />
      <circle cx="40" cy="55" r="24" className="lv-atk" />
      <text x="40" y="59" textAnchor="middle" className="lv-ico">☠</text>
      <text x="40" y="100" textAnchor="middle" className="lv-lbl">{st.t >= 4 ? S.ips[st.ipIdx] : "unknown"}</text>
      <rect x="258" y="33" width="24" height="44" rx="4" className={blocked ? "lv-fw on" : "lv-fw"} />
      <text x="270" y="60" textAnchor="middle" className="lv-ico">{blocked ? "✕" : "▮"}</text>
      <text x="270" y="100" textAnchor="middle" className="lv-lbl">firewall</text>
      <rect x="452" y="30" width="56" height="50" rx="6" className={iso ? "lv-host iso" : st.inside ? "lv-host hit" : "lv-host"} />
      <text x="480" y="60" textAnchor="middle" className="lv-ico">{iso ? "⛔" : "🖥"}</text>
      <text x="480" y="100" textAnchor="middle" className="lv-lbl">{S.host}</text>
    </svg>
  );
}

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
      <h3>What happened</h3>
      <p className="lv-story">{res.story}</p>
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
  const sent = useRef(false);
  const logRef = useRef(null);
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

  const act = (type, target) => {
    if (st.done) return;
    setActions((a) => [...a, { t: now, type, target }]);
  };

  if (result) return (<><Result r={result} S={S} onBack={onBack} />{error && <p className="ch-error">{error}</p>}</>);

  const left = Math.max(0, DURATION - now);
  const active = !st.contained && !st.done;
  const dmgOn = st.damage > 0 && active;
  const ips = [...st.seen.ip], accts = [...st.seen.acct], hosts = [...st.seen.host];
  const label = objectiveLabel(S);
  const recent = st.alerts.slice(-3).reverse();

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
        <span className="lv-time">{mmss(left)}</span>
        <button type="button" className="lv-mute" onClick={() => { setMuted(!muted); siren.stop(); }}>{muted ? "Sound off" : "Sound on"}</button>
      </div>
      <Map S={S} st={st} />
      <div className="lv-meter" aria-label={label}>
        <span>{label}</span>
        <div><i style={{ width: `${Math.round(st.damage)}%` }} className={dmgOn ? "rise" : ""} /></div>
        <b>{Math.round(st.damage)}%</b>
      </div>
      <div className="lv-main">
        <div className="lv-feed">
          <div className="lv-alerts">
            {recent.map((a, i) => <div key={i} className={`lv-al ${a.sev.toLowerCase()}`}><time>{mmss(a.t)}</time> {a.sev}: {a.title}</div>)}
          </div>
          <div className="lv-logs" ref={logRef}>
            {st.log.slice(-120).map((l, i) => (
              <div key={i}><time>{mmss(l.t)}</time> <em>{l.source}</em> {l.msg}</div>
            ))}
          </div>
        </div>
        <div className="lv-side">
          <h4>IP addresses</h4>
          {ips.map((ip) => (
            <div className="lv-ent" key={ip}><code>{ip}</code><button type="button" disabled={st.blocked.has(ip)} onClick={() => act("block_ip", ip)}>{st.blocked.has(ip) ? "Blocked" : "Block"}</button></div>
          ))}
          <h4>Accounts</h4>
          {accts.map((a) => (
            <div className="lv-ent" key={a}><code>{a}</code><button type="button" disabled={st.disabled.has(a)} onClick={() => act("disable_account", a)}>{st.disabled.has(a) ? "Disabled" : "Disable"}</button></div>
          ))}
          <h4>Hosts</h4>
          {hosts.map((h) => (
            <div className="lv-ent host" key={h}>
              <code>{h}</code>
              <div>
                <button type="button" disabled={st.isolated.has(h)} onClick={() => act("isolate_host", h)}>{st.isolated.has(h) ? "Isolated" : "Isolate"}</button>
                <button type="button" onClick={() => act("kill_process", h)}>Kill process</button>
                <button type="button" onClick={() => act("remove_persistence", h)}>Remove backdoor</button>
                <button type="button" className="risky" onClick={() => act("restart", h)}>Restart</button>
              </div>
            </div>
          ))}
          {!ips.length && <p className="lv-wait">Waiting for the logs...</p>}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import LessonLab from "./LessonLab.jsx";
import { useT } from "../i18n/useT";
import { OPEN_DAILY, DAILY_CHANGED, loadDaily, finishChallenge, dailyChanged, openDaily, skipChallenge, loadHistory, loadPractice, loadStats } from "./dailyApi.js";
import "./DailyChallenges.css";
import AnimatedNumber from "../motion/AnimatedNumber.jsx";
import { flyCoins } from "../motion/flyCoins.js";

const LEVEL = { 1: "Easy", 2: "Medium", 3: "Hard" };

function Coin() {
  return (
    <svg className="dc-coin" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v10M9.5 9.5c0-1 1-1.5 2.5-1.5s2.5.6 2.5 1.6c0 2.2-5 1-5 3.3 0 1 1 1.6 2.5 1.6s2.5-.6 2.5-1.5" />
    </svg>
  );
}

function useDaily() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => loadDaily().then((d) => alive && d && setData(d));
    refresh();
    window.addEventListener(DAILY_CHANGED, refresh);
    return () => {
      alive = false;
      window.removeEventListener(DAILY_CHANGED, refresh);
    };
  }, []);
  return [data, setData];
}

// Card for the dashboard
export function DailyCard() {
  const { t } = useT();
  const [data] = useDaily();
  if (!data || !data.items?.length) return null;
  const done = data.items.filter((i) => i.done).length;
  const all = done === data.items.length;
  return (
    <section className={"dc-card" + (all ? " is-done" : "")}>
      <div className="dc-card-main">
        <h3>{t("Daily challenges")}</h3>
        <p>{all ? t("All done for today. Come back tomorrow!") : t("Solve 3 small coding tasks and earn XP and coins.")}</p>
        <div className="dc-dots" aria-label={done + "/" + data.items.length}>
          {data.items.map((i) => (
            <span key={i.slot} className={"dc-dot" + (i.done ? " on" : "")} />
          ))}
          <b>{done}/{data.items.length}</b>
          <span className="dc-coins"><Coin /> {data.coins_total}</span>
        </div>
      </div>
      <button type="button" className="dc-go" onClick={openDaily}>
        {all ? t("Review") : done ? t("Continue") : t("Start")}
      </button>
    </section>
  );
}

export default function DailyChallengesModal() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [active, setActive] = useState(null); // slot number
  const [reward, setReward] = useState(null);
  const [tab, setTab] = useState("today");
  const [hist, setHist] = useState(null);
  const [stats, setStats] = useState(null);
  const [practice, setPractice] = useState(null);
  const [practiceDone, setPracticeDone] = useState(false);
  const [note, setNote] = useState("");
  const winRef = useRef(null);
  const walletRef = useRef(null);

  useEffect(() => {
    if (reward && reward.coins + (reward.bonus_coins || 0) > 0) flyCoins(winRef.current, walletRef.current);
  }, [reward]);

  useEffect(() => {
    const onOpen = () => {
      setActive(null);
      setReward(null);
      setTab("today");
      setPractice(null);
      setNote("");
      setOpen(true);
      loadDaily().then((d) => d && setData(d));
    };
    window.addEventListener(OPEN_DAILY, onOpen);
    return () => window.removeEventListener(OPEN_DAILY, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      // Inside a task Escape is used by the code editor, so it only closes the list view
      if (e.key === "Escape" && !e.defaultPrevented && active === null && !practice) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, active, practice]);

  if (!open) return null;

  const items = data?.items || [];
  const item = items.find((i) => i.slot === active) || null;
  const done = items.filter((i) => i.done).length;

  function goTab(next) {
    setTab(next);
    setNote("");
    if (next === "history") loadHistory().then((h) => setHist(h || []));
    if (next === "stats") loadStats().then((x) => setStats(x));
  }

  async function onSkip(slot) {
    setNote("");
    const r = await skipChallenge(slot);
    if (!r) return setNote(t("Could not skip. Please try again."));
    if (!r.ok) {
      if (r.reason === "no_coins") return setNote(t("Not enough coins to skip."));
      if (r.reason === "no_other") return setNote(t("No other task of this level is available right now."));
      return setNote(t("Could not skip. Please try again."));
    }
    const d = await loadDaily();
    if (d) setData(d);
    dailyChanged();
  }

  async function openPractice(id) {
    setNote("");
    const p = await loadPractice(id);
    if (!p) return setNote(t("Could not open this task."));
    setPracticeDone(false);
    setPractice(p);
  }

  async function onComplete() {
    if (!item || item.done) return;
    const r = await finishChallenge(item.slot);
    if (!r || !r.ok) return;
    setReward(r);
    setData((d) => ({
      ...d,
      items: d.items.map((i) => (i.slot === item.slot ? { ...i, done: true } : i)),
      bonus_done: d.bonus_done || r.bonus,
      coins_total: d.coins_total + r.coins + r.bonus_coins,
    }));
    dailyChanged();
  }

  return createPortal(
    <div className="dc-bg" onMouseDown={() => setOpen(false)}>
      <div className={"dc-box " + (item || practice ? "is-lab" : "is-list")} role="dialog" aria-modal="true" aria-label={t("Daily challenges")} onMouseDown={(e) => e.stopPropagation()}>
        <header className="dc-head">
          {item || practice ? (
            <button type="button" className="dc-back" onClick={() => { setActive(null); setReward(null); setPractice(null); }}>
              ← {t("Back")}
            </button>
          ) : (
            <h2>{t("Daily challenges")}</h2>
          )}
          <span className="dc-meta" ref={walletRef}>
            <b>{done}/{items.length}</b> {t("done")} · <Coin /> {data ? <AnimatedNumber key="wallet" value={data.coins_total} delay={900} /> : 0}
          </span>
          <button type="button" className="dc-x" onClick={() => setOpen(false)} aria-label={t("Close")}>×</button>
        </header>

        <div className="dc-body">
          {!data && <p className="dc-empty">{t("Loading...")}</p>}
          {data && !items.length && <p className="dc-empty">{t("No challenges are ready yet. Check back soon.")}</p>}

          {!item && !practice && (
            <div className="dc-tabs" role="tablist">
              {[["today", "Today"], ["history", "History"], ["stats", "Stats"]].map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={"dc-tab" + (tab === id ? " on" : "")} onClick={() => goTab(id)}>
                  {t(label)}
                </button>
              ))}
            </div>
          )}
          {note && !item && <p className="dc-note" role="alert">{note}</p>}

          {!item && !practice && tab === "today" && items.length > 0 && (
            <>
              <p className="dc-sub">{t("New tasks every day. Missed a day? No problem, nothing is lost.")}</p>
              <div className="dc-list">
                {items.map((i) => (
                  <div key={i.slot} className="dc-row">
                    <button type="button" className={"dc-item" + (i.done ? " is-done" : "")} onClick={() => { setReward(null); setActive(i.slot); }}>
                      <span className={"dc-lvl l" + i.difficulty}>{t(LEVEL[i.difficulty])}</span>
                      <strong>{t(i.title)}</strong>
                      <span className="dc-rw">+{i.xp} XP · +{i.coins} <Coin /></span>
                      <span className="dc-state">{i.done ? "✓ " + t("Done") : t("Open")}</span>
                    </button>
                    {!i.done && (
                      <button type="button" className="dc-skip" onClick={() => onSkip(i.slot)} title={t("Skip this task and get another one of the same level")}>
                        {(data?.skips_today ?? 0) === 0
                          ? t("Skip (free)")
                          : <>{t("Skip")} · {data?.skip_cost ?? 10} <Coin /></>}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <p className={"dc-bonus" + (data?.bonus_done ? " on" : "")}>
                {data?.bonus_done
                  ? t("Bonus earned: +{xp} XP, +{coins} coins", { xp: data.bonus_xp, coins: data.bonus_coins })
                  : t("Finish all 3 for a bonus: +{xp} XP, +{coins} coins", { xp: data?.bonus_xp ?? 20, coins: data?.bonus_coins ?? 10 })}
              </p>
            </>
          )}

          {!item && !practice && tab === "history" && (
            <>
              {!hist && <p className="dc-empty">{t("Loading...")}</p>}
              {hist && !hist.length && <p className="dc-empty">{t("No past challenges yet.")}</p>}
              {hist && hist.length > 0 && (
                <div className="dc-list">
                  {hist.map((h, idx) => (
                    <div key={h.day + ":" + h.slot}>
                      {(idx === 0 || hist[idx - 1].day !== h.day) && <h4 className="dc-day">{h.day}</h4>}
                      <button type="button" className={"dc-item dc-hist" + (h.done ? " is-done" : "")} onClick={() => openPractice(h.id)}>
                        <span className={"dc-lvl l" + h.difficulty}>{t(LEVEL[h.difficulty])}</span>
                        <strong>{t(h.title)}{h.topic ? <small className="dc-topic"> · {h.topic}</small> : null}</strong>
                        <span className="dc-state">{h.done ? "✓ " + t("Solved") : t("Missed")}</span>
                        <span className="dc-state">{t("Practice")}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {!item && !practice && tab === "stats" && (
            <>
              {!stats && <p className="dc-empty">{t("Loading...")}</p>}
              {stats && (
                <div className="dc-stats">
                  <div className="dc-kpis">
                    <div><b>{stats.done}</b><span>{t("Tasks done")}</span></div>
                    <div><b>{stats.assigned ? Math.round((stats.done / stats.assigned) * 100) : 0}%</b><span>{t("Completion")}</span></div>
                    <div><b>{stats.skips}</b><span>{t("Skipped")}</span></div>
                  </div>
                  {stats.by_level?.length > 0 && (
                    <>
                      <h4 className="dc-day">{t("By level")}</h4>
                      {stats.by_level.map((l) => (
                        <div key={l.difficulty} className="dc-bar">
                          <span className={"dc-lvl l" + l.difficulty}>{t(LEVEL[l.difficulty])}</span>
                          <i><u style={{ width: (l.assigned ? (l.done / l.assigned) * 100 : 0) + "%" }} /></i>
                          <em>{l.done}/{l.assigned}</em>
                        </div>
                      ))}
                    </>
                  )}
                  {stats.topics?.length > 0 && (
                    <>
                      <h4 className="dc-day">{t("By topic")}</h4>
                      {stats.topics.map((x) => (
                        <div key={x.field + ":" + x.topic} className="dc-bar">
                          <span className="dc-tname">{x.topic} <small>{x.field}</small></span>
                          <i><u style={{ width: (x.assigned ? (x.done / x.assigned) * 100 : 0) + "%" }} /></i>
                          <em>{x.done}/{x.assigned}</em>
                        </div>
                      ))}
                    </>
                  )}
                  {!stats.assigned && <p className="dc-empty">{t("No past challenges yet.")}</p>}
                </div>
              )}
            </>
          )}

          {practice && (
            <>
              <div className="dc-win" role="status">
                <b>{practiceDone ? t("Practice complete!") : t("Practice")}</b>
                <span>{t("Practice only: no XP or coins.")}</span>
              </div>
              <LessonLab
                key={"p" + practice.id}
                noSolution
                data={{ steps: [practice.step] }}
                done={false}
                saveKey={"dcp:" + practice.id}
                onComplete={() => setPracticeDone(true)}
              />
            </>
          )}

          {item && (
            <>
              {(reward || item.done) && (
                <div className="dc-win" role="status" ref={winRef}>
                  <b>{t("Challenge complete!")}</b>
                  {reward && (
                    <span>
                      +{reward.xp} XP · +{reward.coins} <Coin />
                      {reward.bonus ? " · " + t("Bonus for all 3: +{xp} XP, +{coins} coins", { xp: reward.bonus_xp, coins: reward.bonus_coins }) : ""}
                    </span>
                  )}
                </div>
              )}
              <LessonLab
                key={item.id}
                noSolution
                data={{ steps: [item.step] }}
                done={item.done}
                saveKey={"dc2:" + item.id}
                onComplete={onComplete}
              />
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import LessonLab from "./LessonLab.jsx";
import { useT } from "../i18n/useT";
import { OPEN_DAILY, DAILY_CHANGED, loadDaily, finishChallenge, dailyChanged, openDaily } from "./dailyApi.js";
import "./DailyChallenges.css";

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

  useEffect(() => {
    const onOpen = () => {
      setActive(null);
      setReward(null);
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
      if (e.key === "Escape" && !e.defaultPrevented && active === null) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, active]);

  if (!open) return null;

  const items = data?.items || [];
  const item = items.find((i) => i.slot === active) || null;
  const done = items.filter((i) => i.done).length;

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
      <div className={"dc-box " + (item ? "is-lab" : "is-list")} role="dialog" aria-modal="true" aria-label={t("Daily challenges")} onMouseDown={(e) => e.stopPropagation()}>
        <header className="dc-head">
          {item ? (
            <button type="button" className="dc-back" onClick={() => { setActive(null); setReward(null); }}>
              ← {t("Back")}
            </button>
          ) : (
            <h2>{t("Daily challenges")}</h2>
          )}
          <span className="dc-meta">
            <b>{done}/{items.length}</b> {t("done")} · <Coin /> {data?.coins_total ?? 0}
          </span>
          <button type="button" className="dc-x" onClick={() => setOpen(false)} aria-label={t("Close")}>×</button>
        </header>

        <div className="dc-body">
          {!data && <p className="dc-empty">{t("Loading...")}</p>}
          {data && !items.length && <p className="dc-empty">{t("No challenges are ready yet. Check back soon.")}</p>}

          {!item && items.length > 0 && (
            <>
              <p className="dc-sub">{t("New tasks every day. Missed a day? No problem, nothing is lost.")}</p>
              <div className="dc-list">
                {items.map((i) => (
                  <button type="button" key={i.slot} className={"dc-item" + (i.done ? " is-done" : "")} onClick={() => { setReward(null); setActive(i.slot); }}>
                    <span className={"dc-lvl l" + i.difficulty}>{t(LEVEL[i.difficulty])}</span>
                    <strong>{t(i.title)}</strong>
                    <span className="dc-rw">+{i.xp} XP · +{i.coins} <Coin /></span>
                    <span className="dc-state">{i.done ? "✓ " + t("Done") : t("Open")}</span>
                  </button>
                ))}
              </div>
              <p className={"dc-bonus" + (data?.bonus_done ? " on" : "")}>
                {data?.bonus_done
                  ? t("Bonus earned: +{xp} XP, +{coins} coins", { xp: data.bonus_xp, coins: data.bonus_coins })
                  : t("Finish all 3 for a bonus: +{xp} XP, +{coins} coins", { xp: data?.bonus_xp ?? 20, coins: data?.bonus_coins ?? 10 })}
              </p>
            </>
          )}

          {item && (
            <>
              {(reward || item.done) && (
                <div className="dc-win" role="status">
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

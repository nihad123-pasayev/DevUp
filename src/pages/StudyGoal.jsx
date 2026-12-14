import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseclient.js";
import { roadmapStats } from "../progress.js";
import { useT } from "../i18n/useT";
import "./StudyGoal.css";

const DAY = 86400000;
// local calendar date, "YYYY-MM-DD"
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
// days from `from` up to (not including) `to`, without the weekly rest days (0 = Sunday)
function studyDays(from, to, rest) {
  let n = 0;
  for (const d = new Date(from + "T12:00"); iso(d) < to; d.setDate(d.getDate() + 1)) {
    if (!rest.includes(d.getDay())) n++;
  }
  return n;
}
const nameOf = (r) => (r.track ? `${r.field} (${r.track})` : r.field);
const MAX_GOALS = 3; // bazadakı trigger də bunu yoxlayır

const Flag = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 21V4m0 1c5-3 8 3 14 0v9c-6 3-9-3-14 0" />
  </svg>
);

// bir hədəf kartı; goal=null olanda yeni hədəf əlavə edən kartdır
function GoalCard({ goal, roadmaps, progress, rest, today, tomorrow, onSave, onRemove, active }) {
  const { t } = useT();
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const rm = goal && roadmaps.find((r) => r.id === goal.roadmap_id);
  const show = !edit && rm;

  function open() {
    setPick(rm?.id || roadmaps[0].id);
    setDate(goal?.target_date > today ? goal.target_date : "");
    setErr("");
    setEdit(true);
  }

  async function save(e) {
    e.preventDefault();
    const target = roadmaps.find((r) => r.id === pick);
    if (!target || !date || date <= today) return;
    setBusy(true);
    const ok = await onSave(goal, {
      roadmap_id: pick,
      target_date: date,
      start_date: today,
      start_done: roadmapStats(target, progress).done,
    });
    setBusy(false);
    if (!ok) return setErr("studygoal.failed");
    setEdit(false);
  }

  async function remove() {
    setBusy(true);
    const ok = await onRemove(goal);
    setBusy(false);
    if (!ok) return setErr("studygoal.failed");
    setEdit(false);
  }

  let body;
  if (show) {
    const { done, total } = roadmapStats(rm, progress);
    const left = Math.max(0, total - done);
    const daysLeft = days(today, goal.target_date);
    // the plan is spread over study days only, so a rest day never puts you behind
    const studyLeft = studyDays(today, goal.target_date, rest);
    const span = Math.max(1, studyDays(goal.start_date, goal.target_date, rest));
    const passed = Math.min(span, studyDays(goal.start_date, today, rest));
    const expected = goal.start_done + Math.floor(((total - goal.start_done) * passed) / span);
    const behind = expected - done;
    const late = left > 0 && (daysLeft <= 0 || behind > 0);
    const percent = total ? Math.round((done / total) * 100) : 0;
    const planned = total ? Math.min(100, Math.round((Math.max(expected, 0) / total) * 100)) : 0;
    const status = !left
      ? t("studygoal.finished")
      : daysLeft <= 0
        ? t("studygoal.overdue", { n: left })
        : behind > 0
          ? t("studygoal.behind", { n: behind })
          : t("studygoal.on_track");
    // lessons a week; in the last week it is simply what is left
    const pace = studyLeft > 0 ? Math.min(left, Math.ceil((left * (7 - rest.length)) / studyLeft)) : left;
    body = (
      <div className={"sg-goal" + (late ? " is-late" : "")}>
        <div
          className="sg-ring"
          style={{ "--p": percent }}
          role="img"
          aria-label={`${percent}%`}
        >
          <b>{percent}%</b>
        </div>
        <div className="sg-main">
          <div className="sg-head">
            <div>
              <small>{t("studygoal.label")}</small>
              <h3>{nameOf(rm)}</h3>
              <span className="sg-date">
                <Flag />
                {new Date(goal.target_date + "T00:00").toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
            <em className="sg-status">{status}</em>
          </div>
          <div className="sg-track">
            <i style={{ width: `${percent}%` }} />
            {left > 0 && daysLeft > 0 && <u style={{ left: `${planned}%` }} title={t("studygoal.plan_mark")} />}
          </div>
          <div className="sg-foot">
            <div className="sg-stats">
              <span>
                <b>{studyLeft}</b>
                {t("studygoal.study_days_left")}
              </span>
              <span>
                <b>{pace}</b>
                {t("studygoal.per_week")}
              </span>
              <span>
                <b>{left}</b>
                {t("studygoal.lessons_left")}
              </span>
            </div>
            <button type="button" className="sg-btn" onClick={open}>
              {t("studygoal.change")}
            </button>
          </div>
        </div>
      </div>
    );
  } else if (edit) {
    body = (
      <form className="sg-form" onSubmit={save}>
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t("studygoal.roadmap")}>
          {roadmaps.map((r) => (
            <option key={r.id} value={r.id}>
              {nameOf(r)}
            </option>
          ))}
        </select>
        <input
          type="date"
          required
          min={tomorrow}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label={t("studygoal.date")}
        />
        <button className="sg-btn is-primary" disabled={busy}>
          {t("studygoal.save")}
        </button>
        <button type="button" className="sg-btn" onClick={() => setEdit(false)}>
          {t("studygoal.cancel")}
        </button>
        {goal && (
          <button type="button" className="sg-btn is-danger" onClick={remove} disabled={busy}>
            {t("studygoal.remove")}
          </button>
        )}
      </form>
    );
  } else {
    body = (
      <>
        <div className="sg-badge">
          <Flag />
        </div>
        <div className="sg-info">
          <b>{t("studygoal.title")}</b>
          <span>{t("studygoal.intro")}</span>
        </div>
        <button type="button" className="sg-btn is-primary" onClick={open}>
          {t("studygoal.set")}
        </button>
      </>
    );
  }

  return (
    <section className={"sg-card sg-slide" + (active ? " active" : "")} aria-hidden={!active} inert={!active}>
      {body}
      {err && <p className="sg-err" role="alert">{t(err)}</p>}
    </section>
  );
}

export default function StudyGoal({ userId, roadmaps, progress }) {
  const { t } = useT();
  const [today] = useState(() => iso(new Date()));
  const [tomorrow] = useState(() => iso(new Date(Date.now() + DAY)));
  const [goals, setGoals] = useState(undefined); // undefined = loading
  const [rest, setRest] = useState([]);
  const [index, setIndex] = useState(0);
  const [dx, setDx] = useState(0);
  const viewport = useRef(null);
  const drag = useRef({ id: null, x0: 0, y0: 0, active: false });

  useEffect(() => {
    supabase.rpc("get_my_streak").then(({ data }) => setRest(data?.days || []));
  }, [userId]);

  useEffect(() => {
    let off = false;
    supabase
      .from("study_goals")
      .select("*")
      .eq("user_id", userId)
      .order("target_date")
      .then(({ data, error }) => {
        if (!off && !error) setGoals(data || []);
      });
    return () => {
      off = true;
    };
  }, [userId]);

  if (goals === undefined || !roadmaps.length) return null;

  const mine = goals.filter((g) => roadmaps.some((r) => r.id === g.roadmap_id));
  const free = roadmaps.filter((r) => !goals.some((g) => g.roadmap_id === r.id));
  const canAdd = free.length > 0 && goals.length < MAX_GOALS;
  const slides = [...mine, ...(canAdd ? [null] : [])];
  const count = slides.length;
  const idx = Math.max(0, Math.min(index, count - 1));
  const go = (i) => setIndex(Math.max(0, Math.min(count - 1, i)));

  async function save(old, values) {
    const row = { user_id: userId, ...values };
    const { error } = await supabase.from("study_goals").upsert(row, { onConflict: "user_id,roadmap_id" });
    if (error) return false;
    // sahə dəyişibsə köhnə hədəf silinir
    if (old && old.roadmap_id !== row.roadmap_id) {
      await supabase.from("study_goals").delete().eq("user_id", userId).eq("roadmap_id", old.roadmap_id);
    }
    setGoals((list) =>
      [...list.filter((g) => g.roadmap_id !== row.roadmap_id && g.roadmap_id !== old?.roadmap_id), row].sort((a, b) =>
        a.target_date.localeCompare(b.target_date),
      ),
    );
    return true;
  }

  async function remove(goal) {
    const { error } = await supabase
      .from("study_goals")
      .delete()
      .eq("user_id", userId)
      .eq("roadmap_id", goal.roadmap_id);
    if (error) return false;
    setGoals((list) => list.filter((g) => g.roadmap_id !== goal.roadmap_id));
    return true;
  }

  // barmaqla və ya siçanla sürüşdürmə
  const onDown = (e) => {
    if (count < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.target.closest("button, input, select")) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, active: false };
  };
  const onMove = (e) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    const mx = e.clientX - d.x0;
    if (!d.active) {
      if (Math.abs(mx) < 8 || Math.abs(mx) < Math.abs(e.clientY - d.y0)) return;
      d.active = true;
      viewport.current.setPointerCapture?.(e.pointerId);
    }
    const edge = (idx === 0 && mx > 0) || (idx === count - 1 && mx < 0);
    setDx(edge ? mx * 0.3 : mx);
  };
  const onUp = (e) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    const mx = e.clientX - d.x0;
    if (d.active && e.type === "pointerup" && Math.abs(mx) > 60) go(idx + (mx < 0 ? 1 : -1));
    drag.current = { id: null, x0: 0, y0: 0, active: false };
    setDx(0);
  };

  return (
    <div className="sg-carousel">
      <div
        className={"cont-viewport sg-viewport" + (dx ? " dragging" : "")}
        ref={viewport}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div
          className="cont-track"
          style={{ transform: `translateX(calc(${idx} * (-100% - var(--cont-gap)) + ${dx}px))` }}
        >
          {slides.map((g, i) => (
            <GoalCard
              key={g ? g.roadmap_id : "new"}
              goal={g}
              roadmaps={roadmaps.filter((r) => r.id === g?.roadmap_id || free.includes(r))}
              progress={progress}
              rest={rest}
              today={today}
              tomorrow={tomorrow}
              onSave={save}
              onRemove={remove}
              active={i === idx}
            />
          ))}
        </div>
      </div>

      {count > 1 && (
        <div className="cont-nav">
          <button type="button" className="cont-arrow" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label={t("Previous goal")}>
            <svg viewBox="0 0 24 24">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <div className="cont-dots">
            {slides.map((g, i) => (
              <button
                key={g ? g.roadmap_id : "new"}
                type="button"
                className={"cont-dot" + (i === idx ? " on" : "")}
                onClick={() => go(i)}
                aria-label={`${t("studygoal.label")} ${i + 1}`}
              />
            ))}
          </div>
          <button type="button" className="cont-arrow" onClick={() => go(idx + 1)} disabled={idx === count - 1} aria-label={t("Next goal")}>
            <svg viewBox="0 0 24 24">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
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

const Flag = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 21V4m0 1c5-3 8 3 14 0v9c-6 3-9-3-14 0" />
  </svg>
);

export default function StudyGoal({ userId, roadmaps, progress }) {
  const { t } = useT();
  const [today] = useState(() => iso(new Date()));
  const [tomorrow] = useState(() => iso(new Date(Date.now() + DAY)));
  const [goal, setGoal] = useState(undefined); // undefined = loading
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [rest, setRest] = useState([]);

  useEffect(() => {
    supabase.rpc("get_my_streak").then(({ data }) => setRest(data?.days || []));
  }, [userId]);

  useEffect(() => {
    let off = false;
    supabase
      .from("study_goals")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!off && !error) setGoal(data);
      });
    return () => {
      off = true;
    };
  }, [userId]);

  if (goal === undefined || !roadmaps.length) return null;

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
    const row = {
      user_id: userId,
      roadmap_id: pick,
      target_date: date,
      start_date: today,
      start_done: roadmapStats(target, progress).done,
    };
    const { error } = await supabase.from("study_goals").upsert(row);
    setBusy(false);
    if (error) return setErr("studygoal.failed");
    setGoal(row);
    setEdit(false);
  }

  async function remove() {
    setBusy(true);
    const { error } = await supabase.from("study_goals").delete().eq("user_id", userId);
    setBusy(false);
    if (error) return setErr("studygoal.failed");
    setGoal(null);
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
    <section className="sg-card">
      {body}
      {err && <p className="sg-err" role="alert">{t(err)}</p>}
    </section>
  );
}

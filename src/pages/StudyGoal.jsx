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
const nameOf = (r) => (r.track ? `${r.field} (${r.track})` : r.field);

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
    const span = Math.max(1, days(goal.start_date, goal.target_date));
    const passed = Math.min(span, Math.max(0, days(goal.start_date, today)));
    const expected = goal.start_done + Math.floor(((total - goal.start_done) * passed) / span);
    const behind = expected - done;
    let text;
    let tone = "";
    if (!left) [text, tone] = [t("studygoal.finished"), "is-good"];
    else if (daysLeft <= 0) [text, tone] = [t("studygoal.overdue", { n: left }), "is-late"];
    else {
      text =
        daysLeft < 7
          ? t("studygoal.final_days", { n: left, days: daysLeft })
          : t("studygoal.pace", { n: Math.ceil((left * 7) / daysLeft), days: daysLeft });
    }
    const status =
      left && daysLeft > 0
        ? behind > 0
          ? [t("studygoal.behind", { n: behind }), "is-late"]
          : [t("studygoal.on_track"), "is-good"]
        : null;
    body = (
      <>
        <div className="sg-info">
          <b>
            {nameOf(rm)} ·{" "}
            {new Date(goal.target_date + "T00:00").toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </b>
          <span className={tone}>{text}</span>
          {status && <em className={status[1]}>{status[0]}</em>}
        </div>
        <button type="button" className="sg-btn" onClick={open}>
          {t("studygoal.change")}
        </button>
      </>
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

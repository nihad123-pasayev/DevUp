import { useEffect, useState } from "react";
import { isRestDay, loadRestRows, workingMs } from "../streak/restCalendar.js";

function span(ms) {
  const s = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400);
  const two = (n) => String(n).padStart(2, "0");
  return `${d ? `${d}d ` : ""}${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

const when = (iso) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

// Live deadline timer of a task mail
export default function Countdown({ mail, full }) {
  const [now, setNow] = useState(() => Date.now());
  const [rest, setRest] = useState(null);
  useEffect(() => {
    loadRestRows().then(setRest);
  }, []);
  useEffect(() => {
    if (mail.solved_at) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mail.solved_at]);

  // an urgent task has no due time until its mail is opened
  if (!mail.due_at && !mail.solved_at) return <span className="os-timer is-soon">Urgent · not opened · 30 min</span>;
  const due = new Date(mail.due_at).getTime();
  if (mail.solved_at) {
    const late = new Date(mail.solved_at).getTime() > due;
    return <span className={`os-timer ${late ? "is-late" : "is-done"}`}>{late ? "Solved late" : "Solved on time"}</span>;
  }
  // the timer stands still on rest days
  const left = due < now || !rest ? due - now : workingMs(now, due, rest);
  const paused = !!rest && left > 0 && isRestDay(new Date(now), rest);
  const tone = left < 0 ? "is-late" : left < 3 * 3600000 ? "is-soon" : "";
  return (
    <span className={`os-timer ${tone}`}>
      {paused && "Paused · rest day · "}
      {left < 0 ? `Overdue ${span(left)}` : `${span(left)} left`}
      {full && ` · due ${when(mail.due_at)}`}
    </span>
  );
}

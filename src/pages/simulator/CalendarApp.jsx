import { useState } from "react";
import Countdown from "./Countdown";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const key = (d) => d.toDateString();

// Recurring team meetings on work days
const meetings = (d) => {
  const day = d.getDay();
  if (day === 0 || day === 6) return [];
  const list = [{ at: "10:00", title: "Daily stand-up", app: "chat" }];
  if (day === 5) list.push({ at: "16:00", title: "Weekly review", app: "career" });
  return list;
};

export default function CalendarApp({ box, onOpenTask, onOpen }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [picked, setPicked] = useState(() => new Date());
  const tasks = (box.mails || []).filter((m) => m.task);
  const due = (d) => tasks.filter((m) => key(new Date(m.due_at)) === key(d));

  const first = (month.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - first + i));
  const move = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const today = key(new Date());

  return (
    <div className="cal">
      <div className="cal-main">
        <div className="cal-head">
          <button type="button" aria-label="Previous month" onClick={() => move(-1)}>&#8249;</button>
          <b>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b>
          <button type="button" aria-label="Next month" onClick={() => move(1)}>&#8250;</button>
        </div>
        <div className="cal-grid">
          {DAYS.map((d) => <small key={d}>{d}</small>)}
          {cells.map((d) => (
            <button
              type="button"
              key={key(d)}
              className={`${d.getMonth() !== month.getMonth() ? "is-out" : ""}${key(d) === today ? " is-today" : ""}${key(d) === key(picked) ? " is-on" : ""}`}
              onClick={() => setPicked(d)}
            >
              {d.getDate()}
              <span>
                {due(d).map((m) => (
                  <i key={m.id} className={m.solved_at ? "is-done" : new Date(m.due_at) < new Date() ? "is-late" : ""} />
                ))}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="cal-day">
        <h3>{picked.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</h3>
        {meetings(picked).map((m) => (
          <button type="button" key={m.title} className="ap-card" onClick={() => onOpen(m.app)}>
            <b>{m.at} {m.title}</b>
            <small>Meeting</small>
          </button>
        ))}
        {due(picked).map((m) => (
          <button type="button" key={m.id} className="ap-card" onClick={() => onOpenTask(m.id)}>
            <b>{m.task.title}</b>
            <Countdown mail={m} full />
          </button>
        ))}
        {!meetings(picked).length && !due(picked).length && <p className="os-empty">Nothing planned.</p>}
      </div>
    </div>
  );
}

import Shell from "../sims/Shell";
import Countdown from "./Countdown";
import { CATEGORIES, LEVELS } from "./mailData";

const TERMINAL = { host: "devup", user: "student" };

const tasksOf = (mails) => (mails || []).filter((m) => m.task).sort((a, b) => Number(!!a.solved_at) - Number(!!b.solved_at));
const waiting = (box) => box.error || (box.mails ? "No tasks yet. Your manager will send one to your inbox." : "Loading...");

export function Tasks({ box, onOpenTask }) {
  const tasks = tasksOf(box.mails);
  if (!tasks.length) return <p className="os-empty">{waiting(box)}</p>;
  return (
    <div className="os-tasklist">
      {tasks.map((m) => (
        <button type="button" key={m.id} onClick={() => onOpenTask(m.id)}>
          <span className={`os-status${m.solved_at ? " is-done" : ""}`}>{m.solved_at ? "Solved" : "Open"}</span>
          <span>
            <b>{m.task.title}</b>
            <small>From {m.from_name} &middot; {CATEGORIES[m.task.category]} &middot; {LEVELS[m.task.difficulty]}</small>
          </span>
          <Countdown mail={m} />
        </button>
      ))}
    </div>
  );
}

export function Terminal({ shell, setShell }) {
  return <Shell step={TERMINAL} value={shell} onChange={setShell} />;
}

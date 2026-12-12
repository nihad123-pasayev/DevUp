import { useState } from "react";
import { supabase } from "../../supabaseclient";
import LessonLab from "../LessonLab";
import Shell from "../sims/Shell";
import { SIM_FIELDS, unitLabel } from "./simFields";
import { CATEGORIES, LEVELS, dueLabel } from "./mailData";

const TERMINAL = { host: "devup", user: "student" };

const tasksOf = (mails) => (mails || []).filter((m) => m.task).sort((a, b) => Number(!!a.solved_at) - Number(!!b.solved_at));
const waiting = (box) => box.error || (box.mails ? "No tasks yet. Your manager will send one to your inbox." : "Loading...");

export function Tasks({ box, onOpenTask }) {
  const [now] = useState(() => Date.now());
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
          <small className="os-due">{dueLabel(m, now)}</small>
        </button>
      ))}
    </div>
  );
}

export function Editor({ box, taskId, onPick }) {
  const tasks = tasksOf(box.mails);
  const task = tasks.find((m) => m.id === taskId) || tasks[0];
  const [error, setError] = useState("");
  if (!task) return <p className="os-empty">{waiting(box)}</p>;

  // Every check passed: report the task, the mails are written on the server
  const complete = async () => {
    const { error: e } = await supabase.rpc("sim_complete", { p_id: task.id });
    setError(e ? "Solved, but the report could not be sent. Run the check again." : "");
    await box.reload();
  };

  return (
    <div className="os-editor">
      <div className="os-editor-bar">
        <select aria-label="Task" value={task.id} onChange={(e) => onPick(e.target.value)}>
          {tasks.map((m) => (
            <option key={m.id} value={m.id}>
              {m.solved_at ? "[Solved] " : ""}
              {m.task.title}
            </option>
          ))}
        </select>
        <span>Requested by {task.from_name}, {task.task.role}. The full request is in your Mail.</span>
      </div>
      {task.solved_at && <p className="os-solved" role="status">Task solved. Your report was sent to {task.from_name}.</p>}
      {error && <p className="os-solved is-error" role="alert">{error}</p>}
      <LessonLab key={task.id} noSolution data={{ steps: [task.task.step] }} done={!!task.solved_at} saveKey={`sim:${task.id}`} onComplete={complete} />
    </div>
  );
}

export function Settings({ profile, onChanged }) {
  const [company, setCompany] = useState(profile.company);
  const [field, setField] = useState(profile.field);
  const [msg, setMsg] = useState("");
  const units = (f) => profile.units?.[f] ?? 0;

  const save = async (e) => {
    e.preventDefault();
    const { error } = await supabase.rpc("sim_update", { p_company: company, p_field: field });
    setMsg(error ? error.message : "Saved.");
    if (!error) onChanged();
  };

  return (
    <form className="os-form" onSubmit={save}>
      <label>
        Company name
        <input value={company} maxLength={40} onChange={(e) => setCompany(e.target.value)} />
      </label>
      <label>
        Field
        <select value={field} onChange={(e) => setField(e.target.value)}>
          {SIM_FIELDS.map((f) => (
            <option key={f} value={f} disabled={units(f) < profile.required}>
              {f}
              {units(f) < profile.required ? ` - ${unitLabel(units(f), profile.required)}` : ""}
            </option>
          ))}
        </select>
      </label>
      <button type="submit">Save</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}

export function Terminal({ shell, setShell }) {
  return <Shell step={TERMINAL} value={shell} onChange={setShell} />;
}

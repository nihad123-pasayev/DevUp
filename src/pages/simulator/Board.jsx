import { useState } from "react";
import { supabase } from "../../supabaseclient";
import Countdown from "./Countdown";
import { boardColumn, readWork, projectKey, stamp } from "./project";
import { LEVELS } from "./mailData";

const COLUMNS = [["todo", "To do"], ["doing", "In progress"], ["review", "In review"], ["done", "Done"]];

const monday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

export default function Board({ box, onOpenTask }) {
  const [moved, setMoved] = useState({});
  const start = monday();
  // this week's sprint: tasks sent since Monday, plus older ones still open
  const tasks = (box.mails || []).filter((m) => m.task && (!m.solved_at || new Date(m.created_at) >= start));
  const columnOf = (m) => moved[m.id] || boardColumn(m);
  const done = tasks.filter((m) => m.solved_at).length;

  // only To do <-> In progress is moved by hand; the other two follow the work
  const move = async (task, column) => {
    if (!task || task.solved_at || !["todo", "doing"].includes(column) || columnOf(task) === "review") return;
    setMoved((s) => ({ ...s, [task.id]: column }));
    const data = { ...readWork(task), board: column, at: stamp() };
    try {
      localStorage.setItem(projectKey(task.id), JSON.stringify(data));
    } catch {
      /* storage blocked */
    }
    await supabase.rpc("sim_work_save", { p_mail: task.id, p_data: data });
  };

  return (
    <div className="bd">
      <div className="bd-head">
        <b>Sprint: week of {start.toLocaleDateString("en-US", { month: "long", day: "numeric" })}</b>
        <span>{done}/{tasks.length} done</span>
        <progress value={done} max={tasks.length || 1} />
      </div>
      <div className="bd-cols">
        {COLUMNS.map(([id, label]) => {
          const list = tasks.filter((m) => columnOf(m) === id);
          return (
            <div
              className="bd-col"
              key={id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => move(tasks.find((m) => m.id === e.dataTransfer.getData("text/plain")), id)}
            >
              <div className="bd-title">{label} <span>{list.length}</span></div>
              {list.map((m) => (
                <div className="bd-card" key={m.id} draggable={id === "todo" || id === "doing"} onDragStart={(e) => e.dataTransfer.setData("text/plain", m.id)}>
                  <button type="button" onClick={() => onOpenTask(m.id)}>{m.task.title}</button>
                  <small>{LEVELS[m.task.difficulty]}</small>
                  <Countdown mail={m} />
                  {id === "todo" && <button type="button" className="bd-move" onClick={() => move(m, "doing")}>Start &#8594;</button>}
                  {id === "doing" && <button type="button" className="bd-move" onClick={() => move(m, "todo")}>&#8592; To do</button>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

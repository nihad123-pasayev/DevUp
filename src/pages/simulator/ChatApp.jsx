import { useEffect, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";
import { askManager } from "./ai";

function Thread({ task }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const end = useRef(null);

  useEffect(() => {
    let alive = true;
    supabase.rpc("sim_chat_list", { p_mail: task.id }).then(({ data }) => alive && setList(data || []));
    return () => {
      alive = false;
    };
  }, [task.id]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [list, busy, pending]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    setPending(body);
    setText("");
    const r = await askManager({ mode: "chat", id: task.id, text: body });
    setPending("");
    if (r.error) {
      setError(r.error);
      setText((now) => now || body); // give the message back so it can be sent again
    } else {
      setList((l) => [...(l || []), { id: `m${l?.length}`, mine: true, body }, { id: `r${l?.length}`, mine: false, body: r.reply }]);
    }
    setBusy(false);
  };

  return (
    <div className="ch-thread">
      <div className="ch-head">
        <b>{task.from_name}</b>
        <small>{task.task.title}</small>
      </div>
      <div className="ch-list">
        {list?.length === 0 && !pending && <p className="os-empty">Ask your manager anything about this task.</p>}
        {list?.map((m) => (
          <p key={m.id} className={m.mine ? "is-mine" : ""}>{m.body}</p>
        ))}
        {pending && <p className="is-mine">{pending}</p>}
        {busy && <p className="ch-typing">{task.from_name} is typing...</p>}
        <div ref={end} />
      </div>
      {error && <p className="ch-error" role="alert">{error}</p>}
      <form className="ch-form" onSubmit={send}>
        <input value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} placeholder="Write a message" aria-label="Message" />
        <button type="submit" disabled={busy || !text.trim()}>Send</button>
      </form>
    </div>
  );
}

export default function ChatApp({ box, taskId, onPick }) {
  const tasks = (box.mails || []).filter((m) => m.task).sort((a, b) => Number(!!a.solved_at) - Number(!!b.solved_at));
  const task = tasks.find((m) => m.id === taskId) || tasks[0];
  if (!task) return <p className="os-empty">You can chat with a manager once you have a task.</p>;
  return (
    <div className="ch">
      <div className="ch-side">
        {tasks.map((m) => (
          <button type="button" key={m.id} className={m.id === task.id ? "is-on" : ""} onClick={() => onPick(m.id)}>
            <b>{m.from_name}</b>
            <small>{m.task.title}</small>
          </button>
        ))}
      </div>
      <Thread key={task.id} task={task} />
    </div>
  );
}

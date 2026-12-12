import { useState } from "react";
import { supabase } from "../../supabaseclient";
import Shell from "../sims/Shell";
import { SIM_FIELDS, unitLabel } from "./simFields";

const TERMINAL = { host: "devup", user: "student" };

function Mail({ profile, name }) {
  return (
    <article className="os-mail">
      <h3>Welcome to {profile.company}</h3>
      <p className="os-dim">From: HR Team</p>
      <p>Hi {name.split(" ")[0]},</p>
      <p>
        Your computer is ready. You are joining {profile.company} to work in {profile.field}. Your managers will
        send your tasks to this inbox.
      </p>
      <p>Good luck on your first day!</p>
    </article>
  );
}

function Settings({ profile, onChanged }) {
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

export default function AppBody({ id, profile, name, shell, setShell, onChanged }) {
  if (id === "mail") return <Mail profile={profile} name={name} />;
  if (id === "settings") return <Settings profile={profile} onChanged={onChanged} />;
  if (id === "linux") return <Shell step={TERMINAL} value={shell} onChange={setShell} />;
  return (
    <p className="os-empty">
      {id === "tasks" ? "No tasks yet. Your first task is coming soon." : "The code editor will open your tasks here soon."}
    </p>
  );
}

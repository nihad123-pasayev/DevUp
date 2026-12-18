import { useState } from "react";
import { supabase } from "../../supabaseclient";
import { SIM_FIELDS, unitLabel } from "./simFields";
import { ACCENTS, WALLPAPERS } from "./prefs";

const PAGES = [["look", "Appearance"], ["system", "System"], ["company", "Company"], ["security", "Security"], ["about", "About"]];

function Choice({ label, value, options, onPick }) {
  return (
    <div className="st-row">
      <b>{label}</b>
      <div className="st-choice">
        {options.map(([v, text]) => (
          <button type="button" key={String(v)} className={value === v ? "is-on" : ""} aria-pressed={value === v} onClick={() => onPick(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

export default function SettingsApp({ profile, prefs, setPref, onChanged }) {
  const [page, setPage] = useState("look");
  const [company, setCompany] = useState(profile.company);
  const [field, setField] = useState(profile.field);
  const [pins, setPins] = useState({ old: "", next: "" });
  const [msg, setMsg] = useState("");
  const units = (f) => profile.units?.[f] ?? 0;
  const onOff = [[true, "On"], [false, "Off"]];

  const saveCompany = async (e) => {
    e.preventDefault();
    const { error } = await supabase.rpc("sim_update", { p_company: company, p_field: field });
    setMsg(error ? error.message : "Saved.");
    if (!error) onChanged();
  };
  const savePin = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pins.next)) return setMsg("The new code must be 6 digits.");
    const { data, error } = await supabase.rpc("sim_change_pin", { p_old: pins.old, p_new: pins.next });
    if (error) setMsg(error.message);
    else if (data.ok) {
      setPins({ old: "", next: "" });
      setMsg("Code changed.");
    } else setMsg(data.wait ? `Too many attempts. Try again in ${data.wait} seconds.` : "The current code is wrong.");
  };
  const pinInput = (name, label) => (
    <label>
      {label}
      <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pins[name]} onChange={(e) => setPins({ ...pins, [name]: e.target.value.replace(/\D/g, "") })} />
    </label>
  );

  return (
    <div className="st">
      <div className="st-nav">
        {PAGES.map(([id, label]) => (
          <button type="button" key={id} className={page === id ? "is-on" : ""} onClick={() => { setPage(id); setMsg(""); }}>{label}</button>
        ))}
      </div>
      <div className="st-page">
        {page === "look" && (
          <>
            <Choice label="Theme" value={prefs.theme} options={[["light", "Light"], ["dark", "Dark"]]} onPick={(v) => setPref("theme", v)} />
            <div className="st-row">
              <b>Wallpaper</b>
              <div className="st-walls">
                {WALLPAPERS.map(([id, label]) => (
                  <button type="button" key={id} data-wall={id} className={`st-wall${prefs.wallpaper === id ? " is-on" : ""}`} aria-pressed={prefs.wallpaper === id} onClick={() => setPref("wallpaper", id)}>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="st-row">
              <b>Accent color</b>
              <div className="st-choice">
                {ACCENTS.map((c) => (
                  <button type="button" key={c} className={`st-dot${prefs.accent === c ? " is-on" : ""}`} style={{ background: c }} aria-label={`Accent ${c}`} aria-pressed={prefs.accent === c} onClick={() => setPref("accent", c)} />
                ))}
              </div>
            </div>
            <Choice label="Taskbar alignment" value={prefs.align} options={[["center", "Center"], ["left", "Left"]]} onPick={(v) => setPref("align", v)} />
            <Choice label="Desktop icons" value={prefs.icons} options={onOff} onPick={(v) => setPref("icons", v)} />
          </>
        )}
        {page === "system" && (
          <>
            <Choice label="Clock" value={prefs.clock24} options={[[false, "12-hour"], [true, "24-hour"]]} onPick={(v) => setPref("clock24", v)} />
            <Choice label="New mail sound" value={prefs.sound} options={onOff} onPick={(v) => setPref("sound", v)} />
            <Choice label="Hand in tasks with Git (branch, commit, pull request)" value={prefs.git} options={onOff} onPick={(v) => setPref("git", v)} />
            <Choice label="Urgent incidents (30 minute deadline)" value={prefs.incidents} options={onOff} onPick={(v) => setPref("incidents", v)} />
          </>
        )}
        {page === "company" && (
          <form className="os-form" onSubmit={saveCompany}>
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
          </form>
        )}
        {page === "security" && (
          <form className="os-form" onSubmit={savePin}>
            {pinInput("old", "Current code")}
            {pinInput("next", "New code")}
            <button type="submit">Change code</button>
          </form>
        )}
        {page === "about" && (
          <dl className="st-about">
            <dt>Company</dt>
            <dd>{profile.company}</dd>
            <dt>Field</dt>
            <dd>{profile.field}</dd>
            <dt>Tasks</dt>
            <dd>3 to 5 tasks at a time; new ones arrive when all are solved or past their deadline. Deadline: Easy 2 days, Medium 3 days, Hard 4 days. Urgent incidents: 30 minutes. Every 10 days a big bug job with several bugs: 7 days, +150 reputation and 40 coins. What you receive depends on the units you finished in your field: 3 units easy tasks, 5 units medium tasks and urgent incidents, 8 units hard tasks and big bug jobs, 10 units the Senior and Lead levels.</dd>
            <dt>Reputation and coins</dt>
            <dd>On time: Easy +30 and 10 coins, Medium +50 and 15, Hard +80 and 20, incident +100 and 25. Late: +10. Missed deadline: -60 and -10 coins. Code review of 8 or more: +20 and 5 coins. Below 300 reputation a performance plan starts. 50 coins move one deadline by 24 hours.</dd>
            <dt>Editor shortcuts</dt>
            <dd>Ctrl+Enter runs the code, Ctrl+Shift+Enter submits it.</dd>
          </dl>
        )}
        {msg && <p role="status">{msg}</p>}
      </div>
    </div>
  );
}

import "./Simulator.css";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import Sidebar from "../Sidebar";
import SimDesktop from "../simulator/SimDesktop";
import { hasScreen } from "../simulator/simSession";
import { SIM_FIELDS, unitLabel, enterFullscreen, leaveFullscreen } from "../simulator/simFields";
import { supabase } from "../../supabaseclient";

const SMALL = "(max-width: 899px)";
const subscribe = (cb) => {
  const m = window.matchMedia(SMALL);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const isSmall = () => window.matchMedia(SMALL).matches;

const RULES = [
  ["Your company", "You name it and work there in the field you choose."],
  ["Your computer", "A personal work computer with mail, tasks and a code editor. It opens with your code."],
  ["Your work", "Managers will send you tasks with deadlines. You solve them and hand them in. (Coming next.)"],
];

// Shown while no field has enough finished units: a blurred desktop and a progress bar
function LockedPreview({ required, units }) {
  const best = SIM_FIELDS.reduce((a, f) => (units(f) > units(a) ? f : a), SIM_FIELDS[0]);
  const have = Math.min(units(best), required);
  return (
    <div className="simu-card simu-locked">
      <div className="simu-mock" aria-hidden="true">
        <div className="simu-mock-win">
          <i /><i /><i />
          <span>Inbox: 3 new tasks</span>
          <span>Code Editor</span>
          <span>Calendar</span>
        </div>
        <div className="simu-mock-bar">
          <b /><b /><b /><b />
        </div>
        <div className="simu-lock">&#128274;</div>
      </div>
      <h2>Your company is waiting</h2>
      <p className="simu-intro">
        The Simulator opens after you finish {required} units in one field. Your managers will send you real tasks,
        deadlines and urgent incidents.
      </p>
      <div className="simu-meter">
        <progress value={have} max={required} />
        <span>{have}/{required} units{units(best) ? ` in ${best}` : ""}</span>
      </div>
      <Link className="simu-btn" to="/lessons">Continue learning</Link>
    </div>
  );
}

export default function Simulator() {
  const navigate = useNavigate();
  const small = useSyncExternalStore(subscribe, isSmall);
  const [status, setStatus] = useState(null);
  const [uid, setUid] = useState("");
  const [error, setError] = useState("");
  const [step, setStep] = useState(1);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [company, setCompany] = useState("");
  const [field, setField] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      supabase.rpc("sim_status").then(({ data, error: e }) => {
        if (e) setError("Could not load the simulator. Please refresh the page.");
        else setStatus(data);
      }),
    [],
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate("/login");
      else {
        setUid(data.session.user.id);
        load();
      }
    });
  }, [navigate, load]);

  // Leaving the page (for example with the Back button) also leaves full screen
  useEffect(() => leaveFullscreen, []);

  if (status?.exists && !small) return <SimDesktop uid={uid} profile={status} onChanged={load} />;
  if (!status && !error && !small && hasScreen()) return <div className="os" aria-busy="true" />;

  const required = status?.required ?? 3;
  const units = (f) => status?.units?.[f] ?? 0;
  const anyOpen = SIM_FIELDS.some((f) => units(f) >= required);

  const next = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) setError("The code must be 6 digits.");
    else if (pin !== pin2) setError("The codes do not match.");
    else {
      setError("");
      setStep(2);
    }
  };

  const start = async (e) => {
    e.preventDefault();
    if (company.trim().length < 2) return setError("Enter your company name (at least 2 characters).");
    if (!field) return setError("Choose a field.");
    enterFullscreen();
    setBusy(true);
    setError("");
    const { error: err } = await supabase.rpc("sim_create", {
      p_pin: pin,
      p_company: company,
      p_field: field,
    });
    if (err) setError(err.message);
    else await load();
    setBusy(false);
  };

  return (
    <Sidebar>
      <div className="simu-page">
        <header className="simu-head">
          <h1>Simulator</h1>
          <p>Work at your own company, on your own computer.</p>
        </header>

        {small ? (
          <div className="simu-card">
            <h2>Open on a computer</h2>
            <p>The simulator is a full desktop. Open DevUp on a computer to use it.</p>
          </div>
        ) : !status ? (
          <p>{error || "Loading..."}</p>
        ) : !status.exists && !anyOpen ? (
          <LockedPreview required={required} units={units} />
        ) : step === 1 ? (
          <form className="simu-card" onSubmit={next}>
            <span className="simu-step">Step 1 of 2</span>
            <h2>How it works</h2>
            <p className="simu-intro">
              The Simulator is an environment where you solve real work tasks, the way you would at an actual job.
            </p>
            <dl className="simu-rules">
              {RULES.map(([title, text]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <h3>Set your computer code</h3>
            <p>6 digits. You will type it every time you open the simulator. Do not use a real password.</p>
            <div className="simu-row">
              <label>
                Code
                <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
              </label>
              <label>
                Repeat code
                <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
              </label>
            </div>
            {error && <p className="simu-error" role="alert">{error}</p>}
            <button className="simu-btn" type="submit">Next</button>
          </form>
        ) : (
          <form className="simu-card" onSubmit={start}>
            <span className="simu-step">Step 2 of 2</span>
            <h2>Create your company</h2>
            <label>
              Company name
              <input value={company} maxLength={40} onChange={(e) => setCompany(e.target.value)} />
            </label>
            <fieldset className="simu-fields">
              <legend>Choose a field</legend>
              <p className="simu-warn">
                A field opens after you finish at least {required} units in it. You start as an Intern with easy
                tasks. Every extra finished unit in your field unlocks more: urgent incidents at 5 units, hard tasks
                and big bug jobs at 8, and the Senior and Lead levels at 10.
              </p>
              {SIM_FIELDS.map((f) => {
                const locked = units(f) < required;
                return (
                  <label key={f} className={`simu-option${locked ? " is-locked" : ""}${field === f ? " is-on" : ""}`}>
                    <input type="radio" name="field" value={f} disabled={locked} checked={field === f} onChange={() => setField(f)} />
                    <span>{f}</span>
                    <em>{unitLabel(units(f), required)}</em>
                  </label>
                );
              })}
            </fieldset>
            {!anyOpen && (
              <p>
                No field is open yet. <Link to="/lessons">Go to Lessons</Link>
              </p>
            )}
            {error && <p className="simu-error" role="alert">{error}</p>}
            <div className="simu-actions">
              <button className="simu-btn is-ghost" type="button" onClick={() => setStep(1)}>Back</button>
              <button className="simu-btn" type="submit" disabled={busy || !anyOpen}>Start</button>
            </div>
          </form>
        )}
      </div>
    </Sidebar>
  );
}

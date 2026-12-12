import { useEffect, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";
import { enterFullscreen } from "./simFields";
import { osProps } from "./prefs";

export default function LockScreen({ name, company, prefs, onUnlock, onExit }) {
  const [now, setNow] = useState(() => new Date());
  const [mode, setMode] = useState("clock"); // clock | code | reset
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (mode !== "clock") {
      input.current?.focus();
      return undefined;
    }
    const key = () => setMode("code");
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [mode]);

  const wake = () => {
    enterFullscreen();
    if (mode === "clock") setMode("code");
  };

  const submit = async (e) => {
    e.preventDefault();
    enterFullscreen();
    if (pin.length !== 6) return setMsg("Enter 6 digits.");
    setBusy(true);
    if (mode === "reset") {
      const { error } = await supabase.rpc("sim_reset_pin", { p_pin: pin });
      setMsg(error ? error.message : "New code saved. Sign in with it.");
      if (!error) setMode("code");
    } else {
      const { data, error } = await supabase.rpc("sim_unlock", { p_pin: pin });
      if (error) setMsg("Could not check the code. Try again.");
      else if (data.ok) return onUnlock();
      else if (data.wait) setMsg(`Too many attempts. Try again in ${data.wait} seconds.`);
      else setMsg(`Wrong code. ${data.left} attempts left.`);
    }
    setPin("");
    setBusy(false);
  };

  return (
    <div className="os os-lock" {...osProps(prefs)} onClick={wake}>
      <button
        type="button"
        className="os-exit"
        onClick={(e) => {
          e.stopPropagation();
          onExit();
        }}
      >
        Exit to DevUp
      </button>
      {mode === "clock" ? (
        <div className="os-lock-clock">
          <time>{now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: !prefs.clock24 })}</time>
          <p>{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
          <small>Click or press any key</small>
        </div>
      ) : (
        <form className="os-signin" onSubmit={submit}>
          <div className="os-avatar">{(name || "?")[0].toUpperCase()}</div>
          <h2>{name}</h2>
          <p>{company}</p>
          <input
            ref={input}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            aria-label={mode === "reset" ? "New code" : "Code"}
            placeholder={mode === "reset" ? "New 6-digit code" : "Code"}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
          <button type="submit" disabled={busy && mode !== "reset"}>{mode === "reset" ? "Save code" : "Sign in"}</button>
          {msg && <p role="alert">{msg}</p>}
          <button
            type="button"
            className="os-link"
            onClick={() => {
              setMsg("");
              setPin("");
              setBusy(false);
              setMode(mode === "reset" ? "code" : "reset");
            }}
          >
            {mode === "reset" ? "Back to sign in" : "Forgot code?"}
          </button>
        </form>
      )}
    </div>
  );
}

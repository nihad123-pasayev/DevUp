import { useState } from "react";
import Logo from "../Logo";
import { supabase } from "../supabaseclient";

const MESSAGES = {
  wrong: "Wrong code.",
  locked: "Too many tries. Wait 15 minutes.",
};

export default function AdminLock({ onOpen }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.rpc("admin_unlock", { p_code: code });
    setBusy(false);
    if (err) setError(err.message);
    else if (data === "ok") onOpen();
    else setError(MESSAGES[data] ?? "Could not check the code.");
  }

  return (
    <div className="ad-gate">
      <form className="ad-login" onSubmit={submit}>
        <div className="ad-login-brand">
          <Logo />
          <span>
            Dev<b>Up</b>
          </span>
        </div>
        <h1>Admin panel</h1>
        <p className="ad-mute">Enter your code to continue.</p>
        <label>
          Code
          <span className="ad-code-field">
            <input type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} autoFocus required value={code} onChange={(e) => setCode(e.target.value)} />
            <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>
              {show ? "Hide" : "Show"}
            </button>
          </span>
        </label>
        {error && (
          <p className="ad-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="ad-primary" disabled={busy}>
          {busy ? "Checking..." : "Open"}
        </button>
        <button type="button" onClick={() => supabase.auth.signOut({ scope: "local" })}>
          Log out
        </button>
      </form>
    </div>
  );
}

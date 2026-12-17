import { useState } from "react";
import Logo from "../Logo";
import { supabase } from "../supabaseclient";
import { setUnlocked } from "./tabLock";

export default function AdminLogin() {
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.functions.invoke("admin-login", {
      body: { username, code },
    });
    if (err) {
      // the function answers with "error"; anything else comes from the gateway (e.g. a bad API key)
      const body = await err.context?.json?.().catch(() => null);
      setError(body?.error ?? `Could not log in: ${body?.message ?? "no answer from the server"}`);
      setBusy(false);
      return;
    }
    setUnlocked(true); // the code was just checked, do not ask it twice
    const res = await supabase.auth.verifyOtp({ type: "email", token_hash: data.token_hash });
    if (res.error) {
      setUnlocked(false);
      setError(res.error.message);
    }
    setBusy(false);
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
        <p className="ad-mute">Log in with your username and code.</p>
        <label>
          Username
          <input autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>
          Code
          <span className="ad-code-field">
            <input type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} required value={code} onChange={(e) => setCode(e.target.value)} />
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
          {busy ? "Checking..." : "Log in"}
        </button>
      </form>
    </div>
  );
}

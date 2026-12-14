import { useState } from "react";
import logo from "/photos/logo.png";
import { supabase } from "../supabaseclient";

export default function AdminLogin() {
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.functions.invoke("admin-login", {
      body: { username, code },
    });
    if (err) {
      const body = await err.context?.json?.().catch(() => null);
      setError(body?.error ?? err.message);
      setBusy(false);
      return;
    }
    const res = await supabase.auth.verifyOtp({ type: "email", token_hash: data.token_hash });
    if (res.error) setError(res.error.message);
    setBusy(false);
  }

  return (
    <div className="ad-gate">
      <form className="ad-card ad-form" onSubmit={submit}>
        <img src={logo} alt="" width="48" height="48" />
        <h1>DevUp Admin</h1>
        <input placeholder="Username" aria-label="Username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
        <input type="password" placeholder="Code" aria-label="Code" autoComplete="current-password" required value={code} onChange={(e) => setCode(e.target.value)} />
        <button type="submit" className="ad-primary" disabled={busy}>
          {busy ? "Checking..." : "Log in"}
        </button>
        {error && (
          <p className="ad-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}

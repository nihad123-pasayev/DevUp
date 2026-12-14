import { useState } from "react";
import logo from "/photos/logo.png";
import { supabase } from "../supabaseclient";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) setError(err.message);
  }

  const oauth = (provider) =>
    supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });

  return (
    <div className="ad-gate">
      <form className="ad-card ad-form" onSubmit={submit}>
        <img src={logo} alt="" width="48" height="48" />
        <h1>DevUp Admin</h1>
        <input type="email" placeholder="Email" aria-label="Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" placeholder="Password" aria-label="Password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" className="ad-primary">
          Log in
        </button>
        <button type="button" onClick={() => oauth("google")}>
          Continue with Google
        </button>
        <button type="button" onClick={() => oauth("github")}>
          Continue with GitHub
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

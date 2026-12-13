import { useEffect, useState } from "react";
import { supabase } from "../supabaseclient";
import "./MfaGate.css";
import { useT } from "../i18n/useT";

export default function MfaGate({ children }) {
  const { t } = useT();
  const [state, setState] = useState("checking");
  const [factorId, setFactorId] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) {
        if (!cancelled) setState("ok");
        return;
      }
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
        const { data: f } = await supabase.auth.mfa.listFactors();
        const factor = f && f.totp && f.totp[0];
        if (!cancelled) {
          setFactorId(factor ? factor.id : null);
          setState(factor ? "needs" : "ok");
        }
        return;
      }
      if (!cancelled) setState("ok");
    }

    check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "MFA_CHALLENGE_VERIFIED") {
        setTimeout(check, 0);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function verify(e) {
    e.preventDefault();
    const clean = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(clean)) {
      setError(t("Enter the 6-digit code from your app."));
      return;
    }
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
    setBusy(false);
    if (err) {
      setError(t("settings.code_wrong"));
      return;
    }
    setCode("");
    setState("ok");
  }

  async function cancel() {
    // yalnız bu cihazdan çıx; "hər yerdən çıx" Settings-dədir
    await supabase.auth.signOut({ scope: "local" });
    window.location.assign("/");
  }

  if (state === "checking") return null;
  if (state === "ok") return children;

  return (
    <div className="mfa-page">
      <form className="mfa-card" onSubmit={verify}>
        <h1>{t("mfagate.two_factor_authentication")}</h1>
        <p>{t("mfagate.enter_the_6_digit_code")}</p>
        <label htmlFor="mfa-gate-code">{t("mfagate.6_digit_code")}</label>
        <input
          id="mfa-gate-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={error ? "invalid" : ""}
        />
        {error && (
          <p className="mfa-error" role="alert">
            {t(error)}
          </p>
        )}
        <button type="submit" className="mfa-primary" disabled={busy}>
          {busy ? t("Checking...") : t("Verify")}
        </button>
        <button type="button" className="mfa-link" onClick={cancel}>{t("mfagate.sign_out")}</button>
      </form>
    </div>
  );
}
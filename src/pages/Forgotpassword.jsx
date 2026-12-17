import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Logo from "../Logo";
import { supabase } from "../supabaseclient";
import "./Forgotpassword.css";
import { useT } from "../i18n/useT";

const cameFromResetLink =
  window.location.hash.includes("type=recovery") ||
  window.location.search.includes("code=");
function BrandText() {
  return (
    <span>
      Dev
      <b>
        <svg
          viewBox="0 -20 68 120"
          aria-hidden="true"
          style={{
            height: "1.2em",
            verticalAlign: "0",
            margin: "0 0.02em 0 0.03em",
            overflow: "visible",
          }}
        >
          <path
            d="M10 28V70.5A21 21 0 0 0 52 70.5V10"
            fill="none"
            stroke="currentColor"
            strokeWidth="19"
          />
          <path d="M30 12L52 -16L74 12Z" fill="currentColor" />
        </svg>
        p
      </b>
    </span>
  );
}
export default function ForgotPassword() {
  const { t } = useT();
  const navigate = useNavigate();
  const [mode, setMode] = useState("request"); // request | sent | reset | done
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Emaildəki linkdən gələndə "reset" rejiminə keç
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const isRecovery =
        event === "PASSWORD_RECOVERY" ||
        (cameFromResetLink &&
          (event === "SIGNED_IN" || event === "INITIAL_SESSION"));
      if (session && isRecovery) {
        setEmail(session.user.email ?? "");
        setMode("reset");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (mode !== "done") return;
    const t = setTimeout(() => navigate("/login"), 3000);
    return () => clearTimeout(t);
  }, [mode, navigate]);

  const handleRequest = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: `${window.location.origin}/forgot-password`,
      },
    );
    setLoading(false);
    if (resetError) setError(resetError.message);
    else setMode("sent");
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(t("Password must be at least 8 characters."));
      return;
    }
    if (password !== confirm) {
      setError(t("Passwords do not match."));
      return;
    }
    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setMode("done");
    await supabase.auth.signOut(); // yeni parolla özü login olsun
  };

  return (
    <div className="forgot">
      <aside className="side">
        <Link className="brand" to="/">
          <span className="chip">
            <Logo />
          </span>
          <BrandText />
        </Link>

        <div>
          <h1>
            {t("Forgot your password?")} <em>{t("No problem.")}</em>
          </h1>
          <p>{t("forgotpassword.we_will_help_you_get")}</p>
        </div>

        <small>© 2026 DevUp</small>
      </aside>

      <main className="main">
        <div className="card">
          <Link className="brand mobile" to="/">
            <span className="chip">
              <Logo />
            </span>
            <BrandText />
          </Link>

          {mode === "sent" && (
            <div>
              <h2>{t("forgotpassword.check_your_email")}</h2>
              <p className="sub">
                {t("We sent a password reset link to")} <b>{t(email)}</b>{t(". Open it to choose a new password.")}
              </p>
              <p className="sub">
                <b>{t("Not in your inbox? Check your Spam folder too.")}</b>
              </p>
              <Link className="btn" to="/login">{t("forgotpassword.back_to_log_in")}</Link>
            </div>
          )}

          {mode === "done" && (
            <div>
              <h2>{t("forgotpassword.all_done")}</h2>
              <p className="success">{t("forgotpassword.password_changed_taking_you_to")}</p>
            </div>
          )}

          {(mode === "request" || mode === "reset") && (
            <>
              <h2>
                {mode === "reset" ? t("Set new password") : t("Forgot password?")}
              </h2>
              <p className="sub">
                {mode === "reset"
                  ? t("Choose a new password for your account.")
                  : t("Enter your email and we will send you a reset link.")}
              </p>

              <form onSubmit={mode === "reset" ? handleReset : handleRequest}>
                <div className="field">
                  <label htmlFor="email">{t("forgotpassword.email")}</label>
                  <input
                    id="email"
                    type="email"
                    name="email"
                    placeholder={t("forgotpassword.you_example_com")}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    readOnly={mode === "reset"}
                    required
                  />
                </div>

                {mode === "reset" && (
                  <>
                    <div className="field">
                      <label htmlFor="newPassword">{t("forgotpassword.new_password")}</label>
                      <input
                        id="newPassword"
                        type="password"
                        name="newPassword"
                        placeholder={t("forgotpassword.at_least_8_characters")}
                        autoComplete="new-password"
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="confirmPassword">{t("forgotpassword.repeat_password")}</label>
                      <input
                        id="confirmPassword"
                        type="password"
                        name="confirmPassword"
                        placeholder={t("forgotpassword.repeat_your_new_password")}
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                {error && <p className="form-error">{t(error)}</p>}
                <button
                  className="btn primary"
                  type="submit"
                  disabled={loading}
                >
                  {mode === "reset"
                    ? loading
                      ? t("Saving...")
                      : t("Reset password")
                    : loading
                      ? t("Sending...")
                      : t("Send reset link")}
                </button>
              </form>

              <p className="switch">
                {t("Remembered it?")} <Link to="/login">{t("Log in")}</Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

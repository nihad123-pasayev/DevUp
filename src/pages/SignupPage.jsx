import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FcGoogle } from "react-icons/fc";
import { FaGithub } from "react-icons/fa";
import { FiEye, FiEyeOff } from "react-icons/fi";
import Logo from "../Logo";
import "./SignupPage.css";
import { supabase } from "../supabaseclient";
import LegalModal from "./LegalModal";
import { LEGAL_DOCS } from "./legalDocuments";
import { OAUTH_INTENT } from "./OnboardingGate";
import { isDesktop, desktopOAuth } from "../desktop.js";
import { useT } from "../i18n/useT";

const strengthLabels = ["", "Weak", "Fair", "Good", "Strong"];

function getStrength(pw) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return pw.length < 8 ? Math.min(score, 1) : score;
}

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

export default function Signup() {
  const { t } = useT();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [params] = useSearchParams();
  const [error, setError] = useState(() => (params.get("new") ? t("signup.no_account_yet") : ""));
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [legalDoc, setLegalDoc] = useState(null);
  const strength = getStrength(password);
  const openDoc = (id) => setLegalDoc(LEGAL_DOCS.find((d) => d.id === id));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(t("Password must be at least 8 characters."));
      return;
    }
    if (!agree) {
      setError(t("Please accept the Terms and Privacy Policy."));
      return;
    }
    setLoading(true);
    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, terms_accepted: true },
        emailRedirectTo: `${window.location.origin}/secondsignup`,
      },
    });

    setLoading(false);
    if (signUpError)
      setError(
        signUpError.message === "User already registered"
          ? t("An account with this email already exists.")
          : signUpError.message,
      );
    else setSent(true);
  };

  const handleOAuth = async (provider) => {
    if (!agree) {
      setError(t("Please accept the Terms and Privacy Policy."));
      return;
    }
    localStorage.setItem(OAUTH_INTENT, "signup");
    const { error } = isDesktop
      ? await desktopOAuth(provider)
      : await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: `${window.location.origin}/` },
        });
    if (error) setError(error.message);
  };

  return (
    <div className="signup">
      <aside className="side">
        <Link className="brand" to="/">
          <span className="chip">
            <Logo />
          </span>
          <BrandText />
        </Link>

        <div>
          <h1>
            {t("Start your journey.")} <em>{t("Level up from zero.")}</em>
          </h1>
          <p>{t("signup.create_a_free_account_and")}</p>
          <ul className="perks">
            <li>
              <svg viewBox="0 0 24 24">
                <path d="M5 12l5 5 9-10" />
              </svg>{t("signup.free_to_get_started")}</li>
            <li>
              <svg viewBox="0 0 24 24">
                <path d="M5 12l5 5 9-10" />
              </svg>{t("signup.roadmaps_for_every_it_field")}</li>
            <li>
              <svg viewBox="0 0 24 24">
                <path d="M5 12l5 5 9-10" />
              </svg>{t("signup.learn_at_your_own_pace")}</li>
          </ul>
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

          {sent ? (
            <div className="sent">
              <h2>{t("signup.check_your_email")}</h2>
              <p className="sub">
                {t("We sent a confirmation link to")} <b>{t(email)}</b>{t(". Click it to activate your account.")}
              </p>
              <p className="sub">
                <b>{t("Not in your inbox? Check your Spam folder too.")}</b>
              </p>
              <Link className="btn primary" to="/login">{t("signup.back_to_log_in")}</Link>
            </div>
          ) : (
            <>
              <h2>{t("signup.create_account")}</h2>
              <p className="sub">{t("signup.start_learning_it_from_zero")}</p>

              <form onSubmit={handleSubmit}>
                <div className="field">
                  <label htmlFor="fullName">{t("signup.full_name")}</label>
                  <input
                    id="fullName"
                    type="text"
                    name="fullName"
                    placeholder={t("signup.your_full_name")}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="email">{t("signup.email")}</label>
                  <input
                    id="email"
                    type="email"
                    name="email"
                    placeholder={t("signup.you_example_com")}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="password">{t("signup.password")}</label>
                  <div className="pass-wrap">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      placeholder={t("signup.at_least_8_characters")}
                      autoComplete="new-password"
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      className="eye"
                      type="button"
                      aria-label={
                        showPassword ? t("Hide password") : t("Show password")
                      }
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <FiEyeOff size={20} />
                      ) : (
                        <FiEye size={20} />
                      )}
                    </button>
                  </div>
                  {password && (
                    <div className="strength" data-level={strength}>
                      <div className="bars">
                        <span />
                        <span />
                        <span />
                        <span />
                      </div>
                      <small>{strengthLabels[strength]}</small>
                    </div>
                  )}
                </div>

                <label className="agree">
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => setAgree(e.target.checked)}
                    required
                  />
                  <span>
                    {t("I agree to the")}{" "}
                    <button
                      type="button"
                      className="legal-link"
                      onClick={() => openDoc("terms")}
                    >
                      {t("Terms of Service")}
                    </button>{" "}
                    {t("and")}{" "}
                    <button
                      type="button"
                      className="legal-link"
                      onClick={() => openDoc("privacy")}
                    >
                      {t("Privacy Policy")}
                    </button>
                  </span>
                </label>

                {error && (
                  <p className="form-error" role="alert">
                    {t(error)}
                  </p>
                )}
                <button
                  className="btn primary"
                  type="submit"
                  disabled={loading}
                >
                  {loading && <span className="spin" aria-hidden="true" />}
                  {loading ? t("Creating...") : t("Create account")}
                </button>
              </form>

              <div className="or">{t("signup.or_sign_up_with")}</div>

              <div className="social">
                <button
                  className="btn"
                  type="button"
                  onClick={() => handleOAuth("google")}
                >
                  <FcGoogle size={18} />{t("signup.google")}</button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => handleOAuth("github")}
                >
                  <FaGithub size={18} />{t("signup.github")}</button>
              </div>

              <p className="switch">
                {t("Already have an account?")} <Link to="/login">{t("Log in")}</Link>
              </p>
            </>
          )}
        </div>
      </main>

      {legalDoc && (
        <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
      )}
    </div>
  );
}
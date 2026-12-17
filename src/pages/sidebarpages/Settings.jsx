import { useEffect, useRef, useState } from "react";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient";
import { setShowOnline } from "../../presence.js";
import { removeAllPostImages, removeMyChatFiles } from "../../uploads";
import "./Settings.css";
import LegalModal from "../LegalModal";
import DevBotSettings from "../devbot/DevBotSettings.jsx";
import BreakSettings from "../breaks/BreakSettings.jsx";
import DownloadApp from "../DownloadApp.jsx";
import RestDays from "../streak/RestDays.jsx";
import { LEGAL_DOCS } from "../legalDocuments";
import { useT } from "../../i18n/useT";
import { useTheme } from "../../theme/useTheme";
import { LANGUAGE_ENABLED } from "../../i18n/config";

const ALL_NAV = [
  { id: "profile", label: "Profile" },
  { id: "account", label: "Account" },
  { id: "topics", label: "Topics" },
  { id: "language", label: "Language" },
  { id: "appearance", label: "Appearance" },
  { id: "notifications", label: "Notifications" },
  { id: "privacy", label: "Privacy" },
];
const NAV = ALL_NAV.filter((n) => LANGUAGE_ENABLED || n.id !== "language");

const LINKS = [
  {
    id: "github_url",
    label: "GitHub",
    placeholder: "https://github.com/username",
  },
  {
    id: "linkedin_url",
    label: "LinkedIn",
    placeholder: "https://linkedin.com/in/username",
  },
  {
    id: "website_url",
    label: "Portfolio website",
    placeholder: "https://yourname.com",
  },
];

const CONNECTED = [
  {
    provider: "google",
    name: "Google",
    text: "Sign in with your Google account.",
  },
  {
    provider: "github",
    name: "GitHub",
    text: "Sign in with your GitHub account.",
  },
];

const THEMES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

const NOTIFICATIONS = [
  {
    id: "reminder",
    title: "Daily learning reminder",
    text: "A reminder to keep your streak going.",
  },
  {
    id: "replies",
    title: "Replies to your questions",
    text: "When someone answers your question in the community.",
  },
  {
    id: "lessons",
    title: "New lessons and roadmaps",
    text: "When new learning content is added.",
  },
  {
    id: "social",
    title: "Social activity",
    text: "When someone follows you or likes or comments on your posts.",
  },
  {
    id: "updates",
    title: "Product updates",
    text: "News about new DevUp features.",
  },
];

const DEFAULT_PREFS = {
  reminder: true,
  replies: true,
  lessons: true,
  social: true,
  updates: false,
};

const PROFILE_COLS =
  "full_name, username, bio, country, avatar_url, github_url, linkedin_url, website_url, notification_prefs, show_on_leaderboard, dm_privacy, show_online, show_it_news";

const EMPTY_FORM = {
  full_name: "",
  username: "",
  bio: "",
  country: "",
  github_url: "",
  linkedin_url: "",
  website_url: "",
};
const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function fmtCell(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v))
    return new Date(v).toLocaleString();
  return String(v);
}

const REPORT_SECTIONS = [
  ["progress", "Completed lessons"],
  ["certificates", "Certificates"],
  ["notes", "Notes"],
  ["collections", "Collections"],
  ["saved_items", "Saved items"],
  ["posts", "Community posts"],
  ["answers", "Answers"],
  ["project_submissions", "Project submissions"],
  ["quiz_attempts", "Quiz attempts"],
];

function buildReport(d) {
  const rows = (arr) => {
    if (!arr || !arr.length) return '<p class="empty">Nothing here yet.</p>';
    const keys = Object.keys(arr[0]).filter(
      (k) => k !== "id" && !k.endsWith("_id"),
    );
    return (
      "<table><thead><tr>" +
      keys.map((k) => `<th>${esc(k.replace(/_/g, " "))}</th>`).join("") +
      "</tr></thead><tbody>" +
      arr
        .map(
          (r) =>
            "<tr>" +
            keys.map((k) => `<td>${esc(fmtCell(r[k]))}</td>`).join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>"
    );
  };

  const profile = d.profile || {};
  const profileRows = Object.entries(profile)
    .filter(([k, v]) => k !== "id" && v !== null && typeof v !== "object")
    .map(
      ([k, v]) =>
        `<tr><th>${esc(k.replace(/_/g, " "))}</th><td>${esc(fmtCell(v))}</td></tr>`,
    )
    .join("");

  const sections = REPORT_SECTIONS.map(
    ([key, title]) =>
      `<h2>${esc(title)} <span>${(d[key] || []).length}</span></h2>${rows(d[key])}`,
  ).join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>My DevUp data</title>
<style>
  body{font-family:system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 20px;color:#1a1a1a;line-height:1.5}
  h1{margin-bottom:4px} .sub{color:#666;margin-bottom:24px}
  h2{margin-top:36px;border-bottom:1px solid #ddd;padding-bottom:6px}
  h2 span{font-size:13px;font-weight:500;color:#fff;background:#6b7280;border-radius:10px;padding:2px 9px;margin-left:6px;vertical-align:middle}
  table{width:100%;border-collapse:collapse;font-size:14px;margin-top:10px}
  th,td{text-align:left;padding:7px 10px;border-bottom:1px solid #eee;vertical-align:top;white-space:pre-wrap;word-break:break-word}
  thead th{background:#f5f5f5;text-transform:capitalize}
  .kv th{width:200px;text-transform:capitalize;background:none;color:#555}
  .empty{color:#888;font-style:italic}
  button{margin:8px 0 0;padding:8px 14px;border:0;border-radius:8px;background:#2563eb;color:#fff;cursor:pointer;font-size:14px}
  @media print{button{display:none}}
</style></head><body>
<h1>My DevUp data</h1>
<div class="sub">${esc(d.account?.email)} · exported ${esc(new Date(d.exported_at).toLocaleString())}</div>
<button onclick="window.print()">Print / Save as PDF</button>
<h2>Profile</h2>
<table class="kv"><tbody>${profileRows || '<tr><td class="empty">No profile data.</td></tr>'}</tbody></table>
${sections}
</body></html>`;
}
// "" -> null, missing protocol -> https://, invalid -> false
function normalizeUrl(value) {
  const t = value.trim();
  if (!t) return null;
  const url = /^https?:\/\//i.test(t) ? t : "https://" + t;
  try {
    new URL(url);
    return url;
  } catch {
    return false;
  }
}
function readUrlError() {
  const raw =
    (window.location.hash || "").replace(/^#/, "") +
    "&" +
    window.location.search.replace(/^\?/, "");
  const p = new URLSearchParams(raw);
  const code = p.get("error_code");
  if (!code) return null;
  const messages = {
    identity_already_exists:
      "That account is already linked to another DevUp account. Sign in to that account and disconnect it there first.",
    manual_linking_disabled: "Linking accounts is turned off for this project.",
  };
  return {
    area: "connected",
    type: "error",
    text:
      messages[code] ||
      p.get("error_description") ||
      "Something went wrong. Please try again.",
  };
}
function Notice({ notice, area }) {
  const { t } = useT();
  if (!notice || notice.area !== area) return null;
  return (
    <p className={"settings-notice is-" + notice.type} role="status">
      {t(notice.text)}
    </p>
  );
}

function ConfirmModal({
  title,
  text,
  confirmLabel,
  phrase,
  typed,
  onType,
  busy,
  onConfirm,
  onCancel,
}) {
  const { t } = useT();
  const locked = busy || (phrase && typed !== phrase);
  return (
    <div className="settings-overlay" onClick={onCancel}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
      >
        <h3 id="settings-modal-title">{t(title)}</h3>
        <p>{t(text)}</p>
        {phrase && (
          <div className="settings-field">
            <label htmlFor="confirm-phrase">
              {t("Type")} <b>{t(phrase)}</b> {t("to confirm")}
            </label>
            <input
              id="confirm-phrase"
              type="text"
              value={typed}
              onChange={(e) => onType(e.target.value)}
              autoComplete="off"
            />
          </div>
        )}
        <div className="settings-modal-actions">
          <button
            type="button"
            className="settings-btn"
            onClick={onCancel}
            autoFocus
          >{t("settings.cancel")}</button>
          <button
            type="button"
            className="settings-btn-danger-solid"
            disabled={locked}
            onClick={onConfirm}
          >
            {busy ? t("Please wait...") : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Settings() {
  const { t, lang, setLang } = useT();
  const { theme, setTheme } = useTheme();
  const [active, setActive] = useState(NAV[0].id);
  const [user, setUser] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [avatar, setAvatar] = useState(null);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [skills, setSkills] = useState([]);
  const [notice, setNotice] = useState(readUrlError);
  const [busy, setBusy] = useState("");
  const [panel, setPanel] = useState(null);
  const [emailInput, setEmailInput] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwRepeat, setPwRepeat] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [typed, setTyped] = useState("");
  const fileRef = useRef(null);
  const [mfaFactor, setMfaFactor] = useState(null);
  const [mfaSetup, setMfaSetup] = useState(null);
  const [mfaCode, setMfaCode] = useState("");
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwSaved, setPwSaved] = useState(false); // the account has a password
  const [pwCode, setPwCode] = useState(""); // emailed code, asked for when the sign-in is old
  const [pwNeedsCode, setPwNeedsCode] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.rpc("has_my_password").then(({ data }) => {
      if (alive && data) setPwSaved(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  const [legalDoc, setLegalDoc] = useState(null);
  const [showOnBoard, setShowOnBoard] = useState(true);
  const [dmPrivacy, setDmPrivacy] = useState("mutual");
  const [showOnlineState, setShowOnlineState] = useState(true);
  const [showNews, setShowNews] = useState(true);
  const [exportState, setExportState] = useState("idle"); // idle | preparing | done | error
  useEffect(() => {
    const hasError = /error_code/.test(
      window.location.search + window.location.hash,
    );
    if (!hasError) return;
    const el = document.getElementById("account");
    if (el) el.scrollIntoView();
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname,
    );
  }, []);
  useEffect(() => {
    function onScroll() {
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      if (atBottom) {
        setActive(NAV[NAV.length - 1].id);
        return;
      }
      let current = NAV[0].id;
      NAV.forEach((n) => {
        const el = document.getElementById(n.id);
        if (el && el.getBoundingClientRect().top <= 120) current = n.id;
      });
      setActive(current);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const [p, s, f] = await Promise.all([
        supabase
          .from("profiles")
          .select(PROFILE_COLS)
          .eq("id", auth.user.id)
          .single(),
        supabase.rpc("get_my_skills"),
        supabase.auth.mfa.listFactors(),
      ]);
      if (cancelled) return;
      const row = p.data || {};
      setUser(auth.user);
      setForm({
        full_name: row.full_name ?? "",
        username: row.username ?? "",
        bio: row.bio ?? "",
        country: row.country ?? "",
        github_url: row.github_url ?? "",
        linkedin_url: row.linkedin_url ?? "",
        website_url: row.website_url ?? "",
      });
      setAvatar(row.avatar_url ?? null);
      setPrefs({ ...DEFAULT_PREFS, ...(row.notification_prefs || {}) });
      setShowOnBoard(row.show_on_leaderboard ?? true);
      setDmPrivacy(row.dm_privacy ?? "mutual");
      setShowOnlineState(row.show_online ?? true);
      setShowNews(row.show_it_news ?? true);
      setSkills(s.data || []);
      setMfaFactor((f.data && f.data.totp && f.data.totp[0]) || null);
      setLoaded(true);
    }
    loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  function say(area, type, text) {
    setNotice({ area, type, text });
  }

  const setField = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  /* ---------- Profile ---------- */
  async function saveProfile(e) {
    e.preventDefault();
    if (!user) return;
    const username = form.username.trim().toLowerCase();
    if (username && !/^[a-z0-9_]{3,20}$/.test(username)) {
      say(
        "profile",
        "error",
        t("Username must be 3–20 characters: lowercase letters, numbers and underscores."),
      );
      return;
    }
    const urls = {};
    for (const l of LINKS) {
      const v = normalizeUrl(form[l.id]);
      if (v === false) {
        say("profile", "error", `The ${l.label} link is not a valid address.`);
        return;
      }
      urls[l.id] = v;
    }
    setBusy("profile");
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: form.full_name.trim() || null,
        username: username || null,
        bio: form.bio.trim() || null,
        country: form.country.trim() || null,
        ...urls,
      })
      .eq("id", user.id);
    setBusy("");
    if (error) {
      say(
        "profile",
        "error",
        error.code === "23505"
          ? t("That username is already taken.")
          : t("Could not save. Please check your inputs and try again."),
      );
      return;
    }
    setForm((f) => ({
      ...f,
      username,
      github_url: urls.github_url ?? "",
      linkedin_url: urls.linkedin_url ?? "",
      website_url: urls.website_url ?? "",
    }));
    say("profile", "ok", t("Profile saved."));
  }

  async function onAvatarPick(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file || !user) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      say("profile", "error", t("Please choose a JPG, PNG or WebP image."));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      say("profile", "error", t("The image must be smaller than 2 MB."));
      return;
    }
    setBusy("avatar");
    const path = `${user.id}/avatar`;
    const up = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) {
      setBusy("");
      say("profile", "error", t("Upload failed. Please try again."));
      return;
    }
    const url =
      supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl +
      "?v=" +
      Date.now();
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: url })
      .eq("id", user.id);
    setBusy("");
    if (error) {
      say("profile", "error", t("Could not save the photo. Please try again."));
      return;
    }
    setAvatar(url);
    say("profile", "ok", t("Photo updated."));
  }

  async function removeAvatar() {
    if (!user || !avatar) return;
    setBusy("avatar");
    await supabase.storage.from("avatars").remove([`${user.id}/avatar`]);
    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: null })
      .eq("id", user.id);
    setBusy("");
    if (error) {
      say("profile", "error", t("Could not remove the photo. Please try again."));
      return;
    }
    setAvatar(null);
    say("profile", "ok", t("Photo removed."));
  }

  /* ---------- Account ---------- */
  function togglePanel(name) {
    setNotice(null);
    setPanel((p) => (p === name ? null : name));
  }

  async function changeEmail(e) {
    e.preventDefault();
    const next = emailInput.trim();
    if (!/^\S+@\S+\.\S+$/.test(next)) {
      say("email", "error", t("Enter a valid email address."));
      return;
    }
    if (user && next.toLowerCase() === (user.email || "").toLowerCase()) {
      say("email", "error", t("That is already your email."));
      return;
    }
    setBusy("email");
    const { error } = await supabase.auth.updateUser(
      { email: next },
      { emailRedirectTo: window.location.href },
    );
    setBusy("");
    if (error) {
      say("email", "error", error.message);
      return;
    }
    setEmailInput("");
    say(
      "email",
      "ok",
      t("Check your inbox to confirm the new address. Your current email stays active until you do.") + " " + t("Not in your inbox? Check your Spam folder too."),
    );
  }

  async function changePassword(e) {
    e.preventDefault();
    if (hasPassword && !pwCurrent) {
      say("password", "error", t("Enter your current password."));
      return;
    }
    if (pwNew.length < 8) {
      say("password", "error", t("Password must be at least 8 characters."));
      return;
    }
    if (pwNew !== pwRepeat) {
      say("password", "error", t("The two passwords do not match."));
      return;
    }
    if (hasPassword && pwNew === pwCurrent) {
      say(
        "password",
        "error",
        t("The new password must be different from the current one."),
      );
      return;
    }
    setBusy("password");
    if (hasPassword) {
      const check = await supabase.rpc("verify_my_password", {
        p_password: pwCurrent,
      });
      if (check.error || !check.data) {
        setBusy("");
        say("password", "error", check.error ? check.error.message : t("settings.pw_incorrect"));
        return;
      }
    }
    const { error } = await supabase.auth.updateUser(
      pwNeedsCode ? { password: pwNew, nonce: pwCode.trim() } : { password: pwNew },
    );
    if (error?.code === "reauthentication_needed") {
      const sent = await supabase.auth.reauthenticate();
      setBusy("");
      if (sent.error) return say("password", "error", sent.error.message);
      setPwNeedsCode(true);
      say("password", "ok", t("We emailed you a code. Enter it below and press the button again.") + " " + t("Not in your inbox? Check your Spam folder too."));
      return;
    }
    setBusy("");
    if (error) {
      say("password", "error", error.message);
      return;
    }
    setPwSaved(true);
    setPwNeedsCode(false);
    setPwCode("");
    setPwCurrent("");
    setPwNew("");
    setPwRepeat("");
    say("password", "ok", t("Password updated."));
  }

  async function connectProvider(provider) {
    const { error } = await supabase.auth.linkIdentity({
      provider,
      options: { redirectTo: window.location.href },
    });
    if (error) say("connected", "error", error.message);
  }

  async function disconnectProvider(identity) {
    const { error } = await supabase.auth.unlinkIdentity(identity);
    if (error) {
      say("connected", "error", error.message);
      return;
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) setUser(data.user);
    say("connected", "ok", t("Account disconnected."));
  }
  async function startMfa() {
    setBusy("mfa");
    setNotice(null);
    // remove leftovers from an abandoned setup
    const list = await supabase.auth.mfa.listFactors();
    const stale = ((list.data && list.data.all) || []).filter(
      (x) => x.factor_type === "totp" && x.status === "unverified",
    );
    for (const x of stale) await supabase.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "DevUp",
    });
    setBusy("");
    if (error) {
      say("mfa", "error", error.message);
      return;
    }
    setMfaSetup({
      factorId: data.id,
      qr: data.totp.qr_code,
      secret: data.totp.secret,
    });
    setMfaCode("");
  }

  async function confirmMfa(e) {
    e.preventDefault();
    const clean = mfaCode.replace(/\s/g, "");
    if (!/^\d{6}$/.test(clean)) {
      say("mfa", "error", t("Enter the 6-digit code from your app."));
      return;
    }
    setBusy("mfa");
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: mfaSetup.factorId,
      code: clean,
    });
    if (error) {
      setBusy("");
      say("mfa", "error", t("settings.code_wrong"));
      return;
    }
    const list = await supabase.auth.mfa.listFactors();
    setBusy("");
    setMfaFactor((list.data && list.data.totp && list.data.totp[0]) || null);
    setMfaSetup(null);
    setMfaCode("");
    say(
      "mfa",
      "ok",
      t("Two-factor authentication is on. You will be asked for a code when you sign in."),
    );
  }

  async function cancelMfa() {
    if (mfaSetup)
      await supabase.auth.mfa.unenroll({ factorId: mfaSetup.factorId });
    setMfaSetup(null);
    setMfaCode("");
    setNotice(null);
  }

  async function disableMfa() {
    if (!mfaFactor) return;
    setBusy("mfa");
    const { error } = await supabase.auth.mfa.unenroll({
      factorId: mfaFactor.id,
    });
    setBusy("");
    if (error) {
      say("mfa", "error", error.message);
      return;
    }
    setMfaFactor(null);
    say("mfa", "ok", t("Two-factor authentication is off."));
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(mfaSetup.secret);
      say("mfa", "ok", t("Key copied."));
    } catch {
      say(
        "mfa",
        "error",
        t("Could not copy. Select the key and copy it manually."),
      );
    }
  }
  async function signOutEverywhere() {
    await supabase.auth.signOut({ scope: "global" });
    window.location.assign("/");
  }

  async function exportData() {
    if (exportState === "preparing") return;
    setExportState("preparing");
    try {
      const { data, error } = await supabase.rpc("export_my_data");
      if (error) throw error;

      const blob = new Blob([buildReport(data)], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "my-devup-data.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setExportState("done");
    } catch (e) {
      console.error(e);
      setExportState("error");
    }
    setTimeout(() => setExportState("idle"), 4000);
  }

  function closeConfirm() {
    setConfirm(null);
    setTyped("");
  }

  async function runReset() {
    setBusy("reset");
    const { error } = await supabase.rpc("reset_my_progress");
    setBusy("");
    closeConfirm();
    if (error) {
      say("danger", "error", t("Could not reset progress. Please try again."));
      return;
    }
    setSkills([]);
    say(
      "danger",
      "ok",
      t("Your lesson progress was cleared. Your certificates are kept."),
    );
  }

  async function runDelete() {
    if (!user) return;
    setBusy("delete");
    await supabase.storage.from("avatars").remove([`${user.id}/avatar`]);
    await removeAllPostImages(user.id);
    await removeMyChatFiles(user.id);
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setBusy("");
      closeConfirm();
      say("danger", "error", t("Could not delete the account. Please try again."));
      return;
    }
    await supabase.auth.signOut();
    window.location.assign("/");
  }

  /* ---------- Notifications ---------- */
  async function togglePref(id) {
    if (!user) return;
    const previous = prefs;
    const next = { ...prefs, [id]: !prefs[id] };
    setPrefs(next);
    const { error } = await supabase
      .from("profiles")
      .update({ notification_prefs: next })
      .eq("id", user.id);
    if (error) {
      setPrefs(previous);
      say("notifications", "error", t("Could not save. Please try again."));
    }
  }
  async function toggleBoard() {
    if (!user) return;
    const previous = showOnBoard;
    const next = !previous;
    setShowOnBoard(next);
    const { error } = await supabase
      .from("profiles")
      .update({ show_on_leaderboard: next })
      .eq("id", user.id);
    if (error) {
      setShowOnBoard(previous);
      say("privacy", "error", t("Could not save. Please try again."));
    }
  }

  async function toggleOnline() {
    if (!user) return;
    const previous = showOnlineState;
    const next = !previous;
    setShowOnlineState(next);
    const { error } = await supabase.from("profiles").update({ show_online: next }).eq("id", user.id);
    if (error) {
      setShowOnlineState(previous);
      say("privacy", "error", t("Could not save. Please try again."));
    } else {
      setShowOnline(next);
    }
  }

  async function toggleNews() {
    if (!user) return;
    const previous = showNews;
    const next = !previous;
    setShowNews(next);
    const { error } = await supabase.from("profiles").update({ show_it_news: next }).eq("id", user.id);
    if (error) {
      setShowNews(previous);
      say("news", "error", t("Could not save. Please try again."));
    }
  }

  async function changeDmPrivacy(e) {
    if (!user) return;
    const previous = dmPrivacy;
    const next = e.target.value;
    setDmPrivacy(next);
    const { error } = await supabase.from("profiles").update({ dm_privacy: next }).eq("id", user.id);
    if (error) {
      setDmPrivacy(previous);
      say("privacy", "error", t("Could not save. Please try again."));
    }
  }

  /* ---------- Derived ---------- */
  const identities = (user && user.identities) || [];
  const hasPassword = pwSaved || identities.some((i) => i.provider === "email");
  const initial = (form.full_name || (user && user.email) || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  const skillGroups = [];
  skills.forEach((s) => {
    const label = s.track ? `${s.field} · ${s.track}` : s.field;
    let group = skillGroups.find((g) => g.label === label);
    if (!group) {
      group = { label, items: [] };
      skillGroups.push(group);
    }
    group.items.push(s);
  });
  const completedSkills = skills.filter((s) => s.done >= s.total).length;

  return (
    <Sidebar>
      <div className="settings-page">
        <header className="settings-header">
          <h1>{t("settings.settings")}</h1>
          <p>{t("settings.manage_your_profile_account_and")}</p>
        </header>

        <div className="settings-body">
          <nav className="settings-nav" aria-label={t("settings.settings_sections")}>
            {NAV.map((n) => (
              <a
                key={n.id}
                href={"#" + n.id}
                className={
                  "settings-nav-link" + (active === n.id ? " is-active" : "")
                }
                aria-current={active === n.id ? "true" : undefined}
              >
                {t("nav." + n.id)}
              </a>
            ))}
          </nav>

          <div className="settings-content">
            {/* ---------------- Profile ---------------- */}
            <section id="profile" className="settings-section">
              <h2>{t("settings.profile")}</h2>
              <p className="settings-section-text">{t("settings.this_is_how_you_appear")}</p>
              <div className="settings-card">
                <div className="settings-avatar-row">
                  <div className="settings-avatar">
                    {avatar ? <img src={avatar} alt={t("settings.your_profile")} /> : initial}
                  </div>
                  <div className="settings-avatar-actions">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="settings-file"
                      onChange={onAvatarPick}
                      aria-label={t("settings.upload_photo")}
                    />
                    <button
                      type="button"
                      className="settings-btn"
                      disabled={busy === "avatar"}
                      onClick={() => fileRef.current && fileRef.current.click()}
                    >
                      {busy === "avatar" ? t("Uploading...") : t("Upload photo")}
                    </button>
                    <button
                      type="button"
                      className="settings-btn-text"
                      disabled={!avatar || busy === "avatar"}
                      onClick={removeAvatar}
                    >{t("settings.remove")}</button>
                  </div>
                </div>

                <form onSubmit={saveProfile}>
                  <div className="settings-grid">
                    <div className="settings-field">
                      <label htmlFor="full-name">{t("settings.full_name")}</label>
                      <input
                        id="full-name"
                        type="text"
                        maxLength={80}
                        value={form.full_name}
                        onChange={setField("full_name")}
                      />
                    </div>
                    <div className="settings-field">
                      <label htmlFor="username">{t("settings.username")}</label>
                      <input
                        id="username"
                        type="text"
                        maxLength={20}
                        placeholder={t("settings.username_2")}
                        value={form.username}
                        onChange={setField("username")}
                      />
                    </div>
                    <div className="settings-field settings-wide">
                      <label htmlFor="email">{t("settings.email")}</label>
                      <input
                        id="email"
                        type="email"
                        value={(user && user.email) || ""}
                        readOnly
                      />
                      <span className="settings-field-hint">{t("settings.only_you_can_see_this")}</span>
                    </div>
                    <div className="settings-field settings-wide">
                      <label htmlFor="bio">{t("settings.about_me")}</label>
                      <textarea
                        id="bio"
                        rows={3}
                        maxLength={300}
                        placeholder={t("settings.tell_others_a_little_about")}
                        value={form.bio}
                        onChange={setField("bio")}
                      />
                      <span className="settings-field-hint">
                        {form.bio.length} / 300
                      </span>
                    </div>
                    <div className="settings-field">
                      <label htmlFor="country">{t("settings.country")}</label>
                      <input
                        id="country"
                        type="text"
                        maxLength={60}
                        placeholder={t("settings.azerbaijan")}
                        value={form.country}
                        onChange={setField("country")}
                      />
                    </div>
                  </div>

                  <h3 className="settings-subtitle">{t("settings.links")}</h3>
                  <div className="settings-grid">
                    {LINKS.map((l) => (
                      <div className="settings-field" key={l.id}>
                        <label htmlFor={"link-" + l.id}>{t(l.label)}</label>
                        <input
                          id={"link-" + l.id}
                          type="text"
                          inputMode="url"
                          placeholder={t(l.placeholder)}
                          value={form[l.id]}
                          onChange={setField(l.id)}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="settings-footer">
                    <Notice notice={notice} area="profile" />
                    <button
                      type="submit"
                      className="settings-primary"
                      disabled={!loaded || busy === "profile"}
                    >
                      {busy === "profile" ? t("Saving...") : t("Save changes")}
                    </button>
                  </div>
                </form>
              </div>

              <div className="settings-card">
                <div className="settings-skills-head">
                  <h3 className="settings-skills-title">{t("settings.skills_learning")}</h3>
                  <span className="settings-skills-count">
                    {skills.length === 0
                      ? t("No skills yet")
                      : `${completedSkills} completed · ${skills.length - completedSkills} in progress`}
                  </span>
                </div>
                <p className="settings-skills-text">{t("settings.built_automatically_from_the_lessons")}</p>

                {skills.length === 0 && (
                  <p className="settings-hint">{t("settings.finish_your_first_lesson_and")}</p>
                )}

                {skillGroups.map((g) => (
                  <div className="settings-skill-group" key={g.label}>
                    <h4>{t(g.label)}</h4>
                    {g.items.map((s) => {
                      const pct = Math.round((s.done / s.total) * 100);
                      const complete = s.done >= s.total;
                      return (
                        <div
                          className="settings-skill"
                          key={s.field + s.track + s.stage}
                        >
                          <div className="settings-skill-top">
                            <span className="settings-skill-name">
                              {t(s.stage)}
                            </span>
                            {complete ? (
                              <span className="settings-chip">{t("settings.completed")}</span>
                            ) : (
                              <span className="settings-skill-count">
                                {s.done} / {s.total} {t("lessons")}
                              </span>
                            )}
                          </div>
                          <div
                            className="settings-skill-bar"
                            role="progressbar"
                            aria-label={t(s.stage)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={pct}
                          >
                            <div
                              className="settings-skill-fill"
                              style={{ width: pct + "%" }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>

            {/* ---------------- Account ---------------- */}
            <section id="account" className="settings-section">
              <h2>{t("settings.account")}</h2>
              <p className="settings-section-text">{t("settings.sign_in_details_and_account")}</p>
              <div className="settings-card">
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.show_on_board")}</h4>
                    <p>
                      {t("settings.show_on_board_text")}
                    </p>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      aria-label={t("settings.show_on_board")}
                      checked={showOnBoard}
                      disabled={!loaded}
                      onChange={toggleBoard}
                    />
                    <span className="settings-slider" />
                  </label>
                </div>
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("Who can message me")}</h4>
                    <p>
                      {t("Chosen people can start a chat with you. Chats you already have are not affected. Blocked users can never message you.")}
                    </p>
                  </div>
                  <select
                    aria-label={t("Who can message me")}
                    value={dmPrivacy}
                    disabled={!loaded}
                    onChange={changeDmPrivacy}
                  >
                    <option value="mutual">{t("People I follow back")}</option>
                    <option value="everyone">{t("Everyone")}</option>
                    <option value="nobody">{t("Nobody")}</option>
                  </select>
                </div>
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("Show when I am online")}</h4>
                    <p>{t("Other people can see a green dot while you are using DevUp.")}</p>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      aria-label={t("Show when I am online")}
                      checked={showOnlineState}
                      disabled={!loaded}
                      onChange={toggleOnline}
                    />
                    <span className="settings-slider" />
                  </label>
                </div>
                <Notice notice={notice} area="privacy" />
              </div>
              <div className="settings-card">
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("Show IT news on the dashboard")}</h4>
                    <p>{t("Today's top tech stories appear on your dashboard and are replaced every day.")}</p>
                  </div>
                  <label className="settings-switch">
                    <input
                      type="checkbox"
                      aria-label={t("Show IT news on the dashboard")}
                      checked={showNews}
                      disabled={!loaded}
                      onChange={toggleNews}
                    />
                    <span className="settings-slider" />
                  </label>
                </div>
                <Notice notice={notice} area="news" />
              </div>
              <div className="settings-card">
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.email")}</h4>
                    <p>{(user && user.email) || "..."}</p>
                  </div>
                  <button
                    type="button"
                    className="settings-btn"
                    onClick={() => togglePanel("email")}
                  >
                    {panel === "email" ? t("Cancel") : t("Change email")}
                  </button>
                </div>
                {panel === "email" && (
                  <form className="settings-inline" onSubmit={changeEmail}>
                    <div className="settings-field">
                      <label htmlFor="new-email">{t("settings.new_email")}</label>
                      <input
                        id="new-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        autoComplete="email"
                      />
                    </div>
                    <Notice notice={notice} area="email" />
                    <button
                      type="submit"
                      className="settings-primary"
                      disabled={busy === "email"}
                    >
                      {busy === "email" ? t("Sending...") : t("Update email")}
                    </button>
                  </form>
                )}

                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.password")}</h4>
                    <p>{t("settings.choose_a_strong_password_you")}</p>
                  </div>
                  <button
                    type="button"
                    className="settings-btn"
                    onClick={() => togglePanel("password")}
                  >
                    {panel === "password" ? t("Cancel") : hasPassword ? t("Change password") : t("Create password")}
                  </button>
                </div>
                {panel === "password" && (
                  <form className="settings-inline" onSubmit={changePassword}>
                    {hasPassword ? (
                      <>
                    <div className="settings-field">
                      <label htmlFor="current-password">{t("settings.current_password")}</label>
                      <input
                        id="current-password"
                        type="password"
                        value={pwCurrent}
                        onChange={(e) => setPwCurrent(e.target.value)}
                        autoComplete="current-password"
                      />
                    </div>
                    <a className="settings-link-small" href="/forgot-password">{t("settings.forgot_your_current_password")}</a>
                      </>
                    ) : (
                      <p className="settings-hint">{t("You sign in with Google or GitHub. Create a password to also log in with your email.")}</p>
                    )}
                    <div className="settings-grid settings-grid-tight">
                      <div className="settings-field">
                        <label htmlFor="new-password">{t("settings.new_password")}</label>
                        <input
                          id="new-password"
                          type="password"
                          value={pwNew}
                          onChange={(e) => setPwNew(e.target.value)}
                          autoComplete="new-password"
                        />
                      </div>
                      <div className="settings-field">
                        <label htmlFor="repeat-password">{t("settings.repeat_password")}</label>
                        <input
                          id="repeat-password"
                          type="password"
                          value={pwRepeat}
                          onChange={(e) => setPwRepeat(e.target.value)}
                          autoComplete="new-password"
                        />
                      </div>
                    </div>
                    {pwNeedsCode && (
                      <div className="settings-field">
                        <label htmlFor="password-code">{t("Code from the email")}</label>
                        <input id="password-code" inputMode="numeric" autoComplete="one-time-code" value={pwCode} onChange={(e) => setPwCode(e.target.value)} />
                      </div>
                    )}
                    <Notice notice={notice} area="password" />
                    <button
                      type="submit"
                      className="settings-primary"
                      disabled={busy === "password"}
                    >
                      {busy === "password" ? t("Saving...") : hasPassword ? t("Update password") : t("Create password")}
                    </button>
                  </form>
                )}

                {CONNECTED.map((c) => {
                  const identity = identities.find(
                    (i) => i.provider === c.provider,
                  );
                  return (
                    <div className="settings-row" key={c.name}>
                      <div className="settings-row-text">
                        <h4>
                          {t(c.name)}{" "}
                          {identity && (
                            <span className="settings-chip">{t("settings.connected")}</span>
                          )}
                        </h4>
                        <p>{t(c.text)}</p>
                      </div>
                      {identity ? (
                        <button
                          type="button"
                          className="settings-btn"
                          disabled={identities.length < 2}
                          title={
                            identities.length < 2
                              ? t("This is your only sign-in method")
                              : undefined
                          }
                          onClick={() => disconnectProvider(identity)}
                        >{t("settings.disconnect")}</button>
                      ) : (
                        <button
                          type="button"
                          className="settings-btn"
                          onClick={() => connectProvider(c.provider)}
                        >{t("settings.connect")}</button>
                      )}
                    </div>
                  );
                })}
                <Notice notice={notice} area="connected" />

                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>
                      {t("Two-factor authentication")}{" "}
                      {mfaFactor && <span className="settings-chip">On</span>}
                    </h4>
                    <p>{t("settings.ask_for_a_code_from")}</p>
                  </div>
                  {mfaFactor ? (
                    <button
                      type="button"
                      className="settings-btn"
                      disabled={busy === "mfa"}
                      onClick={disableMfa}
                    >{t("settings.turn_off")}</button>
                  ) : (
                    !mfaSetup && (
                      <button
                        type="button"
                        className="settings-btn"
                        disabled={busy === "mfa"}
                        onClick={startMfa}
                      >{t("settings.enable")}</button>
                    )
                  )}
                </div>
                {mfaSetup && (
                  <form className="settings-inline" onSubmit={confirmMfa}>
                    <ol className="settings-steps">
                      <li>{t("settings.install_an_authenticator_app_google")}</li>
                      <li>{t("settings.scan_this_qr_code_with")}</li>
                      <li>{t("settings.enter_the_6_digit_code")}</li>
                    </ol>
                    <img
                      className="settings-qr"
                      src={mfaSetup.qr}
                      alt={t("settings.qr_code_for_your_authenticator")}
                      width="180"
                      height="180"
                    />
                    <div className="settings-secret">
                      <span>{t("settings.can_t_scan_enter_this")}</span>
                      <code>{mfaSetup.secret}</code>
                      <button
                        type="button"
                        className="settings-btn"
                        onClick={copySecret}
                      >{t("settings.copy_key")}</button>
                    </div>
                    <p className="settings-warn">{t("settings.save_this_key_somewhere_safe")}</p>
                    <div className="settings-field">
                      <label htmlFor="mfa-code">{t("settings.6_digit_code")}</label>
                      <input
                        id="mfa-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                      />
                    </div>
                    <div className="settings-inline-actions">
                      <button
                        type="submit"
                        className="settings-primary"
                        disabled={busy === "mfa"}
                      >
                        {busy === "mfa" ? t("Checking...") : t("Turn on")}
                      </button>
                      <button
                        type="button"
                        className="settings-btn"
                        onClick={cancelMfa}
                      >{t("settings.cancel")}</button>
                    </div>
                  </form>
                )}
                <Notice notice={notice} area="mfa" />
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.sign_out_of_all_devices")}</h4>
                    <p>{t("settings.you_ll_need_to_sign")}</p>
                  </div>
                  <button
                    type="button"
                    className="settings-btn"
                    onClick={signOutEverywhere}
                  >{t("settings.sign_out_everywhere")}</button>
                </div>
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.export_your_data")}</h4>
                    <p>{t("settings.download_a_copy_of_your")}</p>
                  </div>
                  <button
                    type="button"
                    className={
                      "settings-btn" +
                      (exportState === "done" ? " settings-btn-done" : "") +
                      (exportState === "error" ? " settings-btn-fail" : "")
                    }
                    onClick={exportData}
                    disabled={exportState === "preparing"}
                  >
                    {exportState === "preparing" && t("Preparing…")}
                    {exportState === "done" && t("✓ Downloaded")}
                    {exportState === "error" && t("Failed, try again")}
                    {exportState === "idle" && t("Download my data")}
                  </button>
                </div>
                <Notice notice={notice} area="account" />
              </div>

              <div className="settings-card settings-danger">
                <h3 className="settings-danger-title">{t("settings.danger_zone")}</h3>
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.reset_progress")}</h4>
                    <p>{t("settings.clear_all_lesson_progress_and")}</p>
                  </div>
                  <button
                    type="button"
                    className="settings-btn-danger"
                    onClick={() => setConfirm("reset")}
                  >{t("settings.reset_progress")}</button>
                </div>
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("settings.delete_account")}</h4>
                    <p>{t("settings.permanently_delete_your_account_and")}</p>
                  </div>
                  <button
                    type="button"
                    className="settings-btn-danger-solid"
                    onClick={() => setConfirm("delete")}
                  >{t("settings.delete_account")}</button>
                </div>
                <Notice notice={notice} area="danger" />
              </div>
            </section>

            {/* ---------------- Known topics ---------------- */}
            <section id="topics" className="settings-section">
              <h2>{t("Topics you already know")}</h2>
              <p className="settings-section-text">{t("Marked topics are optional and never block the next one.")}</p>
              <div className="settings-card">
                <div className="settings-row">
                  <div className="settings-row-text">
                    <h4>{t("Your topics")}</h4>
                    <p>{t("Tick or untick the units you know well.")}</p>
                  </div>
                  <a className="settings-link" href="/secondsignup?edit=known">{t("Change")}</a>
                </div>
              </div>
            </section>

            {/* ---------------- Language ---------------- */}
            {LANGUAGE_ENABLED && (
            <section id="language" className="settings-section">
              <h2>{t("settings.language")}</h2>
              <p className="settings-section-text">{t("settings.choose_the_language_devup_uses")}</p>
              <div className="settings-card">
                <div className="settings-field settings-narrow">
                  <label htmlFor="language-select">{t("settings.display_language")}</label>
                  <select id="language-select" value={lang} onChange={(e) => setLang(e.target.value)}>
                    <option value="en">{t("English")}</option>
                    <option value="az">{t("Azərbaycanca")}</option>
                    <option value="ru">Русский</option>
                    <option value="tr">Türkçe</option>
                  </select>
                </div>
                <p className="settings-hint">{t("language.hint")}</p>
                <p className="settings-hint">
                  {t("language.missing")}{" "}
                  <a
                    className="settings-hint-link"
                    href={
                      "https://mail.google.com/mail/?" +
                      new URLSearchParams({
                        view: "cm",
                        fs: "1",
                        to: "devup.team.az@gmail.com",
                        su: "Language request",
                        body: "Hello DevUp team,\n\nI would like DevUp to be available in this language: \n\nThank you.",
                      }).toString()
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("language.missing_link")}
                  </a>
                </p>
              </div>
            </section>
            )}

            {/* ---------------- Appearance ---------------- */}
            <section id="appearance" className="settings-section">
              <h2>{t("settings.appearance")}</h2>
              <p className="settings-section-text">{t("settings.pick_how_devup_looks_for")}</p>
              <div className="settings-card">
                <div
                  className="settings-themes"
                  role="radiogroup"
                  aria-label={t("settings.theme")}
                >
                  {THEMES.map((th) => (
                    <label className="settings-theme" key={th.id}>
                      <input
                        type="radio"
                        name="theme"
                        value={th.id}
                        checked={theme === th.id}
                        onChange={() => setTheme(th.id)}
                      />
                      <span className={"settings-theme-preview is-" + th.id}>
                        <span className="settings-theme-bar" />
                        <span className="settings-theme-line" />
                        <span className="settings-theme-line is-short" />
                      </span>
                      <span className="settings-theme-name">
                        {t("theme." + th.id)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <DevBotSettings />
              <BreakSettings />
            </section>

            {/* ---------------- Notifications ---------------- */}
            <section id="notifications" className="settings-section">
              <h2>{t("settings.notifications")}</h2>
              <p className="settings-section-text">{t("settings.choose_what_we_email_you")}</p>
              <div className="settings-card">
                {NOTIFICATIONS.map((n) => (
                  <div className="settings-row" key={n.id}>
                    <div className="settings-row-text">
                      <h4>{t(n.title)}</h4>
                      <p>{t(n.text)}</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        aria-label={t(n.title)}
                        checked={!!prefs[n.id]}
                        disabled={!loaded}
                        onChange={() => togglePref(n.id)}
                      />
                      <span className="settings-slider" />
                    </label>
                  </div>
                ))}
                <Notice notice={notice} area="notifications" />
              </div>
              <RestDays />
              <DownloadApp />
            </section>

            {/* ---------------- Privacy ---------------- */}
            <section id="privacy" className="settings-section">
  <h2>{t("settings.privacy")}</h2>
  <p className="settings-section-text">{t("settings.how_devup_works_and_how")}</p>
  <div className="settings-card">
    {LEGAL_DOCS.map((d) => (
      <div className="settings-row" key={d.id}>
        <div className="settings-row-text">
          <h4>{t(d.name)}</h4>
          <p>
            {t("Version")} {t(d.version)} {t("· Updated")} {t(d.updated)}
          </p>
        </div>
        <button
          type="button"
          className="settings-link"
          onClick={() => setLegalDoc(d)}
        >{t("settings.read")}</button>
      </div>
    ))}
    <p className="settings-hint">{t("settings.you_can_download_or_delete")}</p>
  </div>
</section>
          </div>
        </div>
      </div>

      {confirm === "reset" && (
        <ConfirmModal
          title={t("settings.reset_your_progress")}
          text="All lesson progress, quiz results and project submissions will be cleared. Your certificates, notes and account stay. This cannot be undone."
          confirmLabel="Reset progress"
          busy={busy === "reset"}
          onConfirm={runReset}
          onCancel={closeConfirm}
        />
      )}
      {confirm === "delete" && (
        <ConfirmModal
          title={t("settings.delete_your_account")}
          text="Your account and everything you created on DevUp (progress, notes, posts, certificates) will be permanently deleted. This cannot be undone."
          confirmLabel="Delete account"
          phrase="DELETE"
          typed={typed}
          onType={setTyped}
          busy={busy === "delete"}
          onConfirm={runDelete}
          onCancel={closeConfirm}
        />
      )}
      {legalDoc && (
        <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
      )}
    </Sidebar>
  );
}

import { useLocation, useNavigate } from "react-router-dom";
import { isDesktop } from "./desktop.js";
import { useT } from "./i18n/useT";
import "./DesktopBack.css";

// The desktop window has no browser bar, so it gets its own back button.
export default function DesktopBack() {
  const { t } = useT();
  const navigate = useNavigate();
  // the router numbers its history entries; 0 is the first page (and the log-in screen is a start too)
  const { pathname } = useLocation();
  if (!isDesktop || pathname === "/login" || !(window.history.state?.idx > 0)) return null;
  return (
    <button type="button" className="desk-back" onClick={() => navigate(-1)} aria-label={t("Back")} title={t("Back") + " (Alt + ←)"}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
    </button>
  );
}

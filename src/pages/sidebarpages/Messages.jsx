import { Link } from "react-router-dom";
import Sidebar from "../Sidebar";
import { useT } from "../../i18n/useT";
import "./Messages.css";

// Phase 1 placeholder. Chats, groups, seen/typing indicators and file sharing
// are built in the next phases.
export default function Messages() {
  const { t } = useT();
  return (
    <Sidebar>
      <div className="msg-page">
        <div className="msg-empty">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" />
          </svg>
          <h1>{t("Messages")}</h1>
          <p>{t("Chats and groups are coming soon. For now you can find people and follow them on their profiles.")}</p>
          <Link className="msg-btn" to="/profile">
            {t("Go to Profile")}
          </Link>
        </div>
      </div>
    </Sidebar>
  );
}

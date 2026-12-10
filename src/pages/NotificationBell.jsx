import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseclient.js";
import { openDaily } from "./dailyApi.js";
import "./NotificationBell.css";
import { useT } from "../i18n/useT";

const TYPE_LABEL = {
  reply: "Answer",
  lesson: "New lesson",
  reminder: "Reminder",
  update: "News",
  social: "Social",
  jobs: "Jobs",
};

const TYPE_ROUTE = {
  reply: "/community",
  lesson: "/lessons",
  reminder: "/lessons",
  update: null,
    jobs: "/careers",

};

function fmtTime(iso) {
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationBell() {
  const { t } = useT();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let channel = null;

    async function load() {
      const { data } = await supabase
        .from("notifications")
        .select("id, type, title, body, data, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (!cancelled) setItems(data || []);
    }

    async function init() {
      const { data } = await supabase.auth.getSession();
      const uid = data.session && data.session.user.id;
      if (!uid || cancelled) return;
      await load();
      if (cancelled) return;
      channel = supabase
        .channel("notif-" + uid)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: "user_id=eq." + uid,
          },
          (payload) => {
            setItems((prev) => [payload.new, ...prev].slice(0, 30));
          },
        )
        .subscribe();
    }

    init();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrap.current && !wrap.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unread = items.filter((n) => !n.read_at).length;

  async function markAll() {
    if (unread === 0) return;
    const stamp = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: stamp })));
    await supabase.rpc("mark_notifications_read");
  }

  async function openItem(n) {
    if (!n.read_at) {
      const stamp = new Date().toISOString();
      setItems((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, read_at: stamp } : x)),
      );
      await supabase.rpc("mark_notifications_read", { p_ids: [n.id] });
    }
    if (n.data && n.data.kind === "wrapped") {
      setOpen(false);
      navigate("/achievements?wrapped=1");
      return;
    }
    if (n.data && n.data.kind === "daily_challenge") {
      setOpen(false);
      openDaily();
      return;
    }
    const link = n.data && n.data.link;
    const route =
      typeof link === "string" && link.startsWith("/") && !link.startsWith("//")
        ? link
        : TYPE_ROUTE[n.type];
    if (route) {
      setOpen(false);
      navigate(route);
    }
  }

  return (
    <div className="notif-wrap" ref={wrap}>
      <button
        type="button"
        className="notif-btn"
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : t("Notifications")
        }
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" className="notif-icon" aria-hidden="true">
          <path d="M6 9a6 6 0 0112 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20a2 2 0 004 0" />
        </svg>
        {unread > 0 && (
          <span className="notif-badge">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>

      {open && (
        <div className="notif-panel" role="region" aria-label={t("notificationbell.notifications")}>
          <div className="notif-head-row">
            <b>{t("notificationbell.notifications")}</b>
            <button
              type="button"
              className="notif-markall"
              onClick={markAll}
              disabled={unread === 0}
            >{t("notificationbell.mark_all_as_read")}</button>
          </div>

          {items.length === 0 ? (
            <p className="notif-empty">{t("notificationbell.you_are_all_caught_up")}</p>
          ) : (
            <ul className="notif-list">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={"notif-item" + (n.read_at ? "" : " is-unread")}
                    onClick={() => openItem(n)}
                  >
                    <span className="notif-dot" aria-hidden="true" />
                    <span className="notif-text">
                      <span className="notif-title">{t(n.title)}</span>
                      {n.body && <span className="notif-body">{t(n.body)}</span>}
                      <span className="notif-meta">
                        {TYPE_LABEL[n.type] || t("Notification")} ·{" "}
                        {fmtTime(n.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
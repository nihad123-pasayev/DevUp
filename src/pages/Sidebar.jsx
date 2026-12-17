import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Logo from "../Logo";
import { supabase } from "../supabaseclient.js";
import { startPresence, stopPresence } from "../presence.js";
import "./Sidebar.css";
import { useCosmetics } from "../shop/cosmetics.js";
import Badge from "../shop/Badge.jsx";
import Name from "../shop/Name.jsx";
import { useT } from "../i18n/useT";
import { openDaily, loadDaily, DAILY_CHANGED } from "./dailyApi.js";

const MENU = [
  {
    items: [
      {
        label: "Dashboard",
        to: "/dashboard",
        icon: (
          <>
            <rect x="3" y="3" width="7" height="9" rx="1.5" />
            <rect x="14" y="3" width="7" height="5" rx="1.5" />
            <rect x="14" y="12" width="7" height="9" rx="1.5" />
            <rect x="3" y="16" width="7" height="5" rx="1.5" />
          </>
        ),
      },
      {
        label: "Daily challenges",
        action: "daily",
        icon: (
          <>
            <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
          </>
        ),
      },
      {
        label: "Simulator",
        to: "/simulator",
        icon: (
          <>
            <rect x="3" y="4" width="18" height="12" rx="2" />
            <path d="M8 20h8M12 16v4" />
          </>
        ),
      },
    ],
  },
  {
    title: "Learn",
    items: [
      {
        label: "Lessons",
        to: "/lessons",
        icon: (
          <>
            <path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z" />
            <path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />
          </>
        ),
      },
      {
        label: "Projects",
        to: "/projects",
        icon: (
          <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
        ),
      },
      {
        label: "Resources",
        to: "/resources",
        icon: (
          <path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1 1M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1-1" />
        ),
      },
      {
        label: "Careers",
        to: "/careers",
        icon: (
          <>
            <rect x="3" y="7" width="18" height="13" rx="2" />
            <path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18" />
          </>
        ),
      },
    ],
  },
  {
    title: "Social",
    items: [
      {
        label: "Community",
        to: "/community",
        icon: (
          <path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 11a4 4 0 100-8 4 4 0 000 8zM21 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
        ),
      },
      {
        label: "Articles",
        to: "/articles",
        match: ["/articles"],
        icon: (
          <>
            <path d="M5 3h14v18H5z" />
            <path d="M8 8h8M8 12h8M8 16h5" />
          </>
        ),
      },
      {
        label: "Feed",
        to: "/feed",
        icon: (
          <>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18M9 21V9" />
          </>
        ),
      },
      {
        label: "Messages",
        to: "/messages",
        icon: <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" />,
      },
      {
        label: "Profile",
        to: "/profile",
        match: ["/profile", "/u"],
        icon: (
          <>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0116 0" />
          </>
        ),
      },
    ],
  },
  {
    title: "My space",
    items: [
      {
        label: "Notes",
        to: "/notes",
        icon: (
          <path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6M8 13h8M8 17h5" />
        ),
      },
      {
        label: "My Mistakes",
        to: "/mistakes",
        icon: <path d="M12 3a9 9 0 100 18 9 9 0 000-18zM9 9l6 6M15 9l-6 6" />,
      },
      {
        label: "Saved",
        to: "/saved",
        icon: <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />,
      },
      {
        label: "Achievements",
        to: "/achievements",
        icon: (
          <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3" />
        ),
      },
      {
        label: "Shop",
        to: "/shop",
        icon: (
          <path d="M5 8h14l-1 12a1 1 0 01-1 1H7a1 1 0 01-1-1zM9 8V7a3 3 0 016 0v1" />
        ),
      },
      {
        label: "Certificates",
        to: "/certificates",
        icon: (
          <>
            <circle cx="12" cy="9" r="6" />
            <path d="M8.5 14.5L7 22l5-3 5 3-1.5-7.5" />
          </>
        ),
      },
    ],
  },
  {
    title: "Account",
    items: [
      {
        label: "Settings",
        to: "/settings",
        icon: (
          <>
            <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="8" cy="17" r="2" />
          </>
        ),
      },
      {
        label: "Help",
        to: "/help",
        icon: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01" />
          </>
        ),
      },
    ],
  },
];

// Every page draws its own sidebar, so the menu's scroll position is kept here
let menuScroll = 0;
const restoreMenuScroll = (el) => {
  if (el) el.scrollTop = menuScroll;
};
const saveMenuScroll = (e) => {
  menuScroll = e.currentTarget.scrollTop;
};

function Icon({ children }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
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
export default function DashboardLayout({ children }) {
  const { t } = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [user, setUser] = useState(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [open, setOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const worn = useCosmetics();
  const [unread, setUnread] = useState(0);
  const [dailyLeft, setDailyLeft] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate("/login");
      else setUser(data.session.user);
    });
  }, [navigate]);

  useEffect(() => {
    if (!user) return;
    let off = false;
    supabase
      .from("profiles")
      .select("avatar_url, show_online")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (off) return;
        setAvatarUrl(data?.avatar_url ?? null);
        startPresence(user.id, data?.show_online ?? true);
      });
    return () => {
      off = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let off = false;
    let timer;
    const load = async () => {
      const { data, error } = await supabase.rpc("get_unread_count");
      if (!off && !error) setUnread(Number(data) || 0);
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    load();
    const ch = supabase
      .channel(`unread-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, soon)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members" }, soon)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "conversation_members" }, soon)
      .subscribe();
    window.addEventListener("devup:unread", soon);
    return () => {
      off = true;
      clearTimeout(timer);
      window.removeEventListener("devup:unread", soon);
      supabase.removeChannel(ch);
    };
  }, [user]);

  // Tasks left in today's daily challenges (badge on the sidebar button)
  useEffect(() => {
    if (!user) return undefined;
    let off = false;
    const refresh = () =>
      loadDaily().then((d) => {
        if (!off && d) setDailyLeft((d.items || []).filter((i) => !i.done).length);
      });
    refresh();
    window.addEventListener(DAILY_CHANGED, refresh);
    return () => {
      off = true;
      window.removeEventListener(DAILY_CHANGED, refresh);
    };
  }, [user]);

  useEffect(() => {
    if (!confirmLogout) return;
    const onKey = (e) => e.key === "Escape" && setConfirmLogout(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmLogout]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!user) return null;

  const fullName =
    user.user_metadata?.full_name ??
    user.user_metadata?.name ??
    user.email.split("@")[0];
  const firstName = fullName.split(" ")[0];

  const isActive = (it) =>
    (it.match ?? [it.to]).some((p) => pathname === p || pathname.startsWith(p + "/"));

  const handleLogout = async () => {
    stopPresence();
    // yalnız bu cihazdan çıx; "hər yerdən çıx" Settings-dədir
    await supabase.auth.signOut({ scope: "local" });
    navigate("/");
  };

  const logoutIcon = (
    <Icon>
      <path d="M9 4H5a1 1 0 00-1 1v14a1 1 0 001 1h4M16 8l4 4-4 4M20 12H9" />
    </Icon>
  );

  return (
    <div className={"dash" + (open ? " open" : "")}>
      <aside className="side">
        <Link className="brand" to="/">
          <Logo />
          <BrandText />
        </Link>

        <div
          className="menu"
          role="navigation"
          aria-label={t("sidebar.main")}
          ref={restoreMenuScroll}
          onScroll={saveMenuScroll}
        >
          {MENU.map((group, gi) => (
            <div className="group" key={gi}>
              {group.title && <p className="gt">{t(group.title)}</p>}
              {group.items.map((it) =>
                it.action ? (
                  <button
                    className="mi mi-btn"
                    data-tour={"nav-" + it.action}
                    key={it.label}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (it.action === "daily") openDaily();
                    }}
                  >
                    <Icon>{t(it.icon)}</Icon>
                    {t(it.label)}
                    {it.action === "daily" && dailyLeft > 0 && (
                      <em className="mi-badge" aria-label={`${dailyLeft} tasks left today`}>
                        {dailyLeft}
                      </em>
                    )}
                  </button>
                ) : (
                <Link
                  className={`mi${isActive(it) ? " on" : ""}`}
                  key={it.label}
                  to={it.to}
                  onClick={() => setOpen(false)}
                >
                  <Icon>{t(it.icon)}</Icon>
                  {t(it.label)}
                  {it.to === "/messages" && unread > 0 && (
                    <em className="mi-badge" aria-label={`${unread} unread`}>
                      {unread > 99 ? "99+" : unread}
                    </em>
                  )}
                </Link>
                ),
              )}
            </div>
          ))}
        </div>

        <div className="me">
          <Link className="user" to="/profile" onClick={() => setOpen(false)}>
            <span className={worn.frame ? "cz-frame me-frame " + worn.frame : "me-frame"}>
              <div className="av">
                {avatarUrl ? <img src={avatarUrl} alt="" /> : firstName[0].toUpperCase()}
              </div>
            </span>
            <div>
              <b>
                <Name color={worn.namecolor}>{t(firstName)}</Name>
                <Badge id={worn.badge} size={16} />
              </b>
              <span>{t("sidebar.learner")}</span>
            </div>
          </Link>
          <button
            className="out"
            type="button"
            onClick={() => setConfirmLogout(true)}
          >
            {logoutIcon}
            {t("Log out")}
          </button>
        </div>
      </aside>

      <header className="topbar">
        <div className="top-left">
          <button
            className="menu-btn"
            type="button"
            aria-label={t("sidebar.open_menu")}
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Icon>
              <path d="M4 6h16M4 12h16M4 18h16" />
            </Icon>
          </button>
          <Link className="brand" to="/">
            <Logo />
            <BrandText />
          </Link>
        </div>
        <button
          className="out"
          type="button"
          onClick={() => setConfirmLogout(true)}
        >
          {logoutIcon}
          {t("Log out")}
        </button>
      </header>

      {open && <div className="side-bg" onClick={() => setOpen(false)} />}

      <main className="main">{children}</main>

      {confirmLogout && (
        <div className="out-bg" onClick={() => setConfirmLogout(false)}>
          <div
            className="out-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="out-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="out-title">{t("sidebar.log_out")}</h2>
            <p>{t("sidebar.are_you_sure_you_want")}</p>
            <div className="out-actions">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmLogout(false)}
              >
                {t("sidebar.cancel")}
              </button>
              <button className="out-yes" type="button" onClick={handleLogout}>
                {t("sidebar.yes_log_out")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

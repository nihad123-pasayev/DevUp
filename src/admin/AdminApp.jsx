import { useEffect, useState } from "react";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import Logo from "../Logo";
import { supabase } from "../supabaseclient";
import { startPresence, stopPresence } from "../presence";
import {
  LuActivity, LuAward, LuLifeBuoy, LuBookOpen, LuChartColumn, LuEye, LuInbox, LuLayoutDashboard, LuLibrary, LuLightbulb, LuLogOut, LuMail,
  LuMegaphone, LuNewspaper, LuMenu, LuShieldCheck, LuSlidersHorizontal, LuUserX, LuUsers,
} from "react-icons/lu";
import "./Admin.css";
import AdminLogin from "./AdminLogin";
import AdminLock from "./AdminLock";
import { isUnlocked, setUnlocked } from "./tabLock";
import Certificates from "./pages/Certificates";
import Support from "./pages/Support";
import Overview from "./pages/Overview";
import Users from "./pages/Users";
import UserPage from "./pages/UserPage";
import Left from "./pages/Left";
import Inbox from "./pages/Inbox";
import Mails from "./pages/Mails";
import Content from "./pages/Content";
import Resources from "./pages/Resources";
import ProjectIdeas from "./pages/ProjectIdeas";
import Moderation from "./pages/Moderation";
import Articles from "./pages/Articles";
import Announce from "./pages/Announce";
import Manage from "./pages/Manage";
import Stats from "./pages/Stats";
import Visitors from "./pages/Visitors";
import System from "./pages/System";

const PAGES = [
  ["People", [["/", "Overview", Overview, LuLayoutDashboard], ["/users", "Users", Users, LuUsers], ["/certificates", "Certificates", Certificates, LuAward], ["/left", "Deleted accounts", Left, LuUserX]]],
  ["Messages", [["/inbox", "Inbox", Inbox, LuInbox], ["/mails", "Mails", Mails, LuMail], ["/support", "Support mail", Support, LuLifeBuoy], ["/announce", "Announcements", Announce, LuMegaphone]]],
  ["Site", [["/content", "Content", Content, LuBookOpen], ["/resources", "Resources", Resources, LuLibrary], ["/ideas", "Project ideas", ProjectIdeas, LuLightbulb], ["/moderation", "Moderation", Moderation, LuShieldCheck], ["/articles", "Articles", Articles, LuNewspaper], ["/manage", "Manage", Manage, LuSlidersHorizontal]]],
  ["Insights", [["/visitors", "Visitors", Visitors, LuEye], ["/stats", "Statistics", Stats, LuChartColumn], ["/system", "System", System, LuActivity]]],
];

function Shell({ user }) {
  const [open, setOpen] = useState(false);
  // listen to who is online without being counted
  useEffect(() => {
    startPresence(user.id, false);
    return stopPresence;
  }, [user.id]);

  const out = () => supabase.auth.signOut({ scope: "local" });

  const brand = (
    <span className="ad-brand">
      <Logo />
      <span>
        Dev<b>Up</b> <small>Admin</small>
      </span>
    </span>
  );

  // divs, not <nav>: the site-wide nav style would put the groups side by side
  return (
    <div className={"ad-shell" + (open ? " open" : "")}>
      <aside className="ad-side">
        {brand}
        <div className="ad-menu" role="navigation" aria-label="Admin">
          {PAGES.map(([title, items]) => (
            <div key={title}>
              <p>{title}</p>
              {items.map(([to, label, , Icon]) => (
                <NavLink className={({ isActive }) => "ad-mi" + (isActive ? " on" : "")} to={to} end={to === "/"} key={to} onClick={() => setOpen(false)}>
                  <Icon aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </div>
          ))}
        </div>
        <div className="ad-me">
          <small>{user.email}</small>
          <button type="button" onClick={out}>
            <LuLogOut aria-hidden="true" /> Log out
          </button>
        </div>
      </aside>
      <header className="ad-top">
        <button type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <LuMenu />
        </button>
        {brand}
        <button type="button" aria-label="Log out" onClick={out}>
          <LuLogOut />
        </button>
      </header>
      {open && <div className="ad-side-bg" onClick={() => setOpen(false)} />}
      <main className="ad-main">
        <Routes>
          {PAGES.flatMap(([, items]) => items).map(([path, , View]) => (
            <Route path={path} element={<View />} key={path} />
          ))}
          <Route path="/users/:id" element={<UserPage />} />
          <Route path="*" element={<Overview />} />
        </Routes>
      </main>
    </div>
  );
}

export default function AdminApp() {
  const [session, setSession] = useState(undefined);
  const [allowed, setAllowed] = useState(null);
  const [unlocked, setOpenState] = useState(isUnlocked);
  const userId = session?.user.id;

  useEffect(() => {
    document.title = "DevUp Admin";
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") setUnlocked(false);
      // the login form marks the tab as open just before the session arrives
      setOpenState(isUnlocked());
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    let off = false;
    supabase.rpc("is_admin").then(({ data }) => {
      if (!off) setAllowed({ id: userId, ok: data === true });
    });
    return () => {
      off = true;
    };
  }, [userId]);

  if (session === undefined) return null;
  if (!session) return <AdminLogin />;
  if (allowed?.id !== userId) return null;
  if (!allowed.ok)
    return (
      <div className="ad-gate">
        <div className="ad-card">
          <h1>No access</h1>
          <p>{session.user.email} is not an administrator.</p>
          <button type="button" onClick={() => supabase.auth.signOut({ scope: "local" })}>
            Log out
          </button>
        </div>
      </div>
    );
  if (!unlocked)
    return (
      <AdminLock
        onOpen={() => {
          setUnlocked(true);
          setOpenState(true);
        }}
      />
    );
  return (
    <BrowserRouter>
      <Shell user={session.user} />
    </BrowserRouter>
  );
}

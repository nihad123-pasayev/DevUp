import { useEffect, useState } from "react";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import logo from "/photos/logo.png";
import { supabase } from "../supabaseclient";
import { startPresence, stopPresence } from "../presence";
import "../pages/Sidebar.css";
import "./Admin.css";
import AdminLogin from "./AdminLogin";
import Overview from "./pages/Overview";
import Users from "./pages/Users";
import UserPage from "./pages/UserPage";
import Left from "./pages/Left";
import Inbox from "./pages/Inbox";
import Mails from "./pages/Mails";
import Content from "./pages/Content";
import Moderation from "./pages/Moderation";
import Announce from "./pages/Announce";
import Manage from "./pages/Manage";
import Stats from "./pages/Stats";
import System from "./pages/System";

const PAGES = [
  ["People", [["/", "Overview", Overview], ["/users", "Users", Users], ["/left", "Deleted accounts", Left]]],
  ["Messages", [["/inbox", "Inbox", Inbox], ["/mails", "Mails", Mails], ["/announce", "Announcements", Announce]]],
  ["Site", [["/content", "Content", Content], ["/moderation", "Moderation", Moderation], ["/manage", "Manage", Manage]]],
  ["Insights", [["/stats", "Statistics", Stats], ["/system", "System", System]]],
];

function Shell({ user }) {
  const [open, setOpen] = useState(false);
  // listen to who is online without being counted
  useEffect(() => {
    startPresence(user.id, false);
    return stopPresence;
  }, [user.id]);

  const out = () => supabase.auth.signOut({ scope: "local" });

  return (
    <div className={"dash" + (open ? " open" : "")}>
      <aside className="side">
        <div className="brand">
          <img src={logo} alt="" />
          <span>
            Dev<b>Up</b> <small>Admin</small>
          </span>
        </div>
        <nav className="menu" aria-label="Admin">
          {PAGES.map(([title, items]) => (
            <div className="group" key={title}>
              <p className="gt">{title}</p>
              {items.map(([to, label]) => (
                <NavLink className={({ isActive }) => "mi" + (isActive ? " on" : "")} to={to} end={to === "/"} key={to} onClick={() => setOpen(false)}>
                  {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="me">
          <p className="ad-mute">{user.email}</p>
          <button className="out" type="button" onClick={out}>
            Log out
          </button>
        </div>
      </aside>
      <header className="topbar">
        <button className="menu-btn" type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          ☰
        </button>
        <b>DevUp Admin</b>
        <button className="out" type="button" onClick={out}>
          Log out
        </button>
      </header>
      {open && <div className="side-bg" onClick={() => setOpen(false)} />}
      <main className="main">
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
  const userId = session?.user.id;

  useEffect(() => {
    document.title = "DevUp Admin";
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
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
  return (
    <BrowserRouter>
      <Shell user={session.user} />
    </BrowserRouter>
  );
}

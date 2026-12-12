import "./SimDesktop.css";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import logo from "/photos/logo.png";
import { supabase } from "../../supabaseclient";
import LockScreen from "./LockScreen";
import AppBody from "./SimApps";
import { APP_ICONS } from "./appIcons";
import { leaveFullscreen } from "./simFields";

const APPS = [
  { id: "mail", title: "Mail" },
  { id: "tasks", title: "Tasks" },
  { id: "editor", title: "Code Editor" },
  { id: "linux", title: "Linux Terminal", only: "Cybersecurity" },
  { id: "settings", title: "Settings" },
];

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="os-clock">
      <span>{now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</span>
      <span>{now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
    </div>
  );
}

function Window({ app, win, active, onFocus, onClose, onMin, onMax, onMove, children }) {
  const drag = useRef(null);
  const down = (e) => {
    if (win.max || e.target.closest("button")) return;
    drag.current = { x: e.clientX - win.x, y: e.clientY - win.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag.current) return;
    const x = Math.min(Math.max(e.clientX - drag.current.x, -400), window.innerWidth - 120);
    const y = Math.min(Math.max(e.clientY - drag.current.y, 0), window.innerHeight - 100);
    onMove(x, y);
  };
  const up = () => {
    drag.current = null;
  };
  const style = win.max ? { zIndex: win.z } : { left: win.x, top: win.y, zIndex: win.z };
  return (
    <section
      className={`os-window${win.max ? " is-max" : ""}${active ? " is-active" : ""}${win.min ? " is-min" : ""}`}
      style={style}
      aria-label={app.title}
      onPointerDown={onFocus}
    >
      <header className="os-titlebar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onDoubleClick={onMax}>
        <span>{app.title}</span>
        <button type="button" aria-label="Minimize" onClick={onMin}>&#8211;</button>
        <button type="button" aria-label="Maximize" onClick={onMax}>&#9633;</button>
        <button type="button" aria-label="Close" className="os-close" onClick={onClose}>&#10005;</button>
      </header>
      <div className="os-body">{children}</div>
    </section>
  );
}

export default function SimDesktop({ profile, onChanged }) {
  const navigate = useNavigate();
  const [locked, setLocked] = useState(true);
  const [wins, setWins] = useState({});
  const [menu, setMenu] = useState(false);
  const [shell, setShell] = useState(null);
  const [name, setName] = useState("");
  const top = useRef(1);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) setName(u.user_metadata?.full_name || u.user_metadata?.name || u.email.split("@")[0]);
    });
    document.body.classList.add("os-on");
    return () => {
      document.body.classList.remove("os-on");
    };
  }, []);

  const apps = APPS.filter((a) => !a.only || a.only === profile.field);
  const nextZ = () => ++top.current;
  const patch = (id, p) => setWins((w) => (w[id] ? { ...w, [id]: { ...w[id], ...p } } : w));
  const activeId = Object.keys(wins)
    .filter((id) => !wins[id].min)
    .sort((a, b) => wins[b].z - wins[a].z)[0];

  const open = (id) => {
    setMenu(false);
    const z = nextZ();
    setWins((w) => {
      const n = Object.keys(w).length;
      return { ...w, [id]: w[id] ? { ...w[id], min: false, z } : { x: 140 + n * 34, y: 40 + n * 30, z, min: false, max: false } };
    });
  };
  const close = (id) =>
    setWins((w) => {
      const rest = { ...w };
      delete rest[id];
      return rest;
    });
  const taskClick = (id) => {
    if (id === activeId) patch(id, { min: true });
    else open(id);
  };
  const shutDown = () => {
    leaveFullscreen();
    navigate("/dashboard");
  };

  if (locked)
    return <LockScreen name={name} company={profile.company} onUnlock={() => setLocked(false)} onExit={shutDown} />;

  return (
    <div className="os">
      <div className="os-wall" aria-hidden="true">
        <img src={logo} alt="" />
        <span>DevUp OS</span>
      </div>

      <ul className="os-icons">
        {apps.map((a) => (
          <li key={a.id}>
            <button type="button" onDoubleClick={() => open(a.id)} onKeyDown={(e) => e.key === "Enter" && open(a.id)}>
              {APP_ICONS[a.id]}
              <span>{a.title}</span>
            </button>
          </li>
        ))}
      </ul>

      {apps.map(
        (a) =>
          wins[a.id] && (
            <Window
              key={a.id}
              app={a}
              win={wins[a.id]}
              active={a.id === activeId}
              onFocus={() => a.id !== activeId && patch(a.id, { z: nextZ() })}
              onClose={() => close(a.id)}
              onMin={() => patch(a.id, { min: true })}
              onMax={() => patch(a.id, { max: !wins[a.id].max })}
              onMove={(x, y) => patch(a.id, { x, y })}
            >
              <AppBody id={a.id} profile={profile} name={name} shell={shell} setShell={setShell} onChanged={onChanged} />
            </Window>
          ),
      )}

      {menu && (
        <>
          <div className="os-shade" onClick={() => setMenu(false)} />
          <div className="os-start">
            <p>
              <b>{name}</b>
              <span>{profile.company}</span>
            </p>
            {apps.map((a) => (
              <button type="button" key={a.id} onClick={() => open(a.id)}>
                {APP_ICONS[a.id]}
                {a.title}
              </button>
            ))}
            <div className="os-power">
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setLocked(true);
                }}
              >
                Lock
              </button>
              <button type="button" onClick={shutDown}>Shut down</button>
            </div>
          </div>
        </>
      )}

      <footer className="os-taskbar">
        <div className="os-tasks">
          <button type="button" className="os-startbtn" aria-label="Start" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <img src={logo} alt="" />
          </button>
          {apps.map(
            (a) =>
              wins[a.id] && (
                <button type="button" key={a.id} title={a.title} className={a.id === activeId ? "is-on" : ""} onClick={() => taskClick(a.id)}>
                  {APP_ICONS[a.id]}
                </button>
              ),
          )}
        </div>
        <Clock />
      </footer>
    </div>
  );
}

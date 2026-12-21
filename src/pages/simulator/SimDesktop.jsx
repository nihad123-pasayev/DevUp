import "./SimDesktop.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Logo from "../../Logo";
import { supabase } from "../../supabaseclient";
import LockScreen from "./LockScreen";
import PowerScreen from "./PowerScreen";
import Mail from "./Mail";
import Ide from "./Ide";
import ChatApp from "./ChatApp";
import ReportApp from "./ReportApp";
import CalendarApp from "./CalendarApp";
import CareerApp from "./CareerApp";
import FilesApp from "./FilesApp";
import useStanding from "./useStanding";
import Board from "./Board";
import ApiClient from "./ApiClient";
import SqlApp from "./SqlApp";
import SettingsApp from "./SettingsApp";
import SocCenter from "./SocCenter";
import Freelance from "./Freelance";
import { Tasks, Terminal } from "./SimApps";
import { DEFAULT_PREFS, osProps, chime } from "./prefs";
import { APP_ICONS, SYS_ICONS } from "./appIcons";
import { useMailbox } from "./mailData";
import { enterFullscreen, leaveFullscreen } from "./simFields";
import { readScreen, saveScreen, clearScreen } from "./simSession";

const APPS = [
  { id: "mail", title: "Mail", w: 960, h: 580 },
  { id: "tasks", title: "Tasks", w: 640, h: 440 },
  { id: "files", title: "File Explorer", w: 820, h: 520 },
  { id: "board", title: "Sprint Board", w: 1000, h: 560 },
  { id: "editor", title: "Code Editor", w: 1180, h: 680, max: true },
  { id: "chat", title: "Chat", w: 800, h: 520 },
  { id: "calendar", title: "Calendar", w: 860, h: 520 },
  { id: "report", title: "Daily Report", w: 640, h: 540 },
  { id: "api", title: "API Client", w: 900, h: 560 },
  { id: "sql", title: "SQL Studio", w: 900, h: 560 },
  { id: "career", title: "Career", w: 660, h: 560 },
  // Hidden for now (idea: move to its own page outside the company desktop)
  // { id: "freelance", title: "Freelance", w: 1060, h: 660 },
  { id: "soc", title: "SOC Center", only: "Cybersecurity", w: 1000, h: 640 },
  { id: "linux", title: "Linux Terminal", only: "Cybersecurity", w: 700, h: 460 },
  { id: "settings", title: "Settings", w: 720, h: 500 },
];

function Clock({ h24 }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="os-clock">
      <div>{now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: !h24 })}</div>
      <div>{now.toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "numeric" })}</div>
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
  const style = win.max ? { zIndex: win.z } : { left: win.x, top: win.y, width: app.w, height: app.h, zIndex: win.z };
  return (
    <div
      className={`os-window${win.max ? " is-max" : ""}${active ? " is-active" : ""}${win.min ? " is-min" : ""}`}
      style={style}
      role="dialog"
      aria-label={app.title}
      onPointerDown={onFocus}
    >
      <div className="os-titlebar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onDoubleClick={onMax}>
        {APP_ICONS[app.id]}
        <span>{app.title}</span>
        <button type="button" aria-label="Minimize" onClick={onMin}>&#8211;</button>
        <button type="button" aria-label="Maximize" onClick={onMax}>&#9633;</button>
        <button type="button" aria-label="Close" className="os-close" onClick={onClose}>&#10005;</button>
      </div>
      <div className="os-body">{children}</div>
    </div>
  );
}

function Desktop({ uid, profile, prefs, setPref, name, locked, onLock, onPower, onChanged }) {
  const [saved] = useState(() => readScreen(uid));
  const [wins, setWins] = useState(saved.wins || {});
  const [menu, setMenu] = useState(false);
  const [powerMenu, setPowerMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [shell, setShell] = useState(null);
  const [selected, setSelected] = useState(saved.selected ?? null);
  const [taskId, setTaskId] = useState(saved.taskId ?? null);
  const [chatId, setChatId] = useState(saved.chatId ?? null);
  const [toast, setToast] = useState(null);
  const top = useRef(Math.max(1, ...Object.values(saved.wins || {}).map((w) => w.z)));
  const newMail = useCallback(
    (m) => {
      setToast(m);
      if (prefs.sound) chime();
    },
    [prefs.sound],
  );
  const box = useMailbox(newMail);
  const standing = useStanding(box);

  useEffect(() => saveScreen(uid, { wins, selected, taskId, chatId }), [uid, wins, selected, taskId, chatId]);

  useEffect(() => {
    if (!toast || toast.urgent || locked) return undefined;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast, locked]);

  const apps = APPS.filter((a) => !a.only || a.only === profile.field);
  const unread = (box.mails || []).filter((m) => m.folder === "inbox" && !m.is_read).length;
  const nextZ = () => ++top.current;
  const patch = (id, p) => setWins((w) => (w[id] ? { ...w, [id]: { ...w[id], ...p } } : w));
  const activeId = Object.keys(wins)
    .filter((id) => !wins[id].min)
    .sort((a, b) => wins[b].z - wins[a].z)[0];

  const closeMenu = () => {
    setMenu(false);
    setPowerMenu(false);
    setSearch("");
  };
  const open = (id) => {
    closeMenu();
    const z = nextZ();
    const app = APPS.find((a) => a.id === id);
    const max = !!app.max || window.innerWidth < app.w + 40 || window.innerHeight < app.h + 70;
    setWins((w) => {
      const n = Object.keys(w).length;
      const x = Math.max(110, Math.round((window.innerWidth - app.w) / 2) + n * 24);
      const y = Math.max(8, Math.round((window.innerHeight - 56 - app.h) / 2) + n * 20);
      return { ...w, [id]: w[id] ? { ...w[id], min: false, z } : { x, y, z, min: false, max } };
    });
  };
  const close = (id) =>
    setWins((w) => {
      const rest = { ...w };
      delete rest[id];
      return rest;
    });
  const taskClick = (id) => {
    if (id === activeId) {
      closeMenu();
      patch(id, { min: true });
    } else open(id);
  };
  const openTask = (id) => {
    setTaskId(id);
    open("editor");
  };
  const openChat = (id) => {
    setChatId(id);
    open("chat");
  };
  const readToast = () => {
    setSelected(toast.id);
    box.act(toast.id, "read");
    setToast(null);
    open("mail");
  };

  const body = (id) => {
    if (id === "mail") return <Mail box={box} selected={selected} onSelect={setSelected} onOpenTask={openTask} onChat={openChat} />;
    if (id === "tasks") return <Tasks box={box} onOpenTask={openTask} />;
    if (id === "editor") return <Ide box={box} taskId={taskId} onPick={setTaskId} useGit={prefs.git} onChat={openChat} />;
    if (id === "files") return <FilesApp box={box} company={profile.company} field={profile.field} onOpenTask={openTask} />;
    if (id === "board") return <Board box={box} onOpenTask={openTask} />;
    if (id === "api") return <ApiClient company={profile.company} />;
    if (id === "sql") return <SqlApp />;
    if (id === "chat") return <ChatApp box={box} taskId={chatId} onPick={setChatId} />;
    if (id === "calendar") return <CalendarApp box={box} onOpenTask={openTask} onOpen={open} />;
    if (id === "report") return <ReportApp onSent={box.reload} />;
    if (id === "career") return <CareerApp box={box} company={profile.company} />;
    if (id === "soc") return <SocCenter />;
    if (id === "freelance") return <Freelance onChanged={box.reload} />;
    if (id === "linux") return <Terminal shell={shell} setShell={setShell} />;
    return (
      <SettingsApp
        prefs={prefs}
        setPref={setPref}
        profile={profile}
        onChanged={() => {
          onChanged();
          box.reload();
        }}
      />
    );
  };

  const found = apps.filter((a) => a.title.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="os" {...osProps(prefs)}>
      <ul className="os-icons" hidden={!prefs.icons}>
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
              {body(a.id)}
            </Window>
          ),
      )}

      {toast && !locked && !box.mails?.some((m) => m.id === toast.id && m.is_read) && (
        <button type="button" className={`os-toast${toast.urgent ? " is-urgent" : ""}`} onClick={readToast}>
          {APP_ICONS.mail}
          <span>
            <b>{toast.from_name}</b>
            {toast.subject}
          </span>
        </button>
      )}

      {menu && (
        <>
          <div className="os-shade" onClick={closeMenu} />
          <div className="os-start">
            <input type="search" placeholder="Search apps" aria-label="Search apps" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && found[0] && open(found[0].id)} />
            <div className="os-pinned-title">Pinned</div>
            <div className="os-pinned">
              {found.map((a) => (
                <button type="button" key={a.id} onClick={() => open(a.id)}>
                  {APP_ICONS[a.id]}
                  <span>{a.title}</span>
                </button>
              ))}
            </div>
            <div className="os-start-foot">
              <div className="os-user">
                <i>{(name || "?")[0].toUpperCase()}</i>
                <div>
                  <b>{name}</b>
                  <small>{profile.company}</small>
                </div>
              </div>
              <button type="button" className="os-power-btn" aria-label="Power" aria-expanded={powerMenu} onClick={() => setPowerMenu((p) => !p)}>
                {SYS_ICONS.power}
              </button>
              {powerMenu && (
                <div className="os-power-menu">
                  <button type="button" onClick={() => { closeMenu(); onLock(); }}>Lock</button>
                  <button type="button" onClick={() => onPower("sleep")}>Sleep</button>
                  <button type="button" onClick={() => onPower("restart")}>Restart</button>
                  <button type="button" onClick={() => onPower("shutdown")}>Shut down</button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <div className={`os-taskbar${prefs.align === "left" ? " is-left" : ""}`}>
        <div className="os-tasks">
          <button type="button" className="os-startbtn" aria-label="Start" aria-expanded={menu} onClick={() => (menu ? closeMenu() : setMenu(true))}>
            <Logo onDark={prefs.theme === "dark"} />
          </button>
          <button type="button" className="os-searchbox" onClick={() => setMenu(true)}>
            {SYS_ICONS.search}
            Search
          </button>
          {apps.map((a) => (
            <button type="button" key={a.id} title={a.title} aria-label={a.title} className={`os-pin${wins[a.id] ? " is-run" : ""}${a.id === activeId ? " is-on" : ""}`} onClick={() => taskClick(a.id)}>
              {APP_ICONS[a.id]}
              {a.id === "mail" && unread > 0 && <em>{unread}</em>}
            </button>
          ))}
        </div>
        <div className="os-tray">
          {standing && (
            <button type="button" className="os-standing" title="Reputation and coins" onClick={() => open("career")}>
              <span>Rep {standing.reputation}</span>
              <span>{standing.coins} coins</span>
            </button>
          )}
          <div className="os-status-icons" title="Connected">
            {SYS_ICONS.wifi}
            {SYS_ICONS.volume}
            {SYS_ICONS.battery}
          </div>
          <Clock h24={prefs.clock24} />
        </div>
      </div>
    </div>
  );
}

export default function SimDesktop({ uid, profile, onChanged }) {
  const navigate = useNavigate();
  const [saved] = useState(() => readScreen(uid));
  const [locked, setLocked] = useState(saved.locked ?? true);
  const [signedIn, setSignedIn] = useState(!!saved.signedIn);
  const [power, setPower] = useState(null);
  const [name, setName] = useState("");
  const [prefs, setPrefs] = useState(() => ({ ...DEFAULT_PREFS, ...profile.prefs }));
  const setPref = (key, value) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    supabase.rpc("sim_set_prefs", { p_prefs: next }).then();
  };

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

  // Restart closes every app, so its windows are forgotten too
  useEffect(() => saveScreen(uid, { signedIn, locked: locked || !!power, ...(signedIn ? {} : { wins: {} }) }), [uid, signedIn, locked, power]);

  // Leaving the simulator locks it again. A refresh does not run this.
  useEffect(() => clearScreen, []);

  // A refresh ends full screen and the browser allows it back only after a click
  useEffect(() => {
    if (!saved.signedIn || saved.locked) return undefined;
    window.addEventListener("pointerdown", enterFullscreen, { once: true });
    return () => window.removeEventListener("pointerdown", enterFullscreen);
  }, [saved]);

  const exit = useCallback(() => {
    leaveFullscreen();
    navigate("/dashboard");
  }, [navigate]);

  const powerDone = useCallback(() => {
    if (power === "shutdown") return exit();
    // Restart closes every app; sleep keeps them
    if (power === "restart") setSignedIn(false);
    setLocked(true);
    setPower(null);
  }, [power, exit]);

  return (
    <>
      {signedIn && (
        <Desktop uid={uid} profile={profile} prefs={prefs} setPref={setPref} name={name} locked={locked || !!power} onLock={() => setLocked(true)} onPower={setPower} onChanged={onChanged} />
      )}
      {locked && !power && (
        <LockScreen
          name={name}
          prefs={prefs}
          company={profile.company}
          onUnlock={() => {
            setSignedIn(true);
            setLocked(false);
          }}
          onExit={exit}
        />
      )}
      {power && <PowerScreen mode={power} onDone={powerDone} />}
    </>
  );
}

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../supabaseclient.js";
import { getMyRoadmaps, getProgress, getStreak } from "../../progress.js";
import { useT } from "../../i18n/useT";
import { botReply } from "../faq.js";
import { requestTour, startTour } from "../tour.js";
import { getState, react, setPrefs, subscribe } from "./bus.js";
import BotSvg from "./BotSvg.jsx";
import "./DevBot.css";

// no robot on public pages, in the Simulator and during the Final Exam
const HIDDEN = /^\/($|login|signup|secondsignup|forgot-password|exam|simulator|verify)/i;
const DAY = 24 * 60 * 60 * 1000;

const REACTIONS = {
  hello: { text: "Hi! Ready to learn?", mood: "happy", move: "wave" },
  missed: { text: "I missed you!", mood: "happy", move: "wave" },
  lesson: { text: "Nice one!", mood: "happy", move: "jump" },
  wrong: { text: "Oh, don't worry about mistakes. See the correct answers and reasons.", mood: "normal", move: "" },
  perfect: { text: "Perfect score!", mood: "stars", move: "jump" },
  unit: { text: "Unit complete! Amazing!", mood: "stars", move: "dance" },
  cert: { text: "A certificate! Let's dance!", mood: "stars", move: "dance" },
  bought: { text: "Ooh, new stuff! I love it!", mood: "stars", move: "dance" },
};

const MOOD_TEXT = {
  happy: "Happy: you learned today",
  normal: "Waiting for today's lesson",
  sad: "Missed you a lot",
};

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage not available */
  }
}

// the signed-in user id, only after a required second factor has been passed
function useUser() {
  const [uid, setUid] = useState(null);
  useEffect(() => {
    let off = false;
    async function check(session) {
      if (!session) return !off && setUid(null);
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const locked = data && data.nextLevel === "aal2" && data.currentLevel !== "aal2";
      if (!off) setUid(locked ? null : session.user.id);
    }
    supabase.auth.getSession().then(({ data }) => check(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      // outside the callback: auth calls inside it can lock up
      setTimeout(() => check(session), 0);
    });
    return () => {
      off = true;
      sub.subscription.unsubscribe();
    };
  }, []);
  return uid;
}

async function loadFacts(uid) {
  const [streak, roadmaps, progress, last] = await Promise.all([
    getStreak(),
    getMyRoadmaps(),
    getProgress(),
    supabase
      .from("user_progress")
      .select("completed_at")
      .eq("user_id", uid)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(1),
  ]);
  const units = roadmaps
    .flatMap((r) => r.stages)
    .filter((s) => s.lessons.length && s.lessons.every((l) => progress[l.id] === "completed")).length;
  const lastAt = last.data?.[0]?.completed_at ? new Date(last.data[0].completed_at) : null;
  let mood = "normal";
  if (lastAt && lastAt.toDateString() === new Date().toDateString()) mood = "happy";
  else if (lastAt && Date.now() - lastAt.getTime() >= 3 * DAY) mood = "sad";
  return { uid, streak, units, level: 1 + Math.floor(units / 3), mood };
}

// where the user left the robot: the two nearest screen edges and the distance to them
const PLACE_KEY = "devbot-place";

function savedPlace() {
  try {
    const p = JSON.parse(read(PLACE_KEY));
    if (p && Number.isFinite(p.dx) && Number.isFinite(p.dy)) return p;
  } catch {
    /* broken value: use the default corner */
  }
  return null;
}

// drag the robot anywhere; a short press without moving is still a click
function useDrag(onStart) {
  const [place, setPlace] = useState(savedPlace);
  const dragged = useRef(false);

  function onPointerDown(e) {
    if (e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    const from = { x: e.clientX, y: e.clientY };
    let next = null;
    dragged.current = false;

    function move(ev) {
      const mx = ev.clientX - from.x;
      const my = ev.clientY - from.y;
      if (!dragged.current) {
        if (Math.hypot(mx, my) < 6) return;
        dragged.current = true;
        onStart();
      }
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const left = Math.min(Math.max(box.left + mx, 0), vw - box.width);
      const top = Math.min(Math.max(box.top + my, 0), vh - box.height);
      const h = left + box.width / 2 > vw / 2 ? "right" : "left";
      const v = top + box.height / 2 > vh / 2 ? "bottom" : "top";
      next = {
        h,
        v,
        dx: Math.round(h === "right" ? vw - left - box.width : left),
        dy: Math.round(v === "bottom" ? vh - top - box.height : top),
      };
      setPlace(next);
    }
    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (next) write(PLACE_KEY, JSON.stringify(next));
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  return { place, dragged, onPointerDown };
}

// min() keeps the robot on screen after the window gets smaller
function placeStyle(p) {
  if (!p) return undefined;
  return {
    left: "auto",
    right: "auto",
    top: "auto",
    bottom: "auto",
    [p.h]: `min(${p.dx}px, calc(100vw - 80px))`,
    [p.v]: `min(${p.dy}px, calc(100vh - 100px))`,
    alignItems: p.h === "left" ? "flex-start" : "flex-end",
    flexDirection: p.v === "top" ? "column-reverse" : "column",
    "--db-used": p.dy + "px",
  };
}

function Chat({ t, name, onTour }) {
  const [list, setList] = useState([]);
  const [text, setText] = useState("");
  const box = useRef(null);

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [list]);

  function ask(question) {
    const q = question.trim();
    if (!q) return;
    setList((l) => [...l, { me: true, text: q }, { me: false, ...botReply(q, name) }]);
    setText("");
  }

  return (
    <div className="db-chat">
      {list.length > 0 && (
        <div className="db-msgs" ref={box}>
          {list.map((m, i) => (
            <div key={i} className={"db-msg" + (m.me ? " is-me" : "")}>
              {m.me ? m.text : t(m.text, m.vars)}
              {m.tour && (
                <button type="button" className="db-link" onClick={onTour}>
                  {t("Start guided tour")}
                </button>
              )}
              {m.contact && (
                <Link className="db-link" to="/help?tab=contact">
                  {t("Contact us")}
                </Link>
              )}
              {m.related?.map((r) => (
                <button type="button" key={r} className="db-link" onClick={() => ask(r)}>
                  {t(r)}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <form
        className="db-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <input
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("Ask me about DevUp…")}
          aria-label={t("Ask me about DevUp…")}
        />
        <button type="submit" disabled={!text.trim()}>
          {t("Send")}
        </button>
      </form>
    </div>
  );
}

export default function DevBot() {
  const { t } = useT();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const uid = useUser();
  const { enabled, name, event, lessonChat, chatOpen } = useSyncExternalStore(subscribe, getState);
  const [facts, setFacts] = useState(null);
  const [open, setOpen] = useState(false);
  const [seenId, setSeenId] = useState(0); // the last reaction that has already faded
  const root = useRef(null);
  const { place, dragged, onPointerDown } = useDrag(() => setOpen(false));
  const hidden = HIDDEN.test(pathname);

  // the user's switch and robot name
  useEffect(() => {
    if (!uid) return undefined;
    let off = false;
    supabase
      .from("devbot_prefs")
      .select("enabled, name")
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!off && !error) setPrefs({ enabled: data ? data.enabled : true, name: data?.name });
      });
    return () => {
      off = true;
      setPrefs({ enabled: false, name: "" });
    };
  }, [uid]);

  const active = !!uid && enabled && !hidden;
  const progressed = event && (event.type === "lesson" || event.type === "unit") ? event.id : 0;

  useEffect(() => {
    if (!active) return undefined;
    let off = false;
    loadFacts(uid).then((f) => !off && setFacts(f));
    return () => {
      off = true;
    };
  }, [active, uid, pathname, progressed]);

  // first visit of the day: greet (or say we missed them)
  useEffect(() => {
    if (!active) return;
    const key = "devbot-visit-" + uid;
    const before = Number(read(key)) || 0;
    const now = Date.now();
    write(key, String(now));
    if (before && new Date(before).toDateString() === new Date(now).toDateString()) return;
    react(before && now - before >= 3 * DAY ? "missed" : "hello");
  }, [active, uid]);

  // a new certificate since last time: dance
  useEffect(() => {
    if (!active) return undefined;
    let off = false;
    supabase
      .from("certificates")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .then(({ count, error }) => {
        if (off || error || count == null) return;
        const key = "devbot-certs-" + uid;
        const before = read(key);
        write(key, String(count));
        if (before !== null && count > Number(before)) react("cert");
      });
    return () => {
      off = true;
    };
  }, [active, uid, pathname]);

  // a reaction stays for a few seconds (longer sentences need longer)
  useEffect(() => {
    if (!event) return undefined;
    const timer = setTimeout(() => setSeenId(event.id), event.type === "wrong" ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [event]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !root.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);

  if (!active || chatOpen) return null;

  const reaction = event && event.id > seenId ? REACTIONS[event.type] : null;
  const mine = facts && facts.uid === uid ? facts : null;
  const mood = reaction ? reaction.mood : mine?.mood || "normal";
  const botName = name || "DevBot";

  return (
    <div className="db" ref={root} style={placeStyle(place)}>
      {reaction && !open && (
        <p className="db-bubble" role="status">
          {t(reaction.text)}
        </p>
      )}

      {open && (
        <div className="db-panel" role="dialog" aria-label={botName}>
          <div className="db-head">
            <div>
              <h3>{botName}</h3>
              <p>{t(MOOD_TEXT[mine?.mood || "normal"])}</p>
            </div>
            <button type="button" className="db-x" onClick={() => setOpen(false)} aria-label={t("Close")}>
              ×
            </button>
          </div>
          <div className="db-stats">
            <span>
              <b>{mine?.level ?? 1}</b> {t("Level")}
            </span>
            <span>
              <b>{mine?.units ?? 0}</b> {t("Units")}
            </span>
            <span>
              <b>{mine?.streak ?? 0}</b> {t("Day streak")}
            </span>
          </div>
          {lessonChat ? (
            <button
              type="button"
              className="db-ask"
              onClick={() => {
                setOpen(false);
                lessonChat.open();
              }}
            >
              {t("Ask about this lesson")}
            </button>
          ) : (
            <Chat
              t={t}
              name={botName}
              onTour={() => {
                setOpen(false);
                if (pathname === "/dashboard") return startTour();
                requestTour();
                navigate("/dashboard");
              }}
            />
          )}
          <Link className="db-settings" to="/settings#devbot" onClick={() => setOpen(false)}>
            {t("Robot settings")}
          </Link>
        </div>
      )}

      <button
        type="button"
        className={"db-bot" + (reaction?.move ? " db-" + reaction.move : "")}
        key={reaction ? event.id : "idle"}
        onPointerDown={onPointerDown}
        onClick={(e) => {
          // a drag ends with a click too; keyboard clicks have detail 0
          if (e.detail && dragged.current) return;
          setOpen((v) => !v);
        }}
        aria-label={botName}
        aria-expanded={open}
      >
        <BotSvg mood={mood} level={mine?.level || 1} wave={reaction?.move === "wave"} size={62} />
      </button>
    </div>
  );
}

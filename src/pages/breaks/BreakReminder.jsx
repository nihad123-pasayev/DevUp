import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";
import { LATER_MINUTES, askBreak, getState, postpone, restartTime, subscribe, tick } from "./store.js";
import CoffeeCup from "./CoffeeCup.jsx";
import "./BreakReminder.css";

const LEAVE_MS = 800;

// never during the exam, the Simulator or on the public pages
const QUIET = /^\/($|login|signup|secondsignup|forgot-password|exam|simulator|verify)/i;

const SITES = [
  { name: "Poki", url: "https://poki.com", text: "Thousands of quick browser games", color: "#0ea5e9" },
  { name: "CrazyGames", url: "https://www.crazygames.com", text: "Racing, puzzle and arcade games", color: "#8b5cf6" },
  { name: "neal.fun", url: "https://neal.fun", text: "Strange and funny mini games", color: "#f59e0b" },
  { name: "Lichess", url: "https://lichess.org", text: "Free chess", color: "#64748b" },
];

function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);
  return signedIn;
}

function BreakWindow({ onClose, onLater }) {
  const { t } = useT();
  const [games, setGames] = useState(false);
  const [leaving, setLeaving] = useState(null); // what to do once the screen is gone
  const box = useRef(null);

  // play the exit animation first, then really close
  const leave = (done) => setLeaving(() => done);

  useEffect(() => {
    if (!leaving) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(leaving, still ? 0 : LEAVE_MS);
    return () => clearTimeout(id);
  }, [leaving]);

  useEffect(() => {
    box.current?.focus();
  }, [games]);

  return (
    <div className={leaving ? "br-screen br-leaving" : "br-screen"} role="dialog" aria-modal="true" aria-label={t("Time for a break")} ref={box} tabIndex={-1}>
      <button type="button" className="br-x" aria-label={t("Close")} onClick={() => leave(onClose)}>
        ×
      </button>

      <div className="br-center">
        {games ? (
          <>
            <h2>{t("Pick a game")}</h2>
            <p>{t("The site opens in a new tab.")}</p>
            <div className="br-sites">
              {SITES.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" style={{ "--c": s.color }}>
                  <span className="br-mark" aria-hidden="true">{s.name[0].toUpperCase()}</span>
                  <strong>{s.name}</strong>
                  <span>{t(s.text)}</span>
                </a>
              ))}
            </div>
            <div className="br-actions">
              <button type="button" className="br-ghost" onClick={() => setGames(false)}>← {t("Back")}</button>
              <button type="button" className="br-main" onClick={() => leave(onClose)}>{t("I'm back")}</button>
            </div>
          </>
        ) : (
          <>
            <h2>{t("Time for a break")}</h2>
            <p>{t("You've been here for a while. Take some time off: grab a coffee, watch some reels or play a game.")}</p>
            <CoffeeCup />
            <div className="br-actions">
              <button type="button" className="br-main" onClick={() => setGames(true)}>{t("Play game")}</button>
              <button type="button" className="br-ghost" onClick={() => leave(onClose)}>{t("I'm back")}</button>
            </div>
            <button type="button" className="br-later" onClick={() => leave(onLater)}>
              {t("Remind me in {n} minutes", { n: LATER_MINUTES })}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function BreakReminder() {
  const { pathname } = useLocation();
  const { enabled, minutes, asked } = useSyncExternalStore(subscribe, getState);
  const signedIn = useSignedIn();
  const [open, setOpen] = useState(false);
  const quiet = QUIET.test(pathname) || /\/quiz$/.test(pathname);

  useEffect(() => {
    if (!signedIn) return undefined;
    const check = () => {
      const used = tick();
      // a running quiz sets data-quiz on <body>: wait until it is over
      if (enabled && !quiet && !document.body.dataset.quiz && used >= minutes * 60 * 1000) setOpen(true);
    };
    check();
    const id = setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [signedIn, enabled, minutes, quiet]);

  const close = useCallback(() => {
    restartTime();
    askBreak(false);
    setOpen(false);
  }, []);
  const later = useCallback(() => {
    postpone(LATER_MINUTES);
    askBreak(false);
    setOpen(false);
  }, []);

  if (!signedIn || (!open && !asked)) return null;
  return <BreakWindow onClose={close} onLater={later} />;
}

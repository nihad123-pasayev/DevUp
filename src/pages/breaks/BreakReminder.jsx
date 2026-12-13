import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";
import BotSvg from "../devbot/BotSvg.jsx";
import { BREAK_MINUTES, LATER_MINUTES, askBreak, getState, postpone, restartTime, subscribe, tick } from "./store.js";
import BubbleGame from "./games/BubbleGame.jsx";
import MergeGame from "./games/MergeGame.jsx";
import SnakeGame from "./games/SnakeGame.jsx";
import XoGame from "./games/XoGame.jsx";
import "./BreakReminder.css";

// never during the exam, the Simulator or on the public pages
const QUIET = /^\/($|login|signup|secondsignup|forgot-password|exam|simulator|verify)/i;

const GAMES = [
  { id: "bubbles", label: "Bubble pop", Game: BubbleGame },
  { id: "merge", label: "2048", Game: MergeGame },
  { id: "snake", label: "Snake", Game: SnakeGame },
  { id: "xo", label: "Tic-tac-toe", Game: XoGame },
];

const SITES = [
  { name: "neal.fun", url: "https://neal.fun" },
  { name: "Poki", url: "https://poki.com" },
  { name: "CrazyGames", url: "https://www.crazygames.com" },
  { name: "Lichess (chess)", url: "https://lichess.org" },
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

function useCountdown(active) {
  const [left, setLeft] = useState(BREAK_MINUTES * 60);
  useEffect(() => {
    if (!active) return undefined;
    const end = Date.now() + BREAK_MINUTES * 60 * 1000;
    const id = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 500);
    return () => {
      clearInterval(id);
      setLeft(BREAK_MINUTES * 60);
    };
  }, [active]);
  return left;
}

const clock = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

function Breathe() {
  const { t } = useT();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => (p + 1) % 2), 4000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="br-breathe">
      <div className={"br-ring" + (phase === 0 ? " is-in" : "")} />
      <p aria-live="polite">{phase === 0 ? t("Breathe in…") : t("Breathe out…")}</p>
    </div>
  );
}

function BreakWindow({ onClose, onLater }) {
  const { t } = useT();
  const [view, setView] = useState("ask"); // ask | coffee | breathe | play
  const [game, setGame] = useState("bubbles");
  const box = useRef(null);
  const left = useCountdown(view !== "ask");
  const over = view !== "ask" && left === 0;
  const Game = GAMES.find((g) => g.id === game).Game;

  useEffect(() => {
    box.current?.focus();
  }, [view]);

  return (
    <div className="br-shade">
      <div className="br-box" role="dialog" aria-modal="true" aria-label={t("Break time")} ref={box} tabIndex={-1}>
        <button type="button" className="br-x" aria-label={t("Close")} onClick={view === "ask" ? onLater : onClose}>
          ×
        </button>

        {view !== "ask" && !over && (
          <div className="br-top">
            <button type="button" className="br-back" onClick={() => setView("ask")}>← {t("Back")}</button>
            <span className="br-clock" role="timer">{clock(left)}</span>
          </div>
        )}

        {over ? (
          <div className="br-center">
            <BotSvg mood="happy" size={110} wave />
            <h2>{t("Break's over!")}</h2>
            <p>{t("Refreshed? Let's keep going.")}</p>
            <button type="button" className="br-main" onClick={onClose}>{t("Back to work")}</button>
          </div>
        ) : view === "ask" ? (
          <div className="br-center">
            <div className="br-bot">
              <BotSvg mood="happy" size={110} />
              <span aria-hidden="true">☕</span>
            </div>
            <h2>{t("Time for a short break?")}</h2>
            <p>{t("You've been here for a while. Five minutes will help you focus.")}</p>
            <div className="br-choices">
              <button type="button" onClick={() => setView("coffee")}><span aria-hidden="true">☕</span>{t("Coffee")}</button>
              <button type="button" onClick={() => setView("breathe")}><span aria-hidden="true">🌬️</span>{t("Breathe")}</button>
              <button type="button" onClick={() => setView("play")}><span aria-hidden="true">🎮</span>{t("Play")}</button>
            </div>
            <button type="button" className="br-later" onClick={onLater}>
              {t("Remind me in {n} minutes", { n: LATER_MINUTES })}
            </button>
          </div>
        ) : view === "coffee" ? (
          <div className="br-center">
            <div className="br-cup" aria-hidden="true">☕</div>
            <h2>{t("Enjoy your coffee")}</h2>
            <p>{t("Stand up, pour a coffee or a glass of water and look away from the screen.")}</p>
            <button type="button" className="br-main" onClick={onClose}>{t("I'm back")}</button>
          </div>
        ) : view === "breathe" ? (
          <div className="br-center">
            <Breathe />
            <button type="button" className="br-main" onClick={onClose}>{t("I'm back")}</button>
          </div>
        ) : (
          <>
            <div className="br-tabs" role="tablist">
              {GAMES.map((g) => (
                <button key={g.id} type="button" role="tab" aria-selected={game === g.id} onClick={(e) => { setGame(g.id); e.currentTarget.blur(); }}>
                  {t(g.label)}
                </button>
              ))}
            </div>
            <Game />
            <div className="br-sites">
              <span>{t("More games on other sites")}</span>
              {SITES.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{s.name} ↗</a>
              ))}
            </div>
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

import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseclient.js";
import { getStreakInfo } from "../progress.js";
import { subscribe, getState } from "../pages/devbot/bus.js";
import { useT } from "../i18n/useT";
import "./motion.css";

// After the first lesson of the day: the flame grows and the number goes up.
export default function StreakPop() {
  const { t } = useT();
  const [pop, setPop] = useState(null);
  const known = useRef(null); // streak before the lesson

  useEffect(() => {
    let off = false;
    let timer = 0;
    let seen = getState().event?.id || 0;

    const remember = () =>
      getStreakInfo().then((s) => {
        if (!off) known.current = s.current;
      });
    const { data: auth } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) known.current = null;
      // not inside the callback itself: the client is still locked there
      else if (event === "INITIAL_SESSION" || event === "SIGNED_IN") setTimeout(remember, 0);
    });

    const unsubscribe = subscribe(() => {
      const e = getState().event;
      if (!e || e.id === seen) return;
      seen = e.id;
      if (e.type !== "lesson" && e.type !== "unit") return;
      // a moment for the lesson to be saved first
      setTimeout(() => getStreakInfo().then((s) => {
        if (off) return;
        const before = known.current;
        known.current = s.current;
        if (before === null || s.current <= before) return;
        clearTimeout(timer);
        setPop({ from: before, to: s.current, id: e.id });
        timer = setTimeout(() => setPop(null), 3700);
      }), 900);
    });

    return () => {
      off = true;
      clearTimeout(timer);
      unsubscribe();
      auth.subscription.unsubscribe();
    };
  }, []);

  if (!pop) return null;
  return (
    <div className="streak-pop" role="status" key={pop.id}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
      </svg>
      <div>
        <b translate="no">
          <span>{pop.from}</span>
          <span>{pop.to}</span>
        </b>
        <small>{t("Day streak")}</small>
      </div>
    </div>
  );
}

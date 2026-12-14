import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "./supabaseclient";

// dərs, layihə və imtahan səhifələrində keçən aktiv vaxt sayılır
const STUDY = /^\/(lessons\/lesson|project|capstone|exam)\//;
const IDLE = 30 * 60 * 1000; // bu qədər toxunulmayıbsa sayılmır (video baxmaq üçün uzun saxlanılıb)
const SEND_EVERY = 30; // saniyə

export default function StudyTimer() {
  const studying = STUDY.test(useLocation().pathname);

  useEffect(() => {
    if (!studying) return undefined;
    let pending = 0;
    let lastInput = Date.now();
    let lastTick = Date.now();

    const send = () => {
      const seconds = Math.min(60, Math.round(pending));
      if (seconds < 5) return;
      pending = 0;
      // imtina olunsa (daxil olunmayıb) sadəcə sayılmır
      supabase.rpc("add_study_time", { p_seconds: seconds }).then(({ error }) => {
        // Dashboard rəqəmi yazıldıqdan sonra yenidən oxusun
        if (!error) window.dispatchEvent(new Event("devup:study"));
      });
    };
    const tick = () => {
      const now = Date.now();
      const passed = Math.min(2, (now - lastTick) / 1000); // yuxu rejimindən sonra sıçrayış olmasın
      lastTick = now;
      if (document.visibilityState !== "visible" || !document.hasFocus() || now - lastInput > IDLE) return;
      pending += passed;
      if (pending >= SEND_EVERY) send();
    };
    const touch = () => {
      lastInput = Date.now();
    };
    const hide = () => {
      if (document.visibilityState === "hidden") send();
    };

    const events = ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart", "focus"];
    events.forEach((name) => window.addEventListener(name, touch, true));
    document.addEventListener("visibilitychange", hide);
    const timer = setInterval(tick, 1000);
    return () => {
      clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, touch, true));
      document.removeEventListener("visibilitychange", hide);
      send();
    };
  }, [studying]);

  return null;
}

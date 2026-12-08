import "./GuidedTour.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "../i18n/useT";

/*
  İstifadə:
  1) Göstəriləcək elementlərə data-tour="..." əlavə et (aşağıdakı STEPS-dəki adlarla).
  2) <GuidedTour /> komponentini Dashboard-a qoy.
  3) Turu yenidən açmaq üçün istənilən yerdə: startTour()
  Səhifədə tapılmayan (və ya gizli olan) element avtomatik ötürülür.
*/

const STORAGE_KEY = "devup_tour_done_v1";
const PAD = 8; // işıqlandırılan sahənin elementdən böyüklüyü
const GAP = 14; // kartla element arası məsafə

const STEPS = [
  {
    target: null,
    title: "Welcome to DevUp",
    text: "Let's take a quick tour so you know where everything is. It takes less than a minute.",
  },
  {
    target: "nav-dashboard",
    title: "Dashboard",
    text: "Your home base: overall progress, your roadmaps and a quick way to continue where you left off.",
  },
  {
    target: "nav-lessons",
    title: "Lessons",
    text: "Every roadmap is a road of stages. Click a stage to open its lessons. Each lesson has Theory, Quiz and Lab parts.",
  },
  {
    target: "nav-projects",
    title: "Projects",
    text: "Put what you learned into practice by building real projects step by step.",
  },
  {
    target: "nav-resources",
    title: "Resources",
    text: "Hand-picked docs, tools and links for every field, all in one place.",
  },
  {
    target: "nav-community",
    title: "Community",
    text: "Ask questions, share your progress and learn together with others.",
  },
  {
    target: "nav-notes",
    title: "Notes & Saved",
    text: "Write your own notes and save lessons you want to come back to.",
  },
  {
    target: "nav-achievements",
    title: "Achievements & Certificates",
    text: "Finish stages to earn achievements. Complete a roadmap to get your certificate.",
  },
  {
    target: null,
    title: "You're all set",
    text: "Start with your first lesson. You can replay this tour anytime from the sidebar.",
    last: true,
  },
];

export function startTour() {
  window.dispatchEvent(new Event("devup:tour"));
}

const findTarget = (name) => {
  if (!name) return null;
  const el = document.querySelector(`[data-tour="${name}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
};

export default function GuidedTour({ auto = true }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [cardPos, setCardPos] = useState(null);
  const cardRef = useRef(null);

  // yalnız səhifədə mövcud olan addımlar
  const [steps, setSteps] = useState(STEPS);

  const begin = useCallback(() => {
    setSteps(STEPS.filter((s) => !s.target || findTarget(s.target)));
    setIndex(0);
    setOpen(true);
  }, []);

  // ilk girişdə avtomatik aç, startTour() ilə istənilən vaxt aç
  useEffect(() => {
    let timer = 0;
    if (auto) {
      let done;
      try {
        done = localStorage.getItem(STORAGE_KEY) === "1";
      } catch {
        done = false;
      }
      if (!done) timer = setTimeout(begin, 900);
    }
    window.addEventListener("devup:tour", begin);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("devup:tour", begin);
    };
  }, [auto, begin]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const step = steps[index];
  const next = useCallback(
    () => (index >= steps.length - 1 ? close() : setIndex((i) => i + 1)),
    [index, steps.length, close],
  );
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // hədəf elementin yerini ölç (scroll və resize-da yenilə)
  useLayoutEffect(() => {
    if (!open || !step) return;
    const el = findTarget(step.target);
    if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const node = findTarget(step.target);
        if (!node) {
          setRect(null);
          return;
        }
        const r = node.getBoundingClientRect();
        setRect({
          top: r.top - PAD,
          left: r.left - PAD,
          width: r.width + PAD * 2,
          height: r.height + PAD * 2,
        });
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step]);

  // kartın yerini hesabla: sağda yer varsa sağda, yoxdursa altda/üstdə
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!open || !card) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
    if (!rect) {
      setCardPos({ top: (vh - ch) / 2, left: (vw - cw) / 2, side: "center" });
      return;
    }
    let pos;
    if (rect.left + rect.width + GAP + cw < vw - 12) {
      pos = { left: rect.left + rect.width + GAP, top: rect.top + rect.height / 2 - ch / 2, side: "right" };
    } else if (rect.left - GAP - cw > 12) {
      pos = { left: rect.left - GAP - cw, top: rect.top + rect.height / 2 - ch / 2, side: "left" };
    } else if (rect.top + rect.height + GAP + ch < vh - 12) {
      pos = { top: rect.top + rect.height + GAP, left: rect.left + rect.width / 2 - cw / 2, side: "bottom" };
    } else {
      pos = { top: rect.top - GAP - ch, left: rect.left + rect.width / 2 - cw / 2, side: "top" };
    }
    pos.top = clamp(pos.top, 12, vh - ch - 12);
    pos.left = clamp(pos.left, 12, vw - cw - 12);
    setCardPos(pos);
  }, [open, rect, index]);

  // klaviatura: Esc bağlayır, oxlar addımları dəyişir
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, next, back, close]);

  // kart açılanda fokus ona keçsin
  useEffect(() => {
    if (open) cardRef.current?.focus({ preventScroll: true });
  }, [open, index]);

  if (!open || !step) return null;

  const hole = rect ?? {
    top: window.innerHeight / 2,
    left: window.innerWidth / 2,
    width: 0,
    height: 0,
  };

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="tour-block" onClick={close} />
      <div
        className={"tour-hole" + (rect ? "" : " is-empty")}
        style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
      />
      <div
        ref={cardRef}
        tabIndex={-1}
        key={index}
        className={"tour-card side-" + (cardPos?.side ?? "center")}
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : { visibility: "hidden" }}
      >
        <div className="tour-top">
          <span className="tour-count">
            {index + 1} / {steps.length}
          </span>
          {!step.last && (
            <button type="button" className="tour-skip" onClick={close}>
              {t("Skip tour")}
            </button>
          )}
        </div>
        <h3 id="tour-title">{t(step.title)}</h3>
        <p>{t(step.text)}</p>
        <div className="tour-foot">
          <div className="tour-dots" aria-hidden="true">
            {steps.map((s, i) => (
              <i key={s.title} className={i === index ? "is-on" : i < index ? "is-past" : ""} />
            ))}
          </div>
          <div className="tour-btns">
            {index > 0 && (
              <button type="button" className="tour-btn is-ghost" onClick={back}>
                {t("Back")}
              </button>
            )}
            <button type="button" className="tour-btn" onClick={next}>
              {step.last ? t("Start learning") : index === 0 ? t("Let's go") : t("Next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

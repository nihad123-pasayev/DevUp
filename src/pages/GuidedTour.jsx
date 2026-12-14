import "./GuidedTour.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "../i18n/useT";
import { startTour, tourPending } from "./tour";

/*
  Tur Dashboard-un öz bloklarını və Sidebar linklərini avtomatik tapır.
  İstənilən elementə data-tour="..." qoyub onu dəqiq hədəfləmək də olar.
  Səhifədə tapılmayan (və ya gizli olan) addım avtomatik ötürülür.
  Turu açmaq: import { startTour } from "./tour";  →  startTour()
*/

const STORAGE_KEY = "devup_tour_done_v1";
const PAD = 8; // işıqlandırılan sahənin elementdən böyüklüyü
const GAP = 14; // kartla element arası məsafə

// Sidebar linki: əvvəl data-tour, sonra nav/aside içində href-ə görə
const nav = (name, ...paths) =>
  [
    `[data-tour="nav-${name}"]`,
    ...paths.flatMap((p) => [`nav a[href="${p}"]`, `aside a[href="${p}"]`, `a[href="${p}"]`]),
  ].join(", ");

const STEPS = [
  {
    target: null,
    title: "Welcome to DevUp",
    text: "This quick tour shows how the platform works: where your progress lives, how lessons are organized and where to find everything else.",
  },
  {
    target: '[data-tour="dash-goals"], .dpage .chips',
    title: "Your goals",
    text: "The daily time and the main goal you chose when you signed up. DevUp uses them to keep you on track.",
  },
  {
    target: '[data-tour="dash-continue"], .dpage .cont-carousel',
    title: "Continue learning",
    text: "Jumps straight to your next lesson. If you follow several fields, swipe or use the arrows to switch between them.",
  },
  {
    target: '[data-tour="dash-stats"], .dpage .stats',
    title: "Your stats",
    text: "Completed lessons, learning time and your day streak. Time counts while you study on lesson, project and exam pages. If you miss a day, you can restore the streak in the Shop.",
  },
  {
    target: '[data-tour="dash-goal"], .dpage .sg-carousel',
    title: "Study goals",
    text: "Set a target date for a roadmap and see how many lessons a week you need. Add a goal for each roadmap and swipe between them.",
  },
  {
    target: '[data-tour="dash-roadmaps"], .dpage .grid, .dpage .empty',
    title: "Your roadmaps",
    text: "Every field you follow, with its progress. Use the trash icon to remove a roadmap. Your progress is kept if you add it back.",
  },
  {
    target: '[data-tour="dash-explore"], .dpage .list',
    title: "Explore other fields",
    text: "Web, Backend, Mobile, Cybersecurity, Data, AI and more. Press Add roadmap to start a new field anytime.",
  },
  {
    target: '[data-tour="nav-daily"]',
    title: "Daily challenges",
    text: "Three short coding tasks every day. They give you XP and coins, with a bonus for finishing all three.",
  },
  {
    target: nav("simulator", "/simulator"),
    title: "Simulator",
    text: "Work like in a real company: tasks arrive by mail with deadlines. Finishing on time earns coins.",
  },
  {
    target: nav("lessons", "/lessons"),
    title: "Lessons",
    text: "Each roadmap is a road of stages. Finish a stage to unlock the next one. Every lesson has three parts: Theory, Quiz and Lab.",
  },
  {
    target: nav("projects", "/projects"),
    title: "Projects",
    text: "Build real projects with what you learned. They are the best thing to show in your portfolio.",
  },
  {
    target: nav("resources", "/resources"),
    title: "Resources",
    text: "Hand-picked docs, tools and links for every field, all in one place.",
  },
  {
    target: nav("community", "/community"),
    title: "Community",
    text: "Ask questions and help other learners. You can spend coins to keep your own question at the top for 24 hours.",
  },
  {
    target: nav("messages", "/messages"),
    title: "Messages",
    text: "Chat with other learners. In the Shop you can get your own bubble colour and chat background.",
  },
  {
    target: nav("profile", "/profile"),
    title: "Profile",
    text: "Your public page. Open another learner's profile to follow them or send them a gift or coins.",
  },
  {
    target: nav("notes", "/notes"),
    title: "Notes",
    text: "Write your own notes while you learn and find them all here later.",
  },
  {
    target: nav("mistakes", "/mistakes"),
    title: "My Mistakes",
    text: "Quiz questions you answered wrong are collected here so you can practise them again.",
  },
  {
    target: nav("saved", "/saved"),
    title: "Saved",
    text: "Lessons you bookmarked to come back to.",
  },
  {
    target: nav("achievements", "/achievements"),
    title: "Achievements",
    text: "Earn badges for finished stages, streaks and milestones.",
  },
  {
    target: nav("shop", "/shop"),
    title: "Coin shop",
    text: "Spend coins on streak badges, name colours, editor themes, DevBot clothes and skins, banners, frames and more. Coins never buy lessons or certificates.",
  },
  {
    target: nav("certificates", "/certificates"),
    title: "Certificates",
    text: "Complete a roadmap and its final exam to get a certificate you can share.",
  },
  {
    target: nav("settings", "/settings"),
    title: "Settings",
    text: "Change your profile, theme, language and learning goals.",
  },
  {
    target: ".db",
    title: "DevBot",
    text: "Your robot buddy. Ask it how anything on DevUp works, drag it wherever you like, and dress it up from the Shop.",
  },
  {
    target: nav("help", "/help"),
    title: "Help",
    text: "Stuck on something? Ask the chatbot, browse the FAQ or write to support.",
  },
  {
    target: '[data-tour="tour-open"], .tour-open',
    title: "You're ready",
    text: "Pick a roadmap and start your first lesson. Want to see this tour again? Press How it works anytime.",
    last: true,
  },
];

// selektora uyğun ilk görünən element
const findTarget = (sel) => {
  if (!sel) return null;
  for (const el of document.querySelectorAll(sel)) {
    if (el.closest(".tour")) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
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
    // menu steps stay even when the menu is hidden (phones): the card sits in the middle
    setSteps(STEPS.filter((s) => !s.target || s.target.includes('"nav-') || findTarget(s.target)));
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
    if (tourPending()) timer = setTimeout(startTour, 900);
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
    if (el) el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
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
          <div className="tour-progress" aria-hidden="true">
            <i style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
          </div>
          <div className="tour-btns">
            {index > 0 && (
              <button type="button" className="tour-btn is-ghost" onClick={back}>
                {t("Back")}
              </button>
            )}
            <button type="button" className="tour-btn" onClick={next}>
              {step.last ? t("Finish") : index === 0 ? t("Start tour") : t("Next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
import "./MobilePicker.css";
import { useEffect, useState } from "react";
import { useT } from "../i18n/useT";

const OPTIONS = [
  {
    id: "React Native",
    icon: "⚛️",
    title: "React Native",
    desc: "Build Android and iOS apps using JavaScript or TypeScript and React.",
    points: [
      ["💻", "Uses JavaScript / TypeScript"],
      ["⚛️", "React-based development"],
      ["🔄", "Share code across Android and iOS"],
      ["🌐", "Great choice for React developers"],
    ],
    best: "Developers who already know React or want to use their JavaScript skills in mobile development.",
  },
  {
    id: "Flutter",
    icon: "🦋",
    title: "Flutter",
    desc: "Build cross-platform apps using Google's Flutter framework.",
    points: [
      ["🎯", "Uses Dart"],
      ["🌍", "Single codebase for Android, iOS (and web & desktop)"],
      ["🎨", "Rich UI customization with Widgets"],
      ["⚡", "Fast development with Hot Reload"],
    ],
    best: "Developers who want a dedicated cross-platform framework and highly customizable UI.",
  },
];

export default function MobilePicker({ open, current, onPick, onClose }) {
  const { t } = useT();
  const [selected, setSelected] = useState(current ?? null);
  const [prevOpen, setPrevOpen] = useState(open);

  // Pəncərə açılanda cari seçimi göstər
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setSelected(current ?? null);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const handleSelect = (id) => {
    setSelected(id); // Klik olunanda lokal state-i dəyiş
    if (onPick) onPick(id); // Əgər xarici funksiyan varsa onu çağır
  };

  return (
    <div
      className={"mp-overlay" + (open ? " is-open" : "")}
      onClick={onClose}
      aria-hidden={!open}
    >
      <div
        className="mp-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mp-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mp-bar">
          <h2 id="mp-title">{t("mobilepicker.choose_your_mobile_development_path")}</h2>
          <button
            className="mp-close"
            type="button"
            onClick={onClose}
            aria-label={t("mobilepicker.close")}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              stroke="#333333"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="mp-body">
          <p className="mp-sub">{t("mobilepicker.two_great_frameworks_one_mobile")}</p>

          <div className="mp-grid">
            {OPTIONS.map((o) => {
              const isChosen = selected === o.id;

              return (
                <div
                  key={o.id}
                  className={"mp-card" + (isChosen ? " is-current" : "")}
                >
                  <div className="mp-card-top">
                    <span className="mp-icon" aria-hidden="true">
                      {t(o.icon)}
                    </span>
                    <h3>{t(o.title)}</h3>
                  </div>
                  <p className="mp-desc">{t(o.desc)}</p>
                  <ul>
                    {o.points.map(([ic, tx]) => (
                      <li key={tx}>
                        <span aria-hidden="true">{t(ic)}</span>
                        {t(tx)}
                      </li>
                    ))}
                  </ul>
                  <p className="mp-best">
                    <b>{t("mobilepicker.best_for")}</b> {t(o.best)}
                  </p>
                  <button
                    type="button"
                    className="mp-btn"
                    onClick={() => handleSelect(o.id)}
                  >
                    {isChosen
                      ? t("Current path")
                      : current
                        ? `Switch to ${o.title}`
                        : `Choose ${o.title}`}
                  </button>
                </div>
              );
            })}
          </div>

          <p className="mp-foot">{t("mobilepicker.pick_the_technology_that_matches")}</p>
        </div>
      </div>
    </div>
  );
}

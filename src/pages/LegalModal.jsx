import { useEffect, useRef } from "react";
import "./LegalModal.css";

export default function LegalModal({ doc, onClose }) {
  const closeBtn = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (closeBtn.current) closeBtn.current.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="legal-overlay" onClick={onClose}>
      <div
        className="legal-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="legal-head">
          <div>
            <h2 id="legal-title">{doc.name}</h2>
            <p className="legal-meta">
              Version {doc.version} · Updated {doc.updated}
            </p>
          </div>
          <button
            type="button"
            className="legal-x"
            ref={closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className="legal-body">
          <p className="legal-intro">{doc.intro}</p>
          {doc.sections.map((s) => (
            <section key={s.h}>
              <h3>{s.h}</h3>
              {s.p && s.p.map((t, i) => <p key={i}>{t}</p>)}
              {s.ul && (
                <ul>
                  {s.ul.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <footer className="legal-foot">
          <button type="button" className="legal-close" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
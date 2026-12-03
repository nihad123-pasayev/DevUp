import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "./LegalModal.css";
import { useT } from "../i18n/useT";

export default function LegalModal({ doc, onClose }) {
  const { t } = useT();
  const closeBtn = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (closeBtn.current) closeBtn.current.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return createPortal(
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
            <h2 id="legal-title">{t(doc.name)}</h2>
            <p className="legal-meta">
              {t("Version")} {t(doc.version)} {t("· Updated")} {t(doc.updated)}
            </p>
          </div>
          <button
            type="button"
            className="legal-x"
            ref={closeBtn}
            onClick={onClose}
            aria-label={t("legalmodal.close")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className="legal-body">
          <p className="legal-intro">{t(doc.intro)}</p>
          {doc.sections.map((s) => (
            <section key={s.h}>
              <h3>{t(s.h)}</h3>
              {s.p && s.p.map((tx, i) => <p key={i}>{t(tx)}</p>)}
              {s.ul && (
                <ul>
                  {s.ul.map((tx, i) => (
                    <li key={i}>{t(tx)}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <footer className="legal-foot">
          <button type="button" className="legal-close" onClick={onClose}>{t("legalmodal.close")}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
import { useEffect } from "react";
import { createPortal } from "react-dom";
import LessonContent from "../pages/LessonContent.jsx";
import "../pages/LessonPage.css";

/* The lesson drawn by the same component and styles as the site, so headings, sizes and
   runnable code look exactly as learners will see them. It is put on <body>, away from
   the admin's own styles. */
export default function LessonPreview({ title, text, onClose }) {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  return createPortal(
    <div className="lp-shell" style={{ position: "fixed", inset: 0, zIndex: 1000, overflow: "auto" }}>
      <header className="lp-top">
        <strong>Preview</strong>
        <button type="button" className="lp-btn" onClick={onClose} style={{ marginLeft: "auto" }}>
          Close
        </button>
      </header>
      <main className="lp-main">
        <div className="lp-page">
          <div className="lp-head">
            <h1>{title}</h1>
          </div>
          <article className="lp-card">
            <LessonContent text={text} />
          </article>
        </div>
      </main>
    </div>,
    document.body,
  );
}

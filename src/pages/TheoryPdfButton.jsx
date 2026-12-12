import { useState } from "react";
import { useT } from "../i18n/useT";
import "./TheoryPdfButton.css";

export default function TheoryPdfButton({ fallbackTitle }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download(e) {
    const card = e.currentTarget.closest(".lp-card");
    const root = card?.querySelector(".lc");
    if (!root || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { downloadTheoryPdf } = await import("./theoryPdf.js");
      // the heading on screen is already in the chosen language
      const title = card.parentElement.querySelector("h1")?.textContent || fallbackTitle || "";
      const section = card.parentElement.querySelector(".lp-stage")?.textContent || "";
      await downloadTheoryPdf({ root, title, section, label: t("Theory") });
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <div className="tpdf">
      <button type="button" className="tpdf-btn" onClick={download} disabled={busy}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
        </svg>
        {busy ? t("Preparing PDF…") : t("Download as PDF")}
      </button>
      {failed && (
        <p className="tpdf-error" role="alert">
          {t("Couldn't create the PDF. Try again.")}
        </p>
      )}
    </div>
  );
}

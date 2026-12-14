import { useState } from "react";
import { useT } from "../i18n/useT";
import { LEGAL_DOCS } from "./legalDocuments";
import LegalModal from "./LegalModal";
import "./EntryFooter.css";
import { DOWNLOAD_URL, canDownload } from "../desktop.js";

const EMAILS = ["devup.support.az@gmail.com", "devup.team.az@gmail.com"];
const INSTAGRAM = "https://www.instagram.com/devup_2026";

// Gmail compose instead of mailto: many computers have no mail app set up
const compose = (to) =>
  "https://mail.google.com/mail/?" + new URLSearchParams({ view: "cm", fs: "1", to }).toString();

function Icon({ children }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export default function EntryFooter({ brand }) {
  const { t } = useT();
  const [doc, setDoc] = useState(null);

  return (
    <footer className="efoot">
      <div className="wrap">
        <div className="efoot-grid">
          <div className="efoot-about">
            <div className="efoot-brand">{brand}</div>
            <p>{t("entry.footer_about")}</p>
          </div>

          <nav>
            <h4>{t("entry.footer_explore")}</h4>
            <a href="#fields">{t("entry.fields")}</a>
            <a href="#how">{t("entry.how_it_works")}</a>
            <a href="#about">{t("entry.about")}</a>
            {canDownload && <a href={DOWNLOAD_URL}>{t("Download for Windows")}</a>}
          </nav>

          <nav>
            <h4>{t("entry.footer_legal")}</h4>
            {LEGAL_DOCS.map((d) => (
              <button type="button" key={d.id} onClick={() => setDoc(d)}>
                {t(d.name)}
              </button>
            ))}
          </nav>

          <nav className="efoot-contact">
            <h4>{t("entry.footer_contact")}</h4>
            {EMAILS.map((email) => (
              <a key={email} href={compose(email)} target="_blank" rel="noopener noreferrer">
                <Icon>
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </Icon>
                <span>{email}</span>
              </a>
            ))}
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer">
              <Icon>
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <path d="M17.5 6.5h.01" />
              </Icon>
              <span>Instagram</span>
            </a>
          </nav>
        </div>

        <div className="efoot-bar">© 2026 DevUp. {t("entry.footer_rights")}</div>
      </div>
      {doc && <LegalModal doc={doc} onClose={() => setDoc(null)} />}
    </footer>
  );
}

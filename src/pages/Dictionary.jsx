import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../supabaseclient";
import { useT } from "../i18n/useT";
import { OPEN_EVENT } from "./dictionaryApi.js";
import "./Dictionary.css";

const SUGGESTED = ["API", "Docker", "JWT", "Big O notation", "Git", "SQL injection", "Cache", "DNS"];

export default function DictionaryModal() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  const timer = useRef(0);
  const seq = useRef(0);
  const inputRef = useRef(null);

  function run(text) {
    const s = text.trim();
    const my = ++seq.current;
    clearTimeout(timer.current);
    if (!s) {
      setRows(null);
      return;
    }
    timer.current = setTimeout(async () => {
      const { data, error } = await supabase.rpc("search_terms", { p_q: s });
      if (my !== seq.current || error) return;
      setRows(data || []);
      if (!data?.length) supabase.rpc("log_term_miss", { p_q: s });
    }, 180);
  }

  function change(text) {
    setQ(text);
    run(text);
  }

  useEffect(() => {
    function onOpen(e) {
      const query = e.detail?.query || "";
      setOpen(true);
      setQ(query);
      run(query);
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="dict-bg" onMouseDown={() => setOpen(false)}>
      <div
        className="dict-box"
        role="dialog"
        aria-modal="true"
        aria-label={t("IT Dictionary")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="dict-search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            autoFocus
            value={q}
            maxLength={60}
            onChange={(e) => change(e.target.value)}
            placeholder={t("Type an IT term, like API or Docker")}
            aria-label={t("IT Dictionary")}
          />
          <button type="button" className="dict-close" onClick={() => setOpen(false)}>
            Esc
          </button>
        </div>

        <div className="dict-body">
          {rows === null && (
            <>
              <p className="dict-hint">{t("Popular terms")}</p>
              <div className="dict-chips">
                {SUGGESTED.map((s) => (
                  <button key={s} type="button" className="dict-chip" onClick={() => change(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}

          {rows && rows.length > 0 &&
            rows.map((r) => (
              <article className="dict-card" key={r.id}>
                <h3>
                  {r.term}
                  <span className="dict-cat">{r.category}</span>
                </h3>
                <p>{r.short}</p>
              </article>
            ))}

          {rows && rows.length === 0 && (
            <div className="dict-none">
              <b>{t("Not in the dictionary yet")}</b>
              {t("We noted your search and will add it. In a lesson, you can also ask the AI helper.")}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

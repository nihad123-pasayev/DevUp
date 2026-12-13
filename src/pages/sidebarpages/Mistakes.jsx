import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient.js";
import { useT } from "../../i18n/useT";
import "./Mistakes.css";

function Question({ text }) {
  const parts = String(text).replace(/\\n/g, "\n").split(/```[a-zA-Z]*\s*([\s\S]*?)```/g);
  return parts.map((part, i) =>
    i % 2 ? (
      <pre key={i}>
        <code>{part.trim()}</code>
      </pre>
    ) : (
      part.trim() && <p key={i}>{part.trim()}</p>
    ),
  );
}

function Card({ item, onSolved }) {
  const { t } = useT();
  const { q, options, answer, why, picked } = item.payload;
  const [mode, setMode] = useState(""); // "" | "retry" | "show"
  const [choice, setChoice] = useState(null);
  const open = mode === "show" || choice !== null;
  const solved = mode === "retry" && choice === answer;

  return (
    <article className="mk-card">
      <Question text={q} />
      {mode === "retry" ? (
        <div className="mk-options">
          {options.map((o, i) => (
            <button
              key={i}
              type="button"
              disabled={choice !== null}
              className={choice === null ? "" : i === answer ? "is-right" : i === choice ? "is-wrong" : ""}
              onClick={() => setChoice(i)}
            >
              {o}
            </button>
          ))}
        </div>
      ) : (
        <>
          {picked != null && (
            <p className="mk-line is-wrong">
              <b>{t("mistakes.your_answer")}</b> {options[picked]}
            </p>
          )}
          {mode === "show" && (
            <p className="mk-line is-right">
              <b>{t("mistakes.correct_answer")}</b> {options[answer]}
            </p>
          )}
        </>
      )}
      {open && why && <p className="mk-why">{why}</p>}
      <div className="mk-actions">
        {solved ? (
          <button type="button" className="mk-btn is-primary" onClick={() => onSolved(item)}>
            {t("mistakes.done")}
          </button>
        ) : (
          <button
            type="button"
            className="mk-btn is-primary"
            onClick={() => {
              setMode("retry");
              setChoice(null);
            }}
          >
            {t("mistakes.try_again")}
          </button>
        )}
        {mode !== "retry" && (
          <button type="button" className="mk-btn" onClick={() => setMode(mode ? "" : "show")}>
            {t(mode ? "mistakes.hide_answer" : "mistakes.show_answer")}
          </button>
        )}
        {item.link && (
          <Link className="mk-link" to={item.link}>
            {t("mistakes.open_lesson")}
          </Link>
        )}
      </div>
    </article>
  );
}

// a lab step: what the check said; it leaves the list when the step is passed
function LabCard({ item }) {
  const { t } = useT();
  const { step, problems } = item.payload;
  return (
    <article className="mk-card">
      <p>{t(step)}</p>
      {problems.map((p, i) => (
        <p key={i} className="mk-line is-wrong">
          {t(p)}
        </p>
      ))}
      <div className="mk-actions">
        <Link className="mk-btn is-primary" to={item.link}>
          {t("mistakes.open_lesson")}
        </Link>
      </div>
    </article>
  );
}

export default function Mistakes() {
  const { t } = useT();
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    supabase
      .from("saved_items")
      .select("id, link, payload, created_at")
      .eq("item_type", "mistake")
      .eq("status", "todo")
      .order("created_at", { ascending: false })
      .then(async ({ data, error }) => {
        if (off) return;
        if (error) setFailed(true);
        const list = (data || []).filter(
          (i) => Array.isArray(i.payload?.options) || i.payload?.kind === "lab",
        );
        // older saved mistakes have no lesson name: take it from their link
        const idOf = (i) => !i.payload.unit && i.link?.match(/\/lessons\/lesson\/([0-9a-f-]{36})/)?.[1];
        const ids = [...new Set(list.map(idOf).filter(Boolean))];
        if (ids.length) {
          const { data: lessons } = await supabase.from("lessons").select("id, title").in("id", ids);
          const titles = Object.fromEntries((lessons || []).map((l) => [l.id, l.title]));
          list.forEach((i) => {
            const id = idOf(i);
            if (id) i.payload = { ...i.payload, unit: titles[id] };
          });
        }
        if (!off) setItems(list);
      });
    return () => {
      off = true;
    };
  }, []);

  async function solved(item) {
    const { error } = await supabase.from("saved_items").update({ status: "done" }).eq("id", item.id);
    if (error) return setFailed(true);
    setItems((list) => list.filter((i) => i.id !== item.id));
  }

  const groups = {};
  (items || []).forEach((i) => {
    (groups[i.payload.unit || ""] ||= []).push(i);
  });

  return (
    <Sidebar>
      <div className="mk">
        <h1>{t("My Mistakes")}</h1>
        <p className="mk-sub">{t("mistakes.intro")}</p>
        {failed && <p className="mk-line is-wrong" role="alert">{t("mistakes.failed")}</p>}
        {items && !items.length && !failed && <p className="mk-empty">{t("mistakes.empty")}</p>}
        {Object.entries(groups).map(([unit, list]) => (
          <section key={unit}>
            <h2>
              {unit || t("mistakes.other")} <span>{list.length}</span>
            </h2>
            {list.map((i) =>
              i.payload.kind === "lab" ? (
                <LabCard key={i.id} item={i} />
              ) : (
                <Card key={i.id} item={i} onSolved={solved} />
              ),
            )}
          </section>
        ))}
      </div>
    </Sidebar>
  );
}

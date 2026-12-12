import { useEffect, useState } from "react";
import { supabase } from "../supabaseclient.js";
import { useT } from "../i18n/useT";
import "./LessonFeedback.css";

const KINDS = ["text", "code", "video", "other"];

/* Give it key={lessonId} so the state resets on another lesson */
export default function LessonFeedback({ lessonId, hasVideo }) {
  const { t } = useT();
  const [vote, setVote] = useState(null); // true | false | null
  const [panel, setPanel] = useState(""); // "" | "down" | "report"
  const [kind, setKind] = useState("text");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    supabase
      .from("lesson_votes")
      .select("helpful")
      .eq("lesson_id", lessonId)
      .maybeSingle()
      .then(({ data }) => {
        if (!off && data) setVote(data.helpful);
      });
    return () => {
      off = true;
    };
  }, [lessonId]);

  async function rate(helpful, comment) {
    setBusy(true);
    const row = { lesson_id: lessonId, helpful, updated_at: new Date().toISOString() };
    if (comment !== undefined) row.comment = comment || null;
    const { error } = await supabase
      .from("lesson_votes")
      .upsert(row, { onConflict: "user_id,lesson_id" });
    setBusy(false);
    if (error) return setNote("feedback.failed");
    setVote(helpful);
    const ask = !helpful && comment === undefined;
    setPanel(ask ? "down" : "");
    setText("");
    setNote(ask ? "" : "feedback.thanks");
  }

  async function report(e) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc("report_lesson", {
      p_lesson: lessonId,
      p_kind: kind,
      p_message: text,
    });
    setBusy(false);
    if (error)
      return setNote(error.message?.includes("REPORT_LIMIT") ? "feedback.limit" : "feedback.failed");
    setPanel("");
    setText("");
    setNote("feedback.sent");
  }

  function toggleReport() {
    setPanel(panel === "report" ? "" : "report");
    setText("");
    setNote("");
  }

  return (
    <section className="lf">
      <div className="lf-row">
        <span>{t("feedback.question")}</span>
        {[true, false].map((v) => (
          <button
            key={String(v)}
            type="button"
            className={"lf-vote" + (vote === v ? " is-on" : "")}
            aria-pressed={vote === v}
            aria-label={t(v ? "feedback.yes" : "feedback.no")}
            title={t(v ? "feedback.yes" : "feedback.no")}
            disabled={busy}
            onClick={() => rate(v)}
          >
            {v ? "👍" : "👎"}
          </button>
        ))}
        <button type="button" className="lf-link" onClick={toggleReport}>
          ⚑ {t("feedback.report")}
        </button>
        {note && (
          <em className="lf-note" role="status">
            {t(note)}
          </em>
        )}
      </div>

      {panel === "down" && (
        <form
          className="lf-form"
          onSubmit={(e) => {
            e.preventDefault();
            rate(false, text.trim());
          }}
        >
          <textarea
            value={text}
            maxLength={1000}
            rows={3}
            placeholder={t("feedback.what_wrong")}
            aria-label={t("feedback.what_wrong")}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="lf-send" disabled={busy || !text.trim()}>
            {t("feedback.send")}
          </button>
        </form>
      )}

      {panel === "report" && (
        <form className="lf-form" onSubmit={report}>
          <div className="lf-kinds">
            {KINDS.filter((k) => k !== "video" || hasVideo).map((k) => (
              <button
                key={k}
                type="button"
                className={kind === k ? "is-on" : ""}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {t("feedback.kind_" + k)}
              </button>
            ))}
          </div>
          <textarea
            value={text}
            maxLength={1000}
            rows={3}
            placeholder={t("feedback.describe")}
            aria-label={t("feedback.describe")}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="lf-send" disabled={busy || text.trim().length < 5}>
            {t("feedback.send")}
          </button>
        </form>
      )}
    </section>
  );
}

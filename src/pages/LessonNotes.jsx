import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "/src/supabaseclient.js";
import "./sidebarpages/Notes.css";
import { useT } from "../i18n/useT";
import { autoFenceCode } from "./autoCode";

const NOTE_FIELDS = [
  "Web",
  "Backend",
  "Mobile",
  "Cybersecurity",
  "Data",
  "Artificial Intelligence",
  "DevOps & Cloud",
];

// Slim bar above the lesson theory: take a note for this lesson
export default function LessonNotes({ lessonId, lessonTitle }) {
  const { t } = useT();
  const [count, setCount] = useState(0);
  const [lessonField, setLessonField] = useState(NOTE_FIELDS[0]);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    field: NOTE_FIELDS[0],
    title: "",
    content: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  // the note's field follows the roadmap this lesson belongs to
  useEffect(() => {
    let cancelled = false;
    supabase
      .from("lessons")
      .select("stages(roadmaps(field))")
      .eq("id", lessonId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const f = data?.stages?.roadmaps?.field;
        if (NOTE_FIELDS.includes(f)) setLessonField(f);
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("notes")
      .select("id", { count: "exact", head: true })
      .eq("lesson_id", lessonId)
      .then(({ count: total, error: err }) => {
        if (cancelled) return;
        setCount(err ? 0 : (total ?? 0));
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId, refresh]);

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(t);
  }, [saved]);

  function openModal() {
    setForm({ field: lessonField, title: lessonTitle ?? "", content: "" });
    setError("");
    setOpen(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      setError(t("Enter a title and your note."));
      return;
    }
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) {
      setBusy(false);
      setError(t("Log in to add notes."));
      return;
    }
    const { error: err } = await supabase.from("notes").insert({
      user_id: auth.user.id,
      lesson_id: lessonId,
      field: form.field,
      title: form.title.trim(),
      content: autoFenceCode(form.content.trim())
    });
    setBusy(false);
    if (err) {
      setError(t("Couldn't save the note. Try again."));
      return;
    }
    setOpen(false);
    setSaved(true);
    setRefresh((k) => k + 1);
  }

  return (
    <>
      <div className="lnotes-bar">
        <span className="lnotes-label">
          {t("lessonnotes.notes_for_lesson")}
          {count > 0 && <span className="lnotes-count">{t(count)}</span>}
        </span>
        <div className="lnotes-actions">
          {saved && (
            <span className="lnotes-saved" role="status">{t("lessonnotes.note_saved")}</span>
          )}
          {count > 0 && (
            <Link className="lnotes-link" to={`/notes?lesson=${lessonId}`}>{t("lessonnotes.view_notes")}</Link>
          )}
          <button type="button" className="lnotes-add" onClick={openModal}>{t("lessonnotes.take_a_note")}</button>
        </div>
      </div>

      {open && (
        <div className="notes-overlay">
          <div
            className="notes-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lnotes-title"
          >
            <form
              onSubmit={submit}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.currentTarget.requestSubmit();
                }
              }}
            >
              <div className="notes-modal-head">
                <h2 id="lnotes-title">{t("lessonnotes.note_for_this_lesson")}</h2>
                <button
                  type="button"
                  className="notes-close"
                  aria-label={t("lessonnotes.close")}
                  onClick={() => setOpen(false)}
                >{t("lessonnotes.text")}</button>
              </div>

              <div className="notes-modal-fields">
                <label htmlFor="lnote-field">{t("lessonnotes.field")}</label>
                <select
                  id="lnote-field"
                  value={form.field}
                  onChange={(e) => setForm({ ...form, field: e.target.value })}
                >
                  {NOTE_FIELDS.map((f) => (
                    <option key={f}>{t(f)}</option>
                  ))}
                </select>

                <label htmlFor="lnote-title">{t("lessonnotes.title")}</label>
                <input
                  id="lnote-title"
                  type="text"
                  value={form.title}
                  onChange={(e) => {
                    setForm({ ...form, title: e.target.value });
                    setError("");
                  }}
                />

                <label htmlFor="lnote-content">{t("lessonnotes.note")}</label>
                <textarea
                  id="lnote-content"
                  rows={8}
                  autoFocus
                  value={form.content}
                  onChange={(e) => {
                    setForm({ ...form, content: e.target.value });
                    setError("");
                  }}
                  placeholder={t("lessonnotes.write_in_your_own_words")}
                />
              </div>

              {error && <p className="notes-error">{t(error)}</p>}
              <div className="notes-modal-actions">
                <button type="submit" className="notes-primary" disabled={busy}>
                  {busy ? t("Saving...") : t("Save note")}
                </button>
                <button
                  type="button"
                  className="notes-secondary"
                  onClick={() => setOpen(false)}
                >{t("lessonnotes.cancel")}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { callAdmin } from "../actions";
import { fitsText, formatQuiz, parseQuiz, wordDifference } from "../lessonText";
import Page from "../Page";
import { runRpc, useRpc } from "../useRpc";

const pretty = (v) => (v == null ? "" : JSON.stringify(v, null, 2));

function Editor({ id }) {
  const state = useRpc("admin_lesson", { p_id: id });
  if (!state.data) return <p className="ad-mute">{state.error || "Loading..."}</p>;
  return <Form id={id} lesson={state.data} />;
}

function Form({ id, lesson }) {
  // a quiz the text format cannot hold stays as JSON, so nothing is lost
  const [asText] = useState(() => fitsText(lesson.quiz));
  const [theory, setTheory] = useState(lesson.theory ?? "");
  const [video, setVideo] = useState(lesson.video_url ?? "");
  const [quiz, setQuiz] = useState(() => (asText ? formatQuiz(lesson.quiz) : pretty(lesson.quiz)));
  const [lab, setLab] = useState(pretty(lesson.lab_data));
  const [count, setCount] = useState(20);
  const [typed, setTyped] = useState(null); // the text as it was before AI touched it
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const exam = lesson.kind === "exam";
  const changed = typed === null ? "" : wordDifference(typed, theory);

  async function ai(action) {
    setBusy(action);
    setNote("");
    const { data, error } = await callAdmin({ action, text: theory, count }, "admin-lesson-ai");
    setBusy("");
    if (error) return setNote(error);
    if (action === "format") {
      setTyped((old) => old ?? theory);
      setTheory(data.text);
      setPreview(true);
    } else if (!quiz.trim() || window.confirm("Replace the quiz in the box with the new questions?")) {
      setQuiz(asText ? formatQuiz(data.quiz) : pretty(data.quiz));
      setNote(`${data.quiz.length} questions written. Check every right answer (*) before saving.`);
    }
  }

  async function save(e) {
    e.preventDefault();
    let q = null;
    let l;
    try {
      if (quiz.trim()) q = asText ? parseQuiz(quiz) : JSON.parse(quiz);
      l = lab.trim() ? JSON.parse(lab) : null;
    } catch (err) {
      setNote(err.message);
      return;
    }
    const warn = changed ? "AI changed some words. " : "";
    if (!window.confirm(warn + "Save? Learners will see the change at once.")) return;
    const r = await runRpc("admin_save_lesson", { p_id: id, p_theory: theory, p_video: video, p_quiz: q, p_lab: l });
    setNote(r.ok ? "Saved." : "Not saved.");
  }

  return (
    <form className="ad-card ad-form" onSubmit={save}>
      <h2>{lesson.title}</h2>
      {!lesson.has_content && <p className="ad-mute">This lesson is empty. Saving publishes it.</p>}
      <label>
        Video link
        <input value={video} onChange={(e) => setVideo(e.target.value)} />
      </label>
      <label>
        Theory (## for a heading, three backticks around code)
        <textarea rows={16} value={theory} onChange={(e) => setTheory(e.target.value)} />
      </label>
      <div className="ad-tools">
        <button type="button" disabled={!!busy || !theory.trim()} onClick={() => ai("format")}>
          {busy === "format" ? "Formatting..." : "Format with AI"}
        </button>
        <button type="button" disabled={!theory.trim()} onClick={() => setPreview(!preview)}>
          {preview ? "Hide preview" : "Preview"}
        </button>
        {typed !== null && (
          <button type="button" onClick={() => { setTheory(typed); setTyped(null); }}>
            Undo AI
          </button>
        )}
      </div>
      {changed && (
        <p className="ad-error" role="alert">
          Words differ from your text. {changed}
        </p>
      )}
      {preview && (
        <div className="ad-preview">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{theory}</ReactMarkdown>
        </div>
      )}
      {exam ? (
        <p className="ad-mute">Exam questions are stored separately and are not edited here.</p>
      ) : (
        <>
          <label>
            {asText ? "Quiz (Q: question, - wrong, * right, Why: explanation)" : "Quiz (JSON)"}
            <textarea className="ad-code" rows={14} spellCheck={false} value={quiz} onChange={(e) => setQuiz(e.target.value)} />
          </label>
          <div className="ad-tools">
            <select aria-label="Number of questions" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[5, 10, 20, 25].map((n) => (
                <option key={n} value={n}>
                  {n} questions
                </option>
              ))}
            </select>
            <button type="button" disabled={!!busy || !theory.trim()} onClick={() => ai("quiz")}>
              {busy === "quiz" ? "Writing..." : "Create quiz with AI"}
            </button>
          </div>
          <label>
            Lab or project (JSON)
            <textarea className="ad-code" rows={8} spellCheck={false} value={lab} onChange={(e) => setLab(e.target.value)} />
          </label>
        </>
      )}
      <button type="submit" className="ad-primary" disabled={!!busy}>
        Save lesson
      </button>
      {note && <p role="status">{note}</p>}
    </form>
  );
}

export default function Content() {
  const state = useRpc("admin_tree");
  const [road, setRoad] = useState("");
  const [stage, setStage] = useState("");
  const [lesson, setLesson] = useState("");
  const roads = state.data ?? [];
  const stages = roads.find((r) => r.id === road)?.stages ?? [];
  const lessons = stages.find((s) => s.id === stage)?.lessons ?? [];

  const pick = (label, value, set, items) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{label}</option>
      {items.map((x) => (
        <option value={x.id} key={x.id}>
          {x.title}
        </option>
      ))}
    </select>
  );

  return (
    <Page title="Content" text="Write or fix lesson text, video, quiz and lab." state={state}>
      <div className="ad-tools">
        {pick("Roadmap", road, (v) => { setRoad(v); setStage(""); setLesson(""); }, roads)}
        {pick("Unit", stage, (v) => { setStage(v); setLesson(""); }, stages)}
        {pick("Lesson", lesson, setLesson, lessons)}
      </div>
      {lesson && <Editor id={lesson} key={lesson} />}
    </Page>
  );
}

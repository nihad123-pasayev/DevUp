import "./FinalExamPage.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "../supabaseclient.js";
import { playCelebration } from "./UnitCelebration.js";
import { useT } from "../i18n/useT";

const MAX_LEAVES = 10; // tab switches allowed during one attempt
const CERT_PATH = "/certificates"; // Certificates bölməsinin yolu
const LESSONS_PATH = "/lessons";
const CONFETTI_COLORS = ["#f5b82e", "#0b6be8", "#2e9e6b", "#e5484d", "#8b5cf6", "#14b8c4"];

const hasAnswer = (a) => (Array.isArray(a) ? a.length > 0 : a !== undefined);
const key = (id) => `finalexam:${id}`;
const loadSaved = (id) => {
  try {
    return JSON.parse(localStorage.getItem(key(id)) || "null");
  } catch {
    return null;
  }
};
const saveState = (id, v) => {
  try {
    if (v) localStorage.setItem(key(id), JSON.stringify(v));
    else localStorage.removeItem(key(id));
  } catch {
    /* ignore */
  }
};
const fmt = (s) => {
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};
const fmtUsed = (s) => {
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${s % 60}s`;
};

function Trophy() {
  return (
    <svg className="fx-trophy" viewBox="0 0 120 120" aria-hidden="true">
      <path d="M36 14h48v30a24 24 0 0 1-48 0z" fill="#f5b82e" />
      <path d="M36 22H22v8a18 18 0 0 0 18 18" fill="none" stroke="#e29a0b" strokeWidth="6" strokeLinecap="round" />
      <path d="M84 22h14v8a18 18 0 0 1-18 18" fill="none" stroke="#e29a0b" strokeWidth="6" strokeLinecap="round" />
      <path d="M48 22v22a12 12 0 0 0 6 10" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" />
      <rect x="54" y="68" width="12" height="16" fill="#e29a0b" />
      <rect x="40" y="84" width="40" height="10" rx="3" fill="#f5b82e" />
      <rect x="34" y="94" width="52" height="10" rx="3" fill="#e29a0b" />
    </svg>
  );
}

// Konfeti yuxarıdan düşür və ekranın altına çatanda yox olur (altda yığılmır)
// Math.random render zamanı çağırılmasın deyə sabit "təsadüfi" ədəd (həmişə eyni nəticə)
const rnd = (i, k) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const PIECES = Array.from({ length: 90 }, (_, i) => ({
  i,
  left: rnd(i, 1) * 100,
  delay: rnd(i, 2) * 1.6,
  dur: 2.6 + rnd(i, 3) * 2.2,
  drift: (rnd(i, 4) - 0.5) * 160,
  rot: 360 + rnd(i, 5) * 720,
  w: 6 + rnd(i, 6) * 6,
  h: 8 + rnd(i, 7) * 8,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

function Confetti() {
  const pieces = PIECES;
  return (
    <div className="fx-confetti" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.i}
          className="fx-piece"
          style={{
            left: `${p.left}%`,
            width: p.w,
            height: p.h,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            "--drift": `${p.drift}px`,
            "--rot": `${p.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}

export default function FinalExamPage() {
  const { t } = useT();
  const { id } = useParams();
  const navigate = useNavigate();
  const [res, setRes] = useState({ id: null, lesson: null, content: null });
  // Yarımçıq imtahan varsa, ilk renderdən bərpa olunur (effect lazım deyil)
  const [saved] = useState(() => loadSaved(id));
  const [phase, setPhase] = useState(saved?.start ? "exam" : "intro"); // intro | exam | result
  const [answers, setAnswers] = useState(saved?.answers || {});
  const [cur, setCur] = useState(saved?.cur || 0);
  const [start, setStart] = useState(saved?.start || 0);
  const [now, setNow] = useState(0);
  const [result, setResult] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [confetti, setConfetti] = useState(false);
  const [sendError, setSendError] = useState("");
  const [missing, setMissing] = useState([]); // project and unit quizzes that are still open
  const [leaves, setLeaves] = useState(saved?.leaves || 0);
  const finishing = useRef(false);
  const failed = useRef(false); // stops the timer from resending every second

  useEffect(() => {
    let off = false;
    Promise.all([
      supabase.from("lessons").select("*").eq("id", id).maybeSingle(),
      supabase.from("lesson_content").select("*").eq("lesson_id", id).maybeSingle(),
    ]).then(([l, c]) => {
      if (off) return;
      setRes({ id, lesson: l.data, content: c.data });
    });
    return () => {
      off = true;
    };
  }, [id]);

  // the exam opens only after the unit quizzes and the project (grade_exam checks this too)
  useEffect(() => {
    let off = false;
    supabase.rpc("exam_missing", { p_lesson: id }).then(({ data }) => {
      if (!off) setMissing(data || []);
    });
    return () => {
      off = true;
    };
  }, [id]);
  const project = missing.find((m) => m.kind === "project");
  const quizzes = missing.filter((m) => m.kind === "quiz");
  const caught = phase === "exam" && leaves > MAX_LEAVES; // the attempt is thrown away

  const questions = useMemo(
    () => (Array.isArray(res.content?.quiz) ? res.content.quiz : []),
    [res.content],
  );
  const limitSec = (res.lesson?.time_limit_minutes || 90) * 60;
  const passMark = res.lesson?.pass_score || 70;
  const loading = res.id !== id;

  const ready = !loading && questions.length > 0;
  const left =
    phase === "exam" && now
      ? Math.max(0, limitSec - Math.floor((now - start) / 1000))
      : limitSec;

  const finish = useCallback(
    async (auto = false) => {
      if (finishing.current || (auto && failed.current)) return;
      finishing.current = true;
      const used = Math.min(limitSec, Math.round((Date.now() - start) / 1000));
      setConfirm(false);
      // graded on the server; the browser never decides who passed
      const { data, error } = await supabase.rpc("grade_exam", { p_lesson: id, p_answers: answers });
      if (error || !data) {
        failed.current = true;
        finishing.current = false; // answers stay saved, the user can submit again
        setSendError(
          error?.message?.includes("EXAM_LIMIT")
            ? "You've used all 5 attempts for today. Try again tomorrow."
            : error?.message?.includes("PROJECT_REQUIRED")
              ? "Finish the certification project first."
              : error?.message?.includes("UNIT_QUIZ_REQUIRED")
              ? "Pass these unit quizzes first:"
              : "Couldn't submit the exam. Check your connection and try again.",
        );
        return;
      }
      const { correct, pct, passed, units } = data;
      saveState(id, null);
      setSendError("");
      setResult({ correct, pct, passed, used, units, auto });
      setPhase("result");
      if (passed) {
        setConfetti(true);
        playCelebration();
        setTimeout(() => setConfetti(false), 7000);
        // Sertifikat yaradılır və təbrik emaili göndərilir (xəta olsa imtahan nəticəsinə təsir etmir)
        supabase.functions
          .invoke("send-certificate-email", { body: { lessonId: id } })
          .catch(() => {});
      }
    },
    [answers, id, limitSec, start],
  );

  // Taymer (state yalnız callback daxilində yenilənir)
  useEffect(() => {
    if (phase !== "exam" || !ready || caught) return undefined;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (limitSec - Math.floor((t - start) / 1000) <= 0) finish(true);
    };
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [phase, ready, caught, start, limitSec, finish]);

  // Cavabları saxla
  useEffect(() => {
    if (phase === "exam") saveState(id, caught ? null : { start, answers, cur, leaves });
  }, [phase, id, start, answers, cur, leaves, caught]);

  // count how often the learner leaves this tab during the exam
  useEffect(() => {
    if (phase !== "exam") return undefined;
    let away = false;
    const leave = () => {
      if (!away) setLeaves((n) => n + 1);
      away = true;
    };
    const back = () => {
      away = false;
    };
    const visibility = () => (document.hidden ? leave() : back());
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [phase]);

  // Səhifədən çıxmaqdan qoru
  useEffect(() => {
    if (phase !== "exam") return undefined;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [phase]);

  function begin() {
    finishing.current = false;
    failed.current = false;
    setSendError("");
    setAnswers({});
    setCur(0);
    setResult(null);
    setLeaves(0);
    const t = Date.now();
    setStart(t);
    setNow(t);
    setPhase("exam");
  }

  if (loading) return <div className="fx-page"><p className="fx-muted">{t("finalexam.loading")}</p></div>;
  if (!res.lesson || !questions.length)
    return (
      <div className="fx-page">
        <div className="fx-card">
          <h1>{t("finalexam.final_exam")}</h1>
          <p className="fx-muted">{t("finalexam.the_exam_questions_are_not")}</p>
          <button className="fx-btn" onClick={() => navigate(LESSONS_PATH)}>{t("finalexam.back_to_lessons")}</button>
        </div>
      </div>
    );

  /* ---------- INTRO ---------- */
  if (phase === "intro")
    return (
      <div className="fx-page">
        <div className="fx-card">
          <div className="fx-badge">{t("finalexam.final_exam")}</div>
          <h1>{t("finalexam.prove_what_you_learned")}</h1>
          <p className="fx-muted">{t("finalexam.this_exam_covers_all_units")}</p>
          <div className="fx-facts">
            <div><b>{questions.length}</b><span>{t("finalexam.multiple_choice_questions")}</span></div>
            <div><b>{t("common.min", { n: Math.round(limitSec / 60) })}</b><span>{t("finalexam.time_limit")}</span></div>
            <div><b>{t(passMark)}%</b><span>{t("finalexam.to_pass")}</span></div>
          </div>
          <ul className="fx-rules">
            <li>{t("finalexam.the_timer_starts_when_you")}</li>
            <li>{t("finalexam.you_can_move_between_questions")}</li>
            <li>{t("finalexam.when_time_runs_out_the")}</li>
            <li>{t("finalexam.passing_completes_the_whole_field")}</li>
            <li>{t("Copying is turned off during the exam.")}</li>
            <li>{t("Leaving this tab more than 10 times cancels the attempt.")}</li>
          </ul>
          {project && <p className="fx-muted" role="alert">{t("Finish the certification project first.")}</p>}
          {quizzes.length > 0 && (
            <div role="alert">
              <p className="fx-muted">{t("Pass these unit quizzes first:")}</p>
              <ul className="fx-rules">
                {quizzes.map((m) => (
                  <li key={m.lesson_id}>
                    <Link to={`/lessons/lesson/${m.lesson_id}`}>{t(m.unit)}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="fx-actions">
            <button className="fx-btn" onClick={() => navigate(LESSONS_PATH)}>{t("finalexam.back")}</button>
            {project && !quizzes.length ? (
              <button className="fx-btn is-primary" onClick={() => navigate(`/capstone/${project.lesson_id}`)}>{t("Go to the project")}</button>
            ) : (
              <button className="fx-btn is-primary" onClick={begin} disabled={missing.length > 0}>{t("finalexam.start_exam")}</button>
            )}
          </div>
        </div>
      </div>
    );

  /* ---------- TOO MANY TAB SWITCHES ---------- */
  if (caught)
    return (
      <div className="fx-page">
        <div className="fx-card" role="alert">
          <h1>{t("Copying was detected. Please try again.")}</h1>
          <p className="fx-muted">{t("Don't switch to other tabs. This is so that you really learn the material.")}</p>
          <div className="fx-actions is-center">
            <button
              className="fx-btn is-primary"
              onClick={() => {
                setLeaves(0);
                setAnswers({});
                setCur(0);
                setPhase("intro");
              }}
            >
              {t("Try again")}
            </button>
          </div>
        </div>
      </div>
    );

  /* ---------- EXAM ---------- */
  if (phase === "exam") {
    const q = questions[cur];
    const answered = questions.filter((_, i) => hasAnswer(answers[i])).length;
    const low = left <= 900; // 15 dəqiqədən az qalanda qırmızı
    return (
      <div
        className="fx-page is-exam"
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        style={{ userSelect: "none", WebkitUserSelect: "none" }}
      >
        <header className="fx-top">
          <div className="fx-top-l">
            <b>{t("finalexam.final_exam")}</b>
            <span className="fx-muted">{t("common.answered_of", { a: answered, total: questions.length })}</span>
            {leaves > 0 && (
              <span className="fx-muted" role="status">
                {t("Tab switches: {n}/10", { n: leaves })}
              </span>
            )}
          </div>
          <div className={"fx-timer" + (low ? " is-low" : "")} role="timer" aria-label={t("finalexam.time_left")}>
            {fmt(left)}
          </div>
          <button className="fx-btn is-primary" onClick={() => setConfirm(true)}>{t("finalexam.finish")}</button>
        </header>

        {sendError && (
          <p className="fx-muted" role="alert">
            {t(sendError)}{" "}
            <button className="fx-btn" onClick={() => finish(false)}>{t("finalexam.submit")}</button>
          </p>
        )}

        <div className="fx-bar"><i style={{ width: `${(answered / questions.length) * 100}%` }} /></div>

        <div className="fx-main">
          <section className="fx-card fx-q">
            <div className="fx-qmeta">{t("common.question_of", { n: cur + 1, total: questions.length })}</div>
            <div className="fx-qtext">
              {q.q.split("```").map((seg, k) =>
                k % 2 ? (
                  <pre key={k} className="fx-code"><code>{seg.replace(/^\n|\n$/g, "")}</code></pre>
                ) : (
                  seg.trim() && <p key={k}>{seg.trim()}</p>
                ),
              )}
            </div>
            {q.multi && (
              <div className="fx-hint">{t("finalexam.select_all", { n: q.pick ?? q.answers.length })}</div>
            )}
            <div className="fx-opts" role={q.multi ? "group" : "radiogroup"}>
              {q.options.map((o, i) => {
                const sel = q.multi
                  ? Array.isArray(answers[cur]) && answers[cur].includes(i)
                  : answers[cur] === i;
                return (
                  <button
                    key={i}
                    type="button"
                    role={q.multi ? "checkbox" : "radio"}
                    aria-checked={sel}
                    className={"fx-opt" + (sel ? " is-sel" : "") + (q.multi ? " is-multi" : "")}
                    onClick={() =>
                      setAnswers((a) => {
                        if (!q.multi) return { ...a, [cur]: i };
                        const prev = Array.isArray(a[cur]) ? a[cur] : [];
                        const next = prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i];
                        return { ...a, [cur]: next };
                      })
                    }
                  >
                    <span className="fx-letter">{q.multi ? (sel ? "\u2713" : "") : "ABCDE"[i]}</span>
                    <span>{t(o)}</span>
                  </button>
                );
              })}
            </div>
            <div className="fx-actions">
              <button className="fx-btn" disabled={cur === 0} onClick={() => setCur(cur - 1)}>{t("finalexam.previous")}</button>
              <button
                className="fx-btn is-primary"
                disabled={cur === questions.length - 1}
                onClick={() => setCur(cur + 1)}
              >{t("finalexam.next")}</button>
            </div>
          </section>

          <aside className="fx-card fx-nav" aria-label={t("finalexam.questions")}>
            <div className="fx-grid">
              {questions.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className={"fx-n" + (i === cur ? " is-cur" : "") + (hasAnswer(answers[i]) ? " is-done" : "")}
                  onClick={() => setCur(i)}
                  aria-label={t("common.question_n", { n: i + 1 }) + (hasAnswer(answers[i]) ? t("common.answered_suffix") : "")}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </aside>
        </div>

        {confirm && (
          <div className="fx-modal" role="dialog" aria-modal="true">
            <div className="fx-modal-card">
              <h3>{t("finalexam.finish_the_exam")}</h3>
              <p className="fx-muted">
                {questions.length - answered > 0
                  ? t("finalexam.unanswered_warn", { n: questions.length - answered })
                  : t("finalexam.answered_all")}
              </p>
              <div className="fx-actions">
                <button className="fx-btn" onClick={() => setConfirm(false)}>{t("finalexam.keep_going")}</button>
                <button className="fx-btn is-primary" onClick={() => finish(false)}>{t("finalexam.submit")}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ---------- RESULT ---------- */
  const r = result;
  const unitRows = Object.entries(r.units);

  if (r.passed)
    return (
      <div className="fx-page">
        {confetti && <Confetti />}
        <div className="fx-card fx-done">
          <Trophy />
          <h1>{t("finalexam.congratulations")}</h1>
          <p className="fx-lead">{t("finalexam.you_passed_the_final_exam")}</p>
          <div className="fx-stats">
            <div><b>{r.pct}%</b><span>{t("finalexam.your_score")}</span></div>
            <div><b>{t(r.correct)} / {questions.length}</b><span>{t("finalexam.correct_answers")}</span></div>
            <div><b>{fmtUsed(r.used)}</b><span>{t("finalexam.time_used")}</span></div>
          </div>
          <div className="fx-note">{t("finalexam.your_certificate_is_ready_you")}</div>
          <div className="fx-actions is-center">
            <button className="fx-btn" onClick={() => navigate(LESSONS_PATH)}>{t("finalexam.back_to_lessons")}</button>
            <button className="fx-btn is-primary" onClick={() => navigate(CERT_PATH)}>{t("finalexam.get_my_certificate")}</button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="fx-page">
      <div className="fx-card">
        <div className="fx-badge is-fail">{r.auto ? t("Time is up") : t("Not passed yet")}</div>
        <h1>{r.pct}%</h1>
        <p className="fx-muted">
          {t("finalexam.result_text", { a: r.correct, total: questions.length, pass: passMark })}
        </p>
        <div className="fx-units">
          {unitRows.map(([name, v]) => (
            <div key={name} className="fx-unit">
              <span>{t(name)}</span>
              <i><u style={{ width: `${(v.right / v.total) * 100}%` }} /></i>
              <b>{t(v.right)}/{v.total}</b>
            </div>
          ))}
        </div>
        <p className="fx-muted">{t("finalexam.review_the_units_where_your")}</p>
        <div className="fx-actions">
          <button className="fx-btn" onClick={() => navigate(LESSONS_PATH)}>{t("finalexam.back_to_lessons")}</button>
          <button className="fx-btn is-primary" onClick={begin}>{t("finalexam.try_again")}</button>
        </div>
      </div>
    </div>
  );
}
import "./LessonQuiz.css";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { mistakeKey } from "./mistakes.js";
import { useT } from "../i18n/useT";

const COUNT = 10; // hər cəhddə neçə sual
const PASS = 70; // keçid faizi
const LIMIT_MIN = 30; // vaxt limiti (dəqiqə)

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Bankdan təsadüfi suallar seçir, {name} yerinə istifadəçinin adını yazır və variantları qarışdırır
function makeRound(bank, name) {
  const fill = (s) => String(s).replaceAll("{name}", name || "Alex");
  return shuffle(bank)
    .slice(0, COUNT)
    .map((item) => ({
      key: mistakeKey(item.q),
      q: fill(item.q),
      why: fill(item.why),
      options: shuffle(
        item.options.map((text, i) => ({
          text: fill(text),
          correct: i === item.answer,
        })),
      ),
    }));
}

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return m + ":" + s;
}

function renderQuestion(text) {
  const normalized = String(text).replace(/\\n/g, "\n");
  const parts = normalized.split(/```[a-zA-Z]*\s*([\s\S]*?)```/g);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <pre key={idx} className="lq-code">
        <code>{part.trim()}</code>
      </pre>
    ) : (
      part.trim() && <span key={idx}>{part.trim()}</span>
    ),
  );
}

export default function LessonQuiz({
  bank,
  passed,
  onPass,
  onResults,
  userName,
  onActive,
}) {
  const { t } = useT();
  const [round, setRound] = useState(null); // null = başlanğıc ekranı
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]); // hər sual üçün seçilmiş variantın nömrəsi
  const [done, setDone] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [endAt, setEndAt] = useState(0);
  const [left, setLeft] = useState(LIMIT_MIN * 60);
  // Hər saniyə qalan vaxtı yeniləyir
  useEffect(() => {
    if (!round || done) return undefined;
    const tick = () =>
      setLeft(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [round, done, endAt]);

  // Vaxt bitəndə cavabları avtomatik yoxlayır
  useEffect(() => {
    if (round && !done && left <= 0) finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  // Quiz davam edərkən üst komponentə xəbər verir (səhifədən çıxarkən xəbərdarlıq üçün)
  const active = !!round && !done;
  useEffect(() => {
    if (onActive) onActive(active);
    return () => {
      if (onActive) onActive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!Array.isArray(bank) || bank.length === 0) return null;

  function start() {
    const r = makeRound(bank, userName);
    setRound(r);
    setAnswers(r.map(() => null));
    setIndex(0);
    setDone(false);
    setTimedOut(false);
    setEndAt(Date.now() + LIMIT_MIN * 60 * 1000);
    setLeft(LIMIT_MIN * 60);
  }

  function finish(auto) {
    const score = round.filter(
      (it, i) => it.options[answers[i]]?.correct,
    ).length;
    const percent = Math.round((score / round.length) * 100);
    setTimedOut(auto === true);
    setDone(true);
    if (onResults)
      onResults(
        round.map((it, i) => ({
          key: it.key,
          q: it.q,
          why: it.why,
          options: it.options.map((o) => o.text),
          answer: it.options.findIndex((o) => o.correct),
          picked: answers[i],
          ok: !!it.options[answers[i]]?.correct,
        })),
      );
    if (percent >= PASS && onPass) onPass();
  }

  // Başlanğıc ekranı
  if (!round) {
    return (
      <div className="lq">
        <h2>{t("lessonquiz.quiz")}</h2>
        <p>
          {t("lessonquiz.intro", { n: Math.min(COUNT, bank.length), min: LIMIT_MIN, pass: PASS })}
        </p>
        {passed && (
          <p className="lq-box is-pass">{t("lessonquiz.you_already_passed_this_quiz")}</p>
        )}
        <div className="lq-actions">
          <button type="button" className="lq-btn is-primary" onClick={start}>
            {passed ? t("lessonquiz.retry") : t("lessonquiz.start")}
          </button>
        </div>
      </div>
    );
  }

  // Nəticə ekranı
  if (done) {
    const rows = round.map((item, i) => {
      const chosen = item.options[answers[i]];
      const right = item.options.find((o) => o.correct);
      return {
        key: item.key,
        q: item.q,
        why: item.why,
        ok: chosen ? chosen.correct : false,
        yours: chosen ? chosen.text : "(no answer)",
        correct: right.text,
      };
    });
    const score = rows.filter((r) => r.ok).length;
    const percent = Math.round((score / rows.length) * 100);
    const pass = percent >= PASS;
    const wrong = rows.filter((r) => !r.ok);

    return (
      <div className="lq">
        <h2>{t("lessonquiz.your_result")}</h2>
        {timedOut && (
          <p className="lq-note">{t("lessonquiz.time_is_up_your_answers")}</p>
        )}
        <div className={"lq-score" + (pass ? " is-pass" : " is-low")}>
          <strong>
            {t(score)} / {rows.length}
          </strong>
          <span>{t(percent)}%</span>
        </div>
        <p className={"lq-box " + (pass ? "is-pass" : "is-fail")}>
          {pass
            ? t("lessonquiz.passed")
            : t("lessonquiz.failed", { pass: PASS })}
        </p>

        <div className="lq-missed">
          <div className="lq-missed-head">
            <h3>{t("lessonquiz.answers")}</h3>
            {wrong.length > 0 && (
              <Link className="lq-btn is-ghost" to="/mistakes">
                {t("mistakes.view")}
              </Link>
            )}
          </div>
          <ul>
            {rows.map((r, i) => (
              <li key={i} className={r.ok ? "is-ok" : "is-no"}>
                <div className="lq-q-row">
                  <div className="lq-missed-q">
                    {i + 1}. {renderQuestion(r.q)}
                  </div>
                </div>
                {!r.ok && (
                  <p>
                    <span className="lq-tag is-wrong">{t("lessonquiz.your_answer")}</span>{" "}
                    {t(r.yours)}
                  </p>
                )}
                <p>
                  <span className="lq-tag is-right">{t("lessonquiz.correct_answer")}</span>{" "}
                  {t(r.correct)}
                </p>
                <p className="lq-why">{t(r.why)}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="lq-actions">
          <button type="button" className="lq-btn is-primary" onClick={start}>
            {pass ? t("Retry quiz") : t("Try again")}
          </button>
        </div>
      </div>
    );
  }

  // Sual ekranı
  const item = round[index];
  const last = index === round.length - 1;
  const answered = answers.filter((a) => a !== null).length;
  const allAnswered = answered === round.length;

  function pick(i) {
    setAnswers((prev) => prev.map((a, k) => (k === index ? i : a)));
  }

  return (
    <div className="lq">
      <div className="lq-top">
        <div className="lq-top-row">
          <span>
            {t("lessonquiz.progress", { n: index + 1, total: round.length, a: answered })}
          </span>
          <span
            className={"lq-timer" + (left <= 300 ? " is-low" : "")}
            role="timer"
          >
            {formatTime(left)}
          </span>
        </div>
        <div className="lq-bar" aria-hidden="true">
          <div
            className="lq-bar-fill"
            style={{ width: (answered / round.length) * 100 + "%" }}
          />
        </div>
      </div>

      <fieldset className="lq-field">
        <legend>{renderQuestion(item.q)}</legend>
        {item.options.map((o, i) => (
          <label
            key={index + "-" + i}
            className={"lq-opt" + (answers[index] === i ? " is-picked" : "")}
          >
            <input
              type="radio"
              name={"q" + index}
              checked={answers[index] === i}
              onChange={() => pick(i)}
            />
            <span>{t(o.text)}</span>
          </label>
        ))}
      </fieldset>

      {last && !allAnswered && (
        <p className="lq-note">{t("lessonquiz.answer_all_questions_to_check")}</p>
      )}

      <div className="lq-actions">
        {index > 0 && (
          <button
            type="button"
            className="lq-btn is-ghost"
            onClick={() => setIndex(index - 1)}
          >{t("lessonquiz.previous")}</button>
        )}
        {last ? (
          <button
            type="button"
            className="lq-btn is-primary"
            onClick={() => finish(false)}
            disabled={!allAnswered}
          >{t("lessonquiz.check_answers")}</button>
        ) : (
          <button
            type="button"
            className="lq-btn is-primary"
            onClick={() => setIndex(index + 1)}
          >{t("lessonquiz.next")}</button>
        )}
      </div>
    </div>
  );
}
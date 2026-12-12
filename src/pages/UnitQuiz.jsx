import { useEffect, useRef, useState } from "react";
import "./UnitQuiz.css";
import { Link } from "react-router-dom";
import { mistakeKey } from "./mistakes.js";
import { useT } from "../i18n/useT";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const ROUND_COUNT = 25; // Bankdan hər cəhddə seçiləcək sual sayı (10 + 10 + 5)

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeRound(bank, count) {
  return shuffle(bank)
    .slice(0, count)
    .map((item) => {
      const opts = shuffle(
        item.options.map((text, idx) => ({
          text,
          correct: idx === item.answer,
        })),
      );
      return {
        q: item.q,
        why: item.why,
        options: opts.map((o) => o.text),
        answer: opts.findIndex((o) => o.correct),
      };
    });
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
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

export default function UnitQuiz({
  questions = [],
  roundSize = ROUND_COUNT,
  partSize = 10,
  passPercent = 70,
  timeLimitMinutes = 60,
  passed = false,
  onPassed,
  onScore,
  onResults,
  onContinue,
  onActive,
}) {
  const { t } = useT();
  const bankTotal = questions.length;
  const activeCount = Math.min(bankTotal, roundSize);
  const partCount = Math.ceil(activeCount / partSize);
  const limitSeconds = timeLimitMinutes * 60;

  const [roundQuestions, setRoundQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [partIndex, setPartIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [showReview, setShowReview] = useState(false);
  const [retaking, setRetaking] = useState(false);
  const [started, setStarted] = useState(false);
  const [endAt, setEndAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(limitSeconds);

  const answersRef = useRef({});
  const roundRef = useRef([]);
  const finishRef = useRef(null);
  const doneRef = useRef(false);

  const total = roundQuestions.length || activeCount;
  const answeredTotal = Object.keys(answers).length;
  const needed = Math.ceil((passPercent * total) / 100);
  const timeLabel = timeLimitMinutes === 60 ? "1 hour" : `${timeLimitMinutes} minutes`;

  function scrollTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startQuiz() {
    const picked = makeRound(questions, activeCount);
    setRoundQuestions(picked);
    roundRef.current = picked;
    setAnswers({});
    setPartIndex(0);
    setResult(null);
    setShowReview(false);
    setSecondsLeft(limitSeconds);
    setEndAt(Date.now() + limitSeconds * 1000);
    doneRef.current = false;
    setStarted(true);
    scrollTop();
  }

  function finish(timeUp) {
    if (doneRef.current) return;
    doneRef.current = true;
    const current = answersRef.current;
    const activeList = roundRef.current;
    let score = 0;
    activeList.forEach((item, i) => {
      if (current[i] === item.answer) score += 1;
    });
    const count = activeList.length;
    const percent = Math.round((score / count) * 100);
    const didPass = score * 100 >= passPercent * count;
    setResult({ score, percent, passed: didPass, timeUp });
    setShowReview(false);
    scrollTop();
    if (onScore) onScore(percent);
    if (onResults)
      onResults(
        activeList.map((item, i) => ({
          key: mistakeKey(item.q),
          q: item.q,
          why: item.why,
          options: item.options,
          answer: item.answer,
          picked: current[i],
          ok: current[i] === item.answer,
        })),
      );
    if (didPass && onPassed) onPassed({ score, total: count, percent });
  }

  function retry() {
    setRoundQuestions([]);
    roundRef.current = [];
    setAnswers({});
    setResult(null);
    setShowReview(false);
    setPartIndex(0);
    setStarted(false);
    scrollTop();
  }

  function choose(qIndex, optionIndex) {
    setAnswers((prev) => ({ ...prev, [qIndex]: optionIndex }));
  }

  function goToPart(index) {
    setPartIndex(index);
    scrollTop();
  }

  // ən son cavabları və finish funksiyasını taymer üçün saxla
  useEffect(() => {
    answersRef.current = answers;
    finishRef.current = finish;
  });

  // geri sayım: vaxt bitəndə avtomatik yoxlanır
  useEffect(() => {
    if (!started || result) return undefined;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0 && finishRef.current) finishRef.current(true);
    }, 1000);
    return () => clearInterval(timer);
  }, [started, result, endAt]);

  // LessonPage: quiz davam edərkən səhifədən çıxışda xəbərdarlıq üçün
  useEffect(() => {
    if (onActive) onActive(started && !result);
  }, [started, result, onActive]);

  useEffect(() => {
    return () => {
      if (onActive) onActive(false);
    };
  }, [onActive]);

  if (bankTotal === 0) {
    return <p className="uq-empty">{t("unitquiz.this_quiz_has_no_questions")}</p>;
  }

  /* ---------- ARTIQ KEÇİLİB ---------- */
  if (passed && !retaking && !started && !result) {
    return (
      <div className="uq">
        <div className="uq-result uq-result--pass">
          <h2 className="uq-result-title">{t("unitquiz.you_already_passed_this_quiz")}</h2>
          <p className="uq-result-text">{t("unitquiz.you_can_retake_it_any")}</p>
          <div className="uq-actions uq-actions--center">
            <button
              type="button"
              className="uq-btn uq-btn--ghost"
              onClick={() => setRetaking(true)}
            >{t("unitquiz.retake_quiz")}</button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- BAŞLANĞIC EKRANI ---------- */
  if (!started && !result) {
    return (
      <div className="uq">
        <div className="uq-start">
          <h2 className="uq-start-title">{t("unitquiz.unit_quiz")}</h2>
          <ul className="uq-rules">
            <li>
              {t("unitquiz.rule_questions", { n: activeCount, parts: partCount })}
            </li>
            <li>
              {t("unitquiz.rule_time", { time: timeLabel })}
            </li>
            <li>
              {t("unitquiz.rule_pass", { pass: passPercent, needed, total: activeCount })}
            </li>
            <li>{t("unitquiz.unanswered_questions_count_as_incorr")}</li>
            <li>{t("unitquiz.if_you_leave_this_page")}</li>
          </ul>
          <button type="button" className="uq-btn uq-btn--primary" onClick={startQuiz}>{t("unitquiz.start_quiz")}</button>
        </div>
      </div>
    );
  }

  /* ---------- NƏTİCƏ ---------- */
  if (result) {
    return (
      <div className="uq">
        <div className={"uq-result " + (result.passed ? "uq-result--pass" : "uq-result--fail")}>
          <p className="uq-result-score">
            {t(result.score)} / {t(total)}
          </p>
          <h2 className="uq-result-title">{result.passed ? t("You passed") : t("Not passed yet")}</h2>
          {result.timeUp && (
            <p className="uq-result-text">{t("unitquiz.time_is_up_your_answers")}</p>
          )}
          <p className="uq-result-text">
            {result.passed
              ? t("unitquiz.scored_pass", { pct: result.percent, pass: passPercent })
              : t("unitquiz.scored_fail", { pct: result.percent, pass: passPercent, needed, total })}
          </p>

          <div className="uq-actions uq-actions--center">
            {result.passed && onContinue && (
              <button type="button" className="uq-btn uq-btn--primary" onClick={onContinue}>{t("unitquiz.continue")}</button>
            )}
            {!result.passed && (
              <button type="button" className="uq-btn uq-btn--primary" onClick={retry}>{t("unitquiz.try_again")}</button>
            )}
            <button
              type="button"
              className="uq-btn uq-btn--ghost"
              onClick={() => setShowReview((v) => !v)}
            >
              {showReview ? t("Hide answers") : t("Review answers")}
            </button>
            {result.score < total && (
              <Link className="uq-btn uq-btn--ghost" to="/mistakes">
                {t("mistakes.view")}
              </Link>
            )}
          </div>
        </div>

        {showReview && (
          <div className="uq-review">
            {roundQuestions.map((item, qIndex) => (
              <div key={qIndex} className="uq-question">
                <div className="uq-q-text">
                  <span className="uq-q-num">{qIndex + 1}</span>
                  {renderQuestion(item.q)}
                </div>
                <div className="uq-options">
                  {item.options.map((option, o) => {
                    let state = "";
                    if (o === item.answer) state = " uq-option--correct";
                    else if (o === answers[qIndex]) state = " uq-option--wrong";
                    return (
                      <div key={o} className={"uq-option uq-option--static" + state}>
                        <span className="uq-letter">{LETTERS[o]}</span>
                        <span className="uq-option-text">{t(option)}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="uq-why">
                  <strong>{answers[qIndex] === item.answer ? t("Correct.") + " " : t("Explanation.") + " "}</strong>
                  {t(item.why)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---------- SUALLAR ---------- */
  const start = partIndex * partSize;
  const end = Math.min(start + partSize, total);
  const partQuestions = roundQuestions.slice(start, end);
  const isLastPart = partIndex === partCount - 1;
  const partDone = partQuestions.every((_, i) => answers[start + i] !== undefined);
  const allDone = answeredTotal === total;

  return (
    <div className="uq">
      <div className="uq-head">
        <div className="uq-head-row">
          <h2 className="uq-part">
            {t("unitquiz.part_of", { n: partIndex + 1, total: partCount })}
          </h2>
          <div className="uq-head-right">
            <span className="uq-count">
              {t("unitquiz.answered_total", { a: answeredTotal, total })}
            </span>
            <span
              className={"uq-timer" + (secondsLeft <= 300 ? " uq-timer--low" : "")}
              role="timer"
              aria-label={t("unitquiz.time_left")}
            >
              {formatTime(secondsLeft)}
            </span>
          </div>
        </div>
        <div className="uq-bar">
          <div className="uq-bar-fill" style={{ width: `${(answeredTotal / total) * 100}%` }} />
        </div>
      </div>

      {partQuestions.map((item, i) => {
        const qIndex = start + i;
        return (
          <div
            key={qIndex}
            className="uq-question"
            role="radiogroup"
            aria-labelledby={`uq-q-${qIndex}`}
          >
            <div className="uq-q-text" id={`uq-q-${qIndex}`}>
              <span className="uq-q-num">{qIndex + 1}</span>
              {renderQuestion(item.q)}
            </div>
            <div className="uq-options">
              {item.options.map((option, o) => (
                <label
                  key={o}
                  className={"uq-option" + (answers[qIndex] === o ? " uq-option--selected" : "")}
                >
                  <input
                    type="radio"
                    name={`uq-${qIndex}`}
                    checked={answers[qIndex] === o}
                    onChange={() => choose(qIndex, o)}
                  />
                  <span className="uq-letter">{LETTERS[o]}</span>
                  <span className="uq-option-text">{t(option)}</span>
                </label>
              ))}
            </div>
          </div>
        );
      })}

      <div className="uq-footer">
        <p className="uq-hint">
          {isLastPart
            ? allDone
              ? t("unitquiz.all_answered")
              : t("unitquiz.answer_every")
            : partDone
            ? t("Part complete. Move on when you are ready.")
            : t("Answer every question in this part to continue.")}
        </p>
        <div className="uq-actions">
          {partIndex > 0 && (
            <button
              type="button"
              className="uq-btn uq-btn--ghost"
              onClick={() => goToPart(partIndex - 1)}
            >{t("unitquiz.previous_part")}</button>
          )}
          {!isLastPart && (
            <button
              type="button"
              className="uq-btn uq-btn--primary"
              disabled={!partDone}
              onClick={() => goToPart(partIndex + 1)}
            >{t("unitquiz.next_part")}</button>
          )}
          {isLastPart && (
            <button
              type="button"
              className="uq-btn uq-btn--primary"
              disabled={!allDone}
              onClick={() => finish(false)}
            >{t("unitquiz.check_answers")}</button>
          )}
        </div>
      </div>
    </div>
  );
}
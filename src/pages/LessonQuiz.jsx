import "./LessonQuiz.css";
import { useEffect, useState } from "react";
import { supabase } from "../supabaseclient";
import SaveButton from "./SaveButton";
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

// Sualın sabit açarı (təsadüfi sıradan asılı deyil). Saved üçün item_id kimi işlənir
function mistakeKey(raw) {
  const s = String(raw);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return "q" + (h >>> 0).toString(36);
}

// Saved başlığı üçün sualın qısa düz mətni (kod blokları olmadan)
function plain(text) {
  const s = String(text)
    .replace(/\\n/g, "\n")
    .replace(/```[a-zA-Z]*\s*([\s\S]*?)```/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > 140 ? s.slice(0, 139) + "…" : s;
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
  const [savedKeys, setSavedKeys] = useState(null); // saxlanmış səhvlər (null = yüklənir)
  const [bulk, setBulk] = useState({ busy: false, msg: "" });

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

  // Nəticə ekranı açılanda hansı səhvlərin artıq saxlandığını yükləyir
  useEffect(() => {
    if (!done) return undefined;
    let off = false;
    supabase
      .from("saved_items")
      .select("item_id")
      .eq("item_type", "mistake")
      .then(({ data }) => {
        if (!off) setSavedKeys(new Set((data || []).map((r) => r.item_id)));
      });
    return () => {
      off = true;
    };
  }, [done]);

  if (!Array.isArray(bank) || bank.length === 0) return null;

  function start() {
    const r = makeRound(bank, userName);
    setRound(r);
    setAnswers(r.map(() => null));
    setIndex(0);
    setDone(false);
    setTimedOut(false);
    setSavedKeys(null);
    setBulk({ busy: false, msg: "" });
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
    if (percent >= PASS && onPass) onPass();
  }

  function markSaved(key, on) {
    setSavedKeys((prev) => {
      const next = new Set(prev || []);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  // Bütün səhv cavabları bir kliklə saxlayır
  async function saveAll(wrong) {
    setBulk({ busy: true, msg: "" });
    const { data: auth } = await supabase.auth.getUser();
    const user = auth && auth.user;
    if (!user) {
      setBulk({ busy: false, msg: "Log in to save." });
      return;
    }
    const todo = wrong.filter((r) => !savedKeys.has(r.key));
    const rows = todo.map((r) => ({
      user_id: user.id,
      item_type: "mistake",
      item_id: r.key,
      title: plain(r.q),
      description: "Correct answer: " + r.correct,
      link: window.location.pathname,
      payload: {
        q: r.q,
        options: r.options,
        answer: r.answerIdx,
        why: r.why,
      },
    }));
    const { data, error } = await supabase
      .from("saved_items")
      .upsert(rows, {
        onConflict: "user_id,item_type,item_id",
        ignoreDuplicates: true,
      })
      .select("item_id");
    if (error || !data || data.length === 0) {
      setBulk({ busy: false, msg: "Could not save. Try again." });
      return;
    }
    setSavedKeys((prev) => {
      const next = new Set(prev || []);
      todo.forEach((r) => next.add(r.key));
      return next;
    });
    setBulk({ busy: false, msg: "" });
  }

  // Başlanğıc ekranı
  if (!round) {
    return (
      <div className="lq">
        <h2>{t("lessonquiz.quiz")}</h2>
        <p>
          You will get {Math.min(COUNT, bank.length)} random questions about
          this lesson. You have {LIMIT_MIN} minutes. Answer all of them, then
          press <strong>Check answers</strong> at the end. You need at least{" "}
          {PASS}% to continue.
        </p>
        {passed && (
          <p className="lq-box is-pass">{t("lessonquiz.you_already_passed_this_quiz")}</p>
        )}
        <div className="lq-actions">
          <button type="button" className="lq-btn is-primary" onClick={start}>
            {passed ? "Retry quiz" : "Start quiz"}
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
        options: item.options.map((o) => o.text),
        answerIdx: item.options.findIndex((o) => o.correct),
      };
    });
    const score = rows.filter((r) => r.ok).length;
    const percent = Math.round((score / rows.length) * 100);
    const pass = percent >= PASS;
    const wrong = rows.filter((r) => !r.ok);
    const unsaved = savedKeys ? wrong.filter((r) => !savedKeys.has(r.key)) : [];

    return (
      <div className="lq">
        <h2>{t("lessonquiz.your_result")}</h2>
        {timedOut && (
          <p className="lq-note">{t("lessonquiz.time_is_up_your_answers")}</p>
        )}
        <div className={"lq-score" + (pass ? " is-pass" : " is-low")}>
          <strong>
            {score} / {rows.length}
          </strong>
          <span>{percent}%</span>
        </div>
        <p className={"lq-box " + (pass ? "is-pass" : "is-fail")}>
          {pass
            ? "Great work! You passed, so you can continue to the next part."
            : `You did not pass this time. You need at least ${PASS}% to continue. Review the lesson and try again. A different set of questions is waiting for you.`}
        </p>

        <div className="lq-missed">
          <div className="lq-missed-head">
            <h3>{t("lessonquiz.answers")}</h3>
            {savedKeys && wrong.length > 0 && (
              <div className="lq-saveall">
                {bulk.msg && <span className="lq-saveall-msg">{bulk.msg}</span>}
                {unsaved.length > 0 ? (
                  <button
                    type="button"
                    className="lq-btn is-ghost"
                    disabled={bulk.busy}
                    onClick={() => saveAll(wrong)}
                  >
                    {bulk.busy
                      ? "Saving…"
                      : "Save all mistakes (" + unsaved.length + ")"}
                  </button>
                ) : (
                  <span className="lq-saveall-msg">{t("lessonquiz.all_mistakes_saved")}</span>
                )}
              </div>
            )}
          </div>
          <ul>
            {rows.map((r, i) => (
              <li key={i} className={r.ok ? "is-ok" : "is-no"}>
                <div className="lq-q-row">
                  <div className="lq-missed-q">
                    {i + 1}. {renderQuestion(r.q)}
                  </div>
                  {!r.ok && savedKeys && (
                    <SaveButton
                      itemType="mistake"
                      itemId={r.key}
                      title={plain(r.q)}
                      description={"Correct answer: " + r.correct}
                      link={window.location.pathname}
                      payload={{
                        q: r.q,
                        options: r.options,
                        answer: r.answerIdx,
                        why: r.why,
                      }}
                      saved={savedKeys.has(r.key)}
                      onChange={(on) => markSaved(r.key, on)}
                    />
                  )}
                </div>
                {!r.ok && (
                  <p>
                    <span className="lq-tag is-wrong">{t("lessonquiz.your_answer")}</span>{" "}
                    {r.yours}
                  </p>
                )}
                <p>
                  <span className="lq-tag is-right">{t("lessonquiz.correct_answer")}</span>{" "}
                  {r.correct}
                </p>
                <p className="lq-why">{r.why}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="lq-actions">
          <button type="button" className="lq-btn is-primary" onClick={start}>
            {pass ? "Retry quiz" : "Try again"}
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
            Question {index + 1} of {round.length} · {answered} answered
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
            <span>{o.text}</span>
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
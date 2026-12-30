import "./LessonPage.css";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { readPlace, savePlace } from "./lastPlace.js";
import { supabase } from "../supabaseclient.js";
import {
  getMyRoadmaps,
  getFullProgress,
  lessonKind,
  unlockedStageIds,
  markLessonComplete,
} from "../progress.js";
import LessonContent from "./LessonContent.jsx";
import LessonQuiz from "./LessonQuiz.jsx";
import LessonLab from "./LessonLab.jsx";
import UnitQuiz from "./UnitQuiz.jsx";
import ResourceLesson from "./ResourceLesson.jsx"; // YENİ
import { playCelebration } from "./UnitCelebration.js";
import SaveButton from "./SaveButton.jsx";
import TheoryPdfButton from "./TheoryPdfButton.jsx";
import LessonFeedback from "./LessonFeedback.jsx";
import LessonReview from "./LessonReview.jsx";
import { recordMistakes } from "./mistakes.js";
import { react as botReact } from "./devbot/bus.js";
import { useT } from "../i18n/useT";

const PARTS = [
  { id: "theory", label: "Theory" },
  { id: "quiz", label: "Quiz" },
  { id: "lab", label: "Lab" },
];

const KIND_INFO = {
  quiz: { label: "Quiz", text: "Quiz questions will appear here." },
  project: {
    label: "Project",
    text: "Project instructions and submission will appear here.",
  },
  exam: { label: "Exam", text: "The exam will appear here." },
  lab: { label: "Lab", text: "Lab instructions will appear here." },
};

const nameOf = (row) => row?.title || row?.name || "Untitled";
const lessonPath = (row) => `/lessons/lesson/${row.id}`;
const isMobile = () => window.innerWidth < 900;
const LEAVE_MSG =
  "You have not finished the quiz. If you leave now, your answers will be lost. Leave anyway?";
// Keçilmiş quiz-lərin id-ləri bu cihazda saxlanır
const PASS_KEY = "lp-quiz-passed";
function readPassed() {
  try {
    const list = JSON.parse(localStorage.getItem(PASS_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Tam YouTube linkindən və ya təkcə 11 simvolluq ID-dən video ID-ni çıxarır
function youtubeId(value) {
  if (!value) return null;
  const text = String(value).trim();
  const m = text.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(text) ? text : null;
}

function Arrow({ dir = "right" }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {dir === "left" ? (
        <>
          <path d="M19 12H5" />
          <path d="M11 6l-6 6 6 6" />
        </>
      ) : (
        <>
          <path d="M5 12h14" />
          <path d="M13 6l6 6-6 6" />
        </>
      )}
    </svg>
  );
}

function PanelIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </svg>
  );
}

function Check() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#fff"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

function Lock() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
function DoneIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l3 3 5-6" />
    </svg>
  );
}

export default function LessonPage() {
  const { t } = useT();
  const { id, part = "theory" } = useParams();
  const navigate = useNavigate();

  // Roadmap-lar və irəliləyiş bir dəfə yüklənir (sol panel və kilid üçün)
  const [course, setCourse] = useState({
    roadmaps: [],
    progress: {},
    ready: false,
  });
  // Dərsin özü və mətn/video məzmunu
  const [res, setRes] = useState({ id: null, lesson: null, content: null });
  const [open, setOpen] = useState(() => {
    if (isMobile()) return false;
    try {
      return localStorage.getItem("lp-panel") !== "0";
    } catch {
      return true;
    }
  });
  const [passedIds, setPassedIds] = useState(readPassed);
  const [quizActive, setQuizActive] = useState(false);
  // the break reminder waits while a quiz is running
  useEffect(() => {
    if (!quizActive) return undefined;
    document.body.dataset.quiz = "1";
    return () => {
      delete document.body.dataset.quiz;
    };
  }, [quizActive]);
  const [userName, setUserName] = useState("");
  const [celebrate, setCelebrate] = useState("");
  const [unitDone, setUnitDone] = useState(false);

  // Saved lessons: one query for the whole list (null = still loading)
  const [savedIds, setSavedIds] = useState(null);
  // İstifadəçinin adı (quiz suallarında {name} yerinə yazılır)
  useEffect(() => {
    let off = false;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      if (!user) return;

      const { data: p } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      let name =
        p?.full_name || p?.name || p?.username || p?.display_name || "";
      if (!name)
        name = user.user_metadata?.full_name || user.user_metadata?.name || "";
      if (!name && user.email) name = user.email.split("@")[0];

      if (!off) setUserName(String(name).trim().split(" ")[0]);
    })();
    return () => {
      off = true;
    };
  }, []);

  function markPassed(lessonId) {
    const key = String(lessonId);
    setPassedIds((prev) => {
      if (prev.includes(key)) return prev;
      const next = [...prev, key];
      try {
        localStorage.setItem(PASS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  useEffect(() => {
    let off = false;
    Promise.all([getMyRoadmaps(), getFullProgress()]).then(
      ([roadmaps, progress]) => {
        if (!off) setCourse({ roadmaps, progress, ready: true });
      },
    );
    return () => {
      off = true;
    };
  }, []);
  useEffect(() => {
    let off = false;
    supabase
      .from("saved_items")
      .select("item_id")
      .eq("item_type", "lesson")
      .then(({ data, error }) => {
        if (!off)
          setSavedIds(
            new Set(!error && data ? data.map((r) => r.item_id) : []),
          );
      });
    return () => {
      off = true;
    };
  }, []);
  function onSavedChange(lessonId, isSaved) {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.add(String(lessonId));
      else next.delete(String(lessonId));
      return next;
    });
  }
  // "Mövzu bitdi" pəncərəsi 5 saniyəyə bağlanır
  useEffect(() => {
    if (!celebrate) return undefined;
    botReact("lesson");
    const t = setTimeout(() => setCelebrate(""), 5000);
    return () => clearTimeout(t);
  }, [celebrate]);
  // "Unit bitdi" pəncərəsi 5 saniyəyə bağlanır
  useEffect(() => {
    if (!unitDone) return undefined;
    const t = setTimeout(() => setUnitDone(false), 5000);
    return () => clearTimeout(t);
  }, [unitDone]);

  useEffect(() => {
    let off = false;
    Promise.all([
      supabase.from("lessons").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("lesson_content")
        .select("*")
        .eq("lesson_id", id)
        .maybeSingle(),
    ]).then(([l, c]) => {
      if (off) return;
      if (l.error)
        console.error(t("lesson error:"), l.error.code, l.error.message);
      if (c.error)
        console.error(t("content error:"), c.error.code, c.error.message);
      setRes({ id, lesson: l.data, content: c.data });
    });
    return () => {
      off = true;
    };
  }, [id, t]);

  // Bu dərs hansı roadmap-da və hansı bölmədədir
  let roadmap = null;
  let stage = null;
  for (const r of course.roadmaps) {
    const s = r.stages.find((x) =>
      x.lessons.some((l) => String(l.id) === String(id)),
    );
    if (s) {
      roadmap = r;
      stage = s;
      break;
    }
  }

  // Əvvəlki bölmə bitməyibsə bu dərs bağlıdır
  const locked =
    !!stage && !unlockedStageIds(roadmap, course.progress).has(stage.id);

  // Lessons səhifəsinə qayıdanda bu dərsin yeri açılsın
  useEffect(() => {
    if (!stage || locked) return;
    const item = stage.lessons.find((l) => String(l.id) === String(id));
    const plain = lessonKind(item) === "lesson" && item.kind !== "resource";
    savePlace({
      field: roadmap.field,
      stages: { ...readPlace().stages, [roadmap.id]: stage.id },
      openLesson: plain ? item.id : null,
    });
  }, [roadmap, stage, locked, id]);

  useEffect(() => {
    if (locked)
      navigate("/lessons", { replace: true, state: { locked: true } });
  }, [locked, navigate]);

  function togglePanel() {
    const next = !open;
    setOpen(next);
    if (!isMobile()) {
      try {
        localStorage.setItem("lp-panel", next ? "1" : "0");
      } catch {
        /* ignore */
      }
    }
  }

  function closeOnMobile() {
    if (isMobile()) setOpen(false);
  }

  const loading = res.id !== id || !course.ready || locked;
  const list = stage ? stage.lessons : [];
  const stageName = stage ? nameOf(stage) : "";
  const lesson = loading
    ? null
    : res.lesson || list.find((l) => String(l.id) === String(id)) || null;
  const content = loading ? null : res.content;
  const missing = !loading && !lesson;

  // YENİ: resurs dərsi (quiz və lab yoxdur, yalnız mətn + video + linklər)
  const isRes = !!lesson && lesson.kind === "resource";
  const kind = lesson ? (isRes ? "lesson" : lessonKind(lesson)) : "lesson";
  useEffect(() => {
    if (loading || kind !== "project") return;
    const isCapstone = content?.lab_data?.type === "capstone";
    navigate(isCapstone ? `/capstone/${id}` : `/project/${id}`, {
      replace: true,
    });
  }, [loading, kind, id, content, navigate]);
  useEffect(() => {
    if (loading || kind !== "exam") return;
    if (Array.isArray(content?.quiz) && content.quiz.length) {
      navigate(`/exam/${id}`, { replace: true });
    }
  }, [loading, kind, id, content, navigate]);
  const direct = kind !== "lesson";
  const current = isRes
    ? "theory"
    : direct
      ? kind
      : PARTS.some((p) => p.id === part)
        ? part
        : "theory";
  const partIdx = PARTS.findIndex((p) => p.id === current);
  const info = KIND_INFO[current];
  const title = loading
    ? "Loading..."
    : lesson
      ? nameOf(lesson)
      : "Lesson not found";

  const idx = list.findIndex((l) => String(l.id) === String(id));

  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;

  const done = new Set([
    ...Object.keys(course.progress).map(String),
    ...passedIds.filter((k) => k.startsWith("lab:")).map((k) => k.slice(4)),
  ]);

  // YENİ: resurs dərsini "tamamlandı" kimi bazaya yazır
  // Bu unit-in bütün dərsləri tamamlanıbsa
  const unitComplete =
    list.length > 0 && list.every((l) => course.progress[l.id] === "completed");
  const resDone = course.progress[id] === "completed";
  async function completeResource() {
    const ok = await markLessonComplete(id);
    if (ok) {
      setCourse((c) => ({
        ...c,
        progress: { ...c.progress, [id]: "completed" },
      }));
      // Brief dərslərində "Success!" pəncərəsi çıxmır
      if (!content?.lab_data?.no_celebrate) setCelebrate(String(id));
    }
  }

  // Video: yalnız YouTube linki/ID-si yazılıbsa göstərilir
  const videoId = youtubeId(content?.video_url);
  const videoSrc = videoId
    ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0` +
      (content?.video_start ? `&start=${content.video_start}` : "") +
      (content?.video_end ? `&end=${content.video_end}` : "")
    : null;

  // Hissənin mətni: theory və lab bazadan gəlir
  const partText =
    current === "theory"
      ? content?.theory
      : current === "lab"
        ? content?.lab
        : null;
  const hasQuiz = Array.isArray(content?.quiz) && content.quiz.length > 0;
  // Quiz-i keçməyibsə "davam et" bloklanır
  const quizPassed =
    passedIds.includes(String(id)) || course.progress[id] === "completed";
  const needsQuiz = hasQuiz && !quizPassed;
  const quizBlocked = current === "quiz" && needsQuiz;

  const hasLab =
    Array.isArray(content?.lab_data?.steps) &&
    content.lab_data.steps.length > 0;
  const labPassed = passedIds.includes("lab:" + id);
  const labBlocked = current === "lab" && hasLab && !labPassed;

  // Lab və quiz-i olmayan dərs: yalnız mətn, "Mark as completed" ilə bitir
  const theoryOnly =
    !direct && !isRes && !hasQuiz && !hasLab && !!content?.theory;
  const noParts = isRes || theoryOnly;
  const theoryDone = passedIds.includes("theory:" + id);
  const theoryBlocked =
    current === "theory" && !direct && !theoryDone && !noParts;
  const resBlocked = noParts && !resDone;
  const blocked = labBlocked || theoryBlocked || resBlocked;

  let nextLink;
  if (!direct && !noParts && partIdx < PARTS.length - 1) {
    nextLink = {
      to: `/lessons/lesson/${id}/${PARTS[partIdx + 1].id}`,
      label: `Continue to ${PARTS[partIdx + 1].label}`,
    };
  } else if (next) {
    nextLink = { to: lessonPath(next), label: t("Next lesson") };
  } else {
    nextLink = { to: "/lessons", label: t("Finish unit") };
  }

  // Unit quiz bu cihazda keçilib, amma bazaya yazılmayıbsa, bazaya yaz
  useEffect(() => {
    if (loading || !direct || kind !== "quiz") return;
    if (!passedIds.includes(String(id))) return;
    if (course.progress[id] === "completed") return;
    markLessonComplete(id).then((ok) => {
      if (ok) {
        setCourse((c) => ({
          ...c,
          progress: { ...c.progress, [id]: "completed" },
        }));
      }
    });
  }, [loading, direct, kind, passedIds, id, course.progress]);

  // Quiz davam edərkən: səhifəni bağlama/yeniləmə və brauzerin "geri" düyməsi üçün xəbərdarlıq
  useEffect(() => {
    if (!quizActive) return undefined;

    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);

    window.history.pushState({ quizGuard: true }, "");
    const onPop = () => {
      if (window.confirm(LEAVE_MSG)) {
        window.removeEventListener("popstate", onPop);
        navigate(-1);
      } else {
        window.history.pushState({ quizGuard: true }, "");
      }
    };
    window.addEventListener("popstate", onPop);

    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("popstate", onPop);
    };
  }, [quizActive, navigate]);

  // Quiz davam edərkən səhifə daxilindəki hər hansı linkə basanda soruş
  function guardLeave(e) {
    if (!quizActive) return;
    const link = e.target.closest ? e.target.closest("a") : null;
    if (!link) return;
    if (!window.confirm(LEAVE_MSG)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <div className="lp-shell" onClickCapture={guardLeave}>
      <header className="lp-top">
        <button
          type="button"
          className="lp-toggle"
          onClick={togglePanel}
          aria-expanded={open}
          aria-label={open ? t("Hide course contents") : t("Show course contents")}
        >
          <PanelIcon />
        </button>
        <Link className="lp-back" to="/lessons">
          <Arrow dir="left" />{t("lesson.lessons")}</Link>
        {stageName && <span className="lp-crumb">{t(stageName)}</span>}
      </header>

      <div className="lp-body">
        {open && <div className="lp-backdrop" onClick={() => setOpen(false)} />}

        {open && (
          <aside className="lpc" aria-label={t("lesson.course_contents")}>
            <div className="lpc-head">
              <span className="lpc-eyebrow">{t("lesson.unit")}</span>
              <h2 className="lpc-title">{stageName || t("Contents")}</h2>
            </div>

            <ol className="lpc-list">
              {list.map((item, i) => {
                const itemKind = lessonKind(item);
                const itemRes = item.kind === "resource"; // YENİ
                const isCurrent = String(item.id) === String(id);
                const isDone = done.has(String(item.id));
                // Cari mövzunun quiz-i keçilməyibsə, sonrakı mövzular kilidlidir
                return (
                  <li key={item.id}>
                    <div className="lpc-row">
                      <Link
                        to={lessonPath(item)}
                        onClick={closeOnMobile}
                        className={
                          "lpc-item" + (isCurrent ? " is-current" : "")
                        }
                        aria-current={isCurrent ? "page" : undefined}
                      >
                        <span
                          className={"lpc-mark" + (isDone ? " is-done" : "")}
                        >
                          {isDone && <Check />}
                        </span>
                        <span className="lpc-name">
                          {i + 1}. {nameOf(item)}
                        </span>
                        {itemKind !== "lesson" && !itemRes && (
                          <span className="lpc-tag">
                            {KIND_INFO[itemKind]?.label || itemKind}
                          </span>
                        )}
                      </Link>
                      {savedIds && (
                        <SaveButton
                          itemType="lesson"
                          itemId={item.id}
                          title={nameOf(item)}
                          description={stageName}
                          field={roadmap?.field ?? null}
                          link={lessonPath(item)}
                          initialSaved={savedIds.has(String(item.id))}
                          onChange={(on) => onSavedChange(item.id, on)}
                        />
                      )}
                    </div>

                    {/* Theory / Quiz / Lab alt siyahısı resurs dərsində çıxmır */}
                    {isCurrent && itemKind === "lesson" && !itemRes && !theoryOnly && (
                      <ul className="lpc-parts">
                        {PARTS.map((p) => (
                          <li key={p.id}>
                            <Link
                              to={`/lessons/lesson/${item.id}/${p.id}`}
                              onClick={closeOnMobile}
                              className={
                                "lpc-part" +
                                (current === p.id ? " is-current" : "")
                              }
                            >
                              {t(p.label)}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>

            {unitComplete ? (
              <div className="lpc-next is-done">
                <DoneIcon />
                <span>{t("lesson.you_completed_all_lessons_in")}</span>
              </div>
            ) : (
              <div className="lpc-next">
                <Lock />
                <span>{t("lesson.next_unit_opens_after_you")}</span>
              </div>
            )}
          </aside>
        )}

        <main className="lp-main">
          <div
            className={
              "lp-page" +
              ((current === "lab" && hasLab) || (current === "theory" && !isRes)
                ? " is-wide"
                : "")
            }
          >
            <div className="lp-head">
              <div className="lp-meta">
                <span className="lp-kind">
                  {isRes ? t("Resource") : info ? info.label : t("Theory")}
                </span>
                {stageName && idx >= 0 && (
                  <span className="lp-count">
                    <span className="lp-stage">{t(stageName)}</span> · {t("common.n_of", { n: idx + 1, total: list.length })}
                  </span>
                )}
              </div>
              <h1>{t(title)}</h1>
            </div>

            {missing && (
              <article className="lp-card lp-soon">
                <h2>{t("lesson.lesson_not_found")}</h2>
                <p>{t("lesson.this_lesson_does_not_exist")}</p>
              </article>
            )}

            {!loading &&
              !missing &&
              current === "theory" &&
              (isRes ? (
                <ResourceLesson
                  key={id + "-resource"}
                  text={partText}
                  videoSrc={videoSrc}
                  title={t(title)}
                />
              ) : (
                <>
                  {videoSrc && (
                    <div className="lp-video">
                      <iframe
                        src={videoSrc}
                        title={t(title)}
                        allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
                        allowFullScreen
                      />
                    </div>
                  )}
                  <article className="lp-card">
                    {partText ? (
                      <LessonContent
                        key={id + "-theory"}
                        text={partText}
                        lessonId={id}
                        lessonTitle={title}
                      />
                    ) : (
                      <>
                        <h2>{t(title)}</h2>
                        <p>{t("lesson.lesson_text_will_be_added")}</p>
                      </>
                    )}
                    {partText && <TheoryPdfButton key={id} fallbackTitle={title} unitNo={roadmap?.stages.indexOf(stage) + 1} lessonNo={idx + 1} />}
                  </article>
                </>
              ))}

            {!loading && !missing && current === "lab" && hasLab && (
              <LessonLab
                key={id}
                data={content.lab_data}
                done={labPassed}
                onComplete={() => {
                  if (!labPassed) setCelebrate(String(id));
                  markPassed("lab:" + id);
                }}
              />
            )}

            {!loading &&
              !missing &&
              current !== "theory" &&
              info &&
              !(current === "lab" && hasLab) &&
              (current === "quiz" && hasQuiz ? (
                direct ? (
                  <UnitQuiz
                    key={id}
                    questions={content.quiz}
                    passed={quizPassed}
                    onResults={(results) => {
                      botReact(results.every((r) => r.ok) ? "perfect" : "wrong");
                      recordMistakes(results, {
                        unit: lesson?.title,
                        link: `/lessons/lesson/${id}`,
                      });
                    }}
                    onScore={(percent) => {
                      supabase
                        .rpc("record_score", { p_lesson: id, p_percent: percent })
                        .then(() => {});
                    }}
                    onPassed={async () => {
                      if (!quizPassed) {
                        setUnitDone(true);
                        playCelebration();
                        botReact("unit");
                      }
                      markPassed(id);
                      const ok = await markLessonComplete(id);
                      if (ok) {
                        setCourse((c) => ({
                          ...c,
                          progress: { ...c.progress, [id]: "completed" },
                        }));
                      }
                    }}
                    onContinue={() => navigate(nextLink.to)}
                    onActive={setQuizActive}
                  />
                ) : (
                  <article className="lp-card">
                    <LessonQuiz
                      key={id}
                      bank={content.quiz}
                      passed={quizPassed}
                      onPass={() => markPassed(id)}
                      onResults={(results) => {
                        botReact(results.every((r) => r.ok) ? "perfect" : "wrong");
                        recordMistakes(results, {
                          unit: lesson?.title,
                          link: `/lessons/lesson/${id}/quiz`,
                        });
                      }}
                      userName={userName}
                      onActive={setQuizActive}
                    />
                  </article>
                )
              ) : partText ? (
                <article className="lp-card">
                  <LessonContent key={id + "-" + current} text={partText} />
                </article>
              ) : (
                <article className="lp-card lp-soon">
                  <h2>{t(info.label)}</h2>
                  <p>{t(info.text)}</p>
                </article>
              ))}

            {!loading && !missing && (
              <>
                <div className="lp-foot">
                  {noParts ? (
                    <div className="lp-mark">
                      <button
                        type="button"
                        className="lp-btn"
                        onClick={completeResource}
                        disabled={resDone}
                      >{t("lesson.mark_as_completed")}</button>
                      {resDone && (
                        <span
                          className="lp-mark-ok"
                          role="img"
                          aria-label={t("lesson.completed")}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M5 12l5 5 9-10" />
                          </svg>
                        </span>
                      )}
                    </div>
                  ) : current === "theory" && !direct ? (
                    <div className="lp-mark">
                      <button
                        type="button"
                        className="lp-btn"
                        onClick={() => markPassed("theory:" + id)}
                        disabled={theoryDone}
                      >{t("lesson.mark_as_completed")}</button>
                      {theoryDone && (
                        <span
                          className="lp-mark-ok"
                          role="img"
                          aria-label={t("lesson.completed")}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M5 12l5 5 9-10" />
                          </svg>
                        </span>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                  {!direct && !noParts && (
                    <span className="lp-step">
                      {t("unitquiz.part_of", { n: partIdx + 1, total: PARTS.length })} ·{" "}
                      {t(PARTS[partIdx].label)}
                    </span>
                  )}
                  {blocked ? (
                    <span
                      className="lp-btn is-primary is-disabled"
                      aria-disabled="true"
                    >
                      {t(nextLink.label)}
                      <Arrow />
                    </span>
                  ) : (
                    <Link className="lp-btn is-primary" to={nextLink.to}>
                      {t(nextLink.label)}
                      <Arrow />
                    </Link>
                  )}
                </div>
                {blocked && (
                  <p className="lp-hint">
                    {quizBlocked
                      ? t("Score at least 70% on the quiz to continue.")
                      : labBlocked
                        ? t("Complete all lab steps to continue.")
                        : t("Mark the lesson as completed to continue.")}
                  </p>
                )}
                <LessonFeedback key={id} lessonId={id} hasVideo={!!videoSrc} />
              </>
            )}
          </div>
        </main>
      </div>
      {!loading && !missing && !direct && !isRes && current === "theory" && roadmap && (
        <LessonReview
          key={id}
          earlier={(() => {
            const all = roadmap.stages.flatMap((s) => s.lessons);
            const at = all.findIndex((l) => String(l.id) === String(id));
            // only finished lessons are worth reviewing
            return all.slice(0, Math.max(at, 0)).filter((l) => course.progress[l.id] === "completed");
          })()}
        />
      )}
      {celebrate === String(id) && (
        <div
          className="lp-done"
          role="status"
          aria-live="polite"
          onClick={() => setCelebrate("")}
        >
          <div className="lp-done-card" onClick={(e) => e.stopPropagation()}>
            <span className="lp-done-icon">
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
            </span>
            <h2>{t("lesson.success")}</h2>
            <p>{t("lesson.finished", { title })}</p>
            <Link
              className="lp-btn is-primary"
              to={nextLink.to}
              onClick={() => setCelebrate("")}
            >
              {t(nextLink.label)}
              <Arrow />
            </Link>
            <span className="lp-done-bar" aria-hidden="true" />
          </div>
        </div>
      )}
      {unitDone && (
        <div
          className="lp-done"
          role="status"
          aria-live="polite"
          onClick={() => setUnitDone(false)}
        >
          <div className="lp-done-card" onClick={(e) => e.stopPropagation()}>
            <span className="lp-done-icon">
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
            </span>
            <h2>{next ? t("Quiz passed!") : t("Unit completed!")}</h2>
            <p>
              {next
                ? t("lesson.passed_unit_quiz")
                : stageName ? t("lesson.unit_done_named", { name: stageName }) : t("lesson.unit_done")}
            </p>
            <Link
              className="lp-btn is-primary"
              to={nextLink.to}
              onClick={() => setUnitDone(false)}
            >
              {t(nextLink.label)}
              <Arrow />
            </Link>
            <span className="lp-done-bar" aria-hidden="true" />
          </div>
        </div>
      )}
    </div>
  );
}

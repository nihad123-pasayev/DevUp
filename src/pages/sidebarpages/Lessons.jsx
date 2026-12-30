import "./Lessons.css";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Sidebar from "../Sidebar";
import MobilePicker from "../MobilePicker";
import { readPlace, savePlace } from "../lastPlace.js";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../supabaseclient";
import {
  getMyRoadmaps,
  getFullProgress,
  selectAll,
  getMobileTrack,
  setMobileTrack,
  roadmapStats,
  lessonKind,
  unlockedStageIds,
  LOCK_MESSAGE,
} from "../../progress.js";
import { useT } from "../../i18n/useT";

const STATUS_FILTERS = [
  { id: "all", label: "lessons.f_all" },
  { id: "not_started", label: "lessons.f_not_started" },
  { id: "in_progress", label: "lessons.f_in_progress" },
  { id: "completed", label: "lessons.f_completed" },
];
const PARTS = [
  { id: "theory", label: null, tag: "Theory" }, // label = mövzunun adı
  { id: "quiz", label: "Repeat lesson", tag: "Quiz" },
  { id: "lab", label: "Practice your learnings", tag: "Lab" },
];

// yalnız quiz-i / lab-ı olan dərslərin id-ləri (dərs səhifəsindəki hasQuiz / hasLab ilə eyni şərt)
const idsWith = (path) =>
  selectAll(() =>
    supabase.from("lesson_content").select("lesson_id").not(path, "is", null).order("lesson_id"),
  ).then(({ data }) => data && new Set(data.map((x) => x.lesson_id)));

const TAB_ICONS = {
  Web: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />,
  Backend: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="14" width="18" height="6" rx="1.5" />
      <path d="M7 7h.01M7 17h.01" />
    </>
  ),
  Mobile: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  Cybersecurity: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  Data: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </>
  ),
  "Artificial Intelligence": (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" />
    </>
  ),
  "DevOps & Cloud": <path d="M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z" />,
};

/* Stage ikonları: stage adına görə seçilir (sıra vacibdir, ilk uyğun gələn götürülür) */
const ICON_RULES = [
  [/final exam|exam/, "trophy"],
  [/certif/, "award"],
  [/additional|tools|resources/, "wrench"],
  [/next/, "t:N"],
  [/typescript/, "t:TS"],
  [/javascript|\bjs\b/, "t:JS"],
  [/python/, "t:Py"],
  [/dart/, "t:Dart"],
  [/html/, "t:</>"],
  [/css|styl/, "brush"],
  [/git/, "branch"],
  [/react native|expo/, "phone"],
  [/flutter|widget/, "phone"],
  [/react/, "atom"],
  [/api|rest|express|deploy/, "plug"],
  [/node/, "server"],
  [/sql|database|nosql|postgres|mongo|cach/, "db"],
  [/docker|container|kubernetes/, "box"],
  [/cloud|aws|azure|devops|ci\/cd|pipeline/, "cloud"],
  [/linux|command|terminal|shell|bash/, "terminal"],
  [/network/, "network"],
  [/secur|auth|crypt|pentest|threat|blue team|red team/, "shield"],
  [/test/, "flask"],
  [/visual|dashboard|chart|excel|power bi|tableau|statistic|analys/, "chart"],
  [/machine learning|deep|neural|\bai\b|llm|model|nlp|vision/, "brain"],
  [/mobile|android|ios|app/, "phone"],
  [/hardware|help desk|support/, "cpu"],
  [/fundamental|basics|intro|web/, "globe"],
];

const ICON_PATHS = {
  trophy: (
    <>
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z" />
      <path d="M7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="6" />
      <path d="M9 14.5L8 22l4-2 4 2-1-7.5" />
    </>
  ),
  wrench: <path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />,
  brush: (
    <>
      <path d="M19 3l-9 9" />
      <path d="M10 12c-3 0-4 2-4 4 0 1.5-1 2.5-3 3 4 1.5 9 1 9-4" />
    </>
  ),
  branch: (
    <>
      <circle cx="6" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="7" r="2" />
      <path d="M6 7v10M18 9c0 5-6 3-12 8" />
    </>
  ),
  atom: (
    <>
      <circle cx="12" cy="12" r="1.5" />
      <ellipse cx="12" cy="12" rx="10" ry="4" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
    </>
  ),
  plug: <path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 01-10 0V7zM12 16v5" />,
  server: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="14" width="18" height="6" rx="1.5" />
      <path d="M7 7h.01M7 17h.01" />
    </>
  ),
  db: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
    </>
  ),
  box: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  cloud: <path d="M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z" />,
  terminal: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9l3 3-3 3M13 15h4" />
    </>
  ),
  network: (
    <>
      <rect x="9" y="3" width="6" height="5" rx="1" />
      <rect x="3" y="16" width="6" height="5" rx="1" />
      <rect x="15" y="16" width="6" height="5" rx="1" />
      <path d="M12 8v4M6 16v-4h12v4" />
    </>
  ),
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  flask: <path d="M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7.5 15h9" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  brain: (
    <>
      <path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1z" />
      <path d="M15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  cpu: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
  book: <path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5zM4 21a2 2 0 012-2h13" />,
};

function StageIcon({ title }) {
  const name = (title || "").toLowerCase();
  const key = ICON_RULES.find(([re]) => re.test(name))?.[1] ?? "book";
  if (key.startsWith("t:")) {
    const txt = key.slice(2);
    return <span className={"lp-txt" + (txt.length > 3 ? " is-long" : "")}>{txt}</span>;
  }
  return (
    <svg className="lp-ic" viewBox="0 0 24 24" aria-hidden="true">
      {ICON_PATHS[key]}
    </svg>
  );
}

const RING = 163.36; // 2 * PI * 26
const ROW = 112; // stage-lər arası şaquli məsafə
const PAD = 56; // yolun yuxarı/aşağı boşluğu
const LIFT = 42; // laptop node-un üstünə nə qədər qalxır
const XS = [0.3, 0.64, 0.34, 0.68];

const lessonState = (progress, currentIds, id) =>
  progress[id] === "completed"
    ? "completed"
    : currentIds.has(id)
      ? "in_progress"
      : "not_started";

const easeOutBack = (k) => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);

function LockIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

function LaptopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="11" rx="1.5" />
      <path d="M2 19h20" />
    </svg>
  );
}

const stateClass = (s) =>
  s.isDone ? "is-done" : s.isCurrent ? "is-current" : s.locked ? "is-locked" : "is-open";

const segPath = (a, b) =>
  `M${a.x} ${a.y} C${a.x} ${a.y + ROW * 0.6} ${b.x} ${b.y - ROW * 0.6} ${b.x} ${b.y}`;

/* ===== Asfalt yol ===== */
function StagePath({ stages, selectedId, onSelect, t }) {
  const wrapRef = useRef(null);
  const trackRef = useRef(null);
  const travRef = useRef(null);
  const played = useRef(false);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const narrow = width < 460;
  const pts = stages.map((s, i) => ({
    x: narrow ? 40 + (i % 2) * 26 : XS[i % 4] * width,
    y: PAD + i * ROW,
  }));
  const height = PAD * 2 + Math.max(0, stages.length - 1) * ROW;

  let curIndex = stages.findIndex((s) => s.isCurrent);
  if (curIndex < 0) curIndex = stages.length && stages.every((s) => s.isDone) ? stages.length - 1 : 0;
  const track = pts.length
    ? pts
        .slice(0, curIndex + 1)
        .reduce((d, p, i) => (i === 0 ? `M${p.x} ${p.y}` : d + segPath(pts[i - 1], p).replace(/^M[^C]+/, " ")), "")
    : "";

  // aşağı sürüşdürdükcə stage-lər və yol hissələri açılır
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !width) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const i = e.target.dataset.row;
          wrap.querySelectorAll(`[data-row="${i}"], [data-seg="${i}"]`).forEach((el) => {
            el.dataset.in = "1";
          });
          io.unobserve(e.target);
        }),
      { threshold: 0.35 },
    );
    wrap.querySelectorAll(".lp-node").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [width, stages.length]);

  // səhifə açılanda laptop başlanğıcdan cari stage-ə gedir və onun üstünə düşür
  useEffect(() => {
    const trk = trackRef.current;
    const tv = travRef.current;
    if (!width || !trk || !tv) return;
    const L = trk.getTotalLength();
    const place = (len, lift) => {
      const p = trk.getPointAtLength(len);
      tv.style.transform = `translate(${p.x}px, ${p.y - lift}px)`;
    };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (played.current || reduce) {
      place(L, LIFT);
      tv.dataset.in = "1";
      return;
    }
    played.current = true;
    place(0, 0);
    tv.dataset.in = "1";

    let raf = 0;
    const travel = Math.min(12000, 1200 + curIndex * 1100);
    const hop = 520;
    const t0 = performance.now() + 450;
    const step = (now) => {
      const e = now - t0;
      if (e < travel) {
        const k = Math.max(0, e) / travel;
        place((-(Math.cos(Math.PI * k) - 1) / 2) * L, 0);
      } else {
        const k = Math.min(1, (e - travel) / hop);
        place(L, LIFT * easeOutBack(k));
        if (k >= 1) return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [width, track, curIndex]);

  const statusText = (s) =>
    s.isDone
      ? t("Completed")
      : s.locked
        ? t("Locked")
        : s.known
          ? t("Optional")
          : s.done > 0
          ? `${s.pct}% · ${s.done}/${s.total}`
          : t("Not started");

  const layers = [
    { cls: "lp-road-side", w: 46 },
    { cls: "lp-road-edge", w: 46 },
    { cls: "lp-road", w: 38 },
    { cls: "lp-road-line", w: 2.5 },
  ];

  return (
    <div className="lp-path" ref={wrapRef} style={{ height }}>
      {width > 0 && (
        <>
          <svg
            className="lp-lines"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
          >
            {layers.map((ly) =>
              pts.slice(0, -1).map((p, i) => (
                <path
                  key={ly.cls + stages[i].id}
                  data-seg={i + 1}
                  d={segPath(p, pts[i + 1])}
                  className={ly.cls + (stages[i].isDone ? " is-done" : "")}
                  strokeWidth={ly.w}
                />
              )),
            )}
            <path ref={trackRef} d={track} fill="none" stroke="none" />
          </svg>

          {stages.map((s, i) => {
            const p = pts[i];
            const outerLeft = !narrow && p.x < width / 2;
            const side = outerLeft ? { right: width - p.x + 40 } : { left: p.x + 40 };
            const st = stateClass(s);
            const selected = selectedId === s.id;
            const no = String(s.no).padStart(2, "0");
            const showCard = !narrow && hover === s.id;
            const bar = (label, [d, total]) => (
              <div className="lp-part">
                <div className="lp-part-row">
                  <span>{t(label)}</span>
                  <span>
                    {d}/{total}
                  </span>
                </div>
                <div className="lp-part-bar">
                  <i style={{ width: `${total ? (d / total) * 100 : 0}%` }} />
                </div>
              </div>
            );

            return (
              <Fragment key={s.id}>
                <button
                  type="button"
                  data-row={i}
                  className={`lp-node ${st}${selected ? " is-selected" : ""}`}
                  style={{ left: p.x, top: p.y }}
                  onClick={() => onSelect(s)}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(s.id)}
                  onBlur={() => setHover(null)}
                  aria-label={`${t("Stage")} ${s.no}: ${s.title}, ${s.pct}%`}
                >
                  <span className="lp-core">
                    <StageIcon title={s.title} />
                  </span>
                  {s.isDone && (
                    <span className="lp-badge is-ok">
                      <CheckIcon />
                    </span>
                  )}
                  {s.locked && (
                    <span className="lp-badge is-lock">
                      <LockIcon />
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  data-row={i}
                  className={
                    "lp-label " +
                    st +
                    (outerLeft ? " is-left" : "") +
                    (selected ? " is-selected" : "") +
                    (showCard ? " is-hidden" : "")
                  }
                  style={{
                    ...side,
                    top: p.y,
                    maxWidth: narrow ? Math.max(120, width - p.x - 52) : 220,
                  }}
                  onClick={() => onSelect(s)}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                >
                  <small>{no}</small>
                  <b>{s.title}</b>
                  <span>{statusText(s)}</span>
                </button>

                {showCard && (
                  <div className={"lp-card" + (outerLeft ? " is-left" : "")} style={{ ...side, top: p.y }}>
                    <small>
                      {t("Stage")} {no} ·{" "}
                      {s.isDone
                        ? t("Completed")
                        : s.locked
                          ? t("Locked")
                          : s.known
                            ? t("Optional")
                            : s.done > 0
                            ? t("In progress")
                            : t("Not started")}
                    </small>
                    <b>{s.title}</b>
                    {s.parts.theory[1] > 0 ? (
                      <>
                        {bar("Theory", s.parts.theory)}
                        {s.parts.quiz[1] > 0 && bar("Quiz", s.parts.quiz)}
                        {s.parts.lab[1] > 0 && bar("Lab", s.parts.lab)}
                      </>
                    ) : (
                      bar("Progress", [s.done, s.total])
                    )}
                    {s.next && !s.locked && !s.isDone && (
                      <p className="lp-next">
                        {t("Next")}: <strong>{s.next}</strong>
                      </p>
                    )}
                  </div>
                )}
              </Fragment>
            );
          })}

          <div className="lp-trav" ref={travRef} aria-hidden="true">
            <LaptopIcon />
          </div>
        </>
      )}
    </div>
  );
}

function LessonsPage() {
  const { t } = useT();
  const [roadmaps, setRoadmaps] = useState([]);
  const [progress, setProgress] = useState({});
  const [quizPassed, setQuizPassed] = useState(() => new Set());
  // null = hələ bilinmir (xəta olsa hamısı göstərilir)
  const [content, setContent] = useState({ quiz: null, lab: null });
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const location = useLocation();
  const [saved] = useState(readPlace);
  // Dashboard-dakı "Continue" hansı sahəni və dərsi açmaq istədiyini göndərir
  const [wanted] = useState(() => location.state ?? {});
  const [field, setField] = useState(wanted.field ?? saved.field ?? null);
  const [selected, setSelected] = useState(saved.stages ?? {}); // roadmapId -> stageId
  const tabsRef = useRef(null);
  const indRef = useRef(null);
  const [openLesson, setOpenLesson] = useState(saved.openLesson ?? null);
  const restored = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [track, setTrack] = useState(null);
  const navigate = useNavigate();
  const [toast, setToast] = useState(location.state?.locked ? LOCK_MESSAGE : "");
  const showLock = () => setToast(LOCK_MESSAGE);

  // dərs səhifəsindən qıfıla görə qayıdanda bildirişi göstər, yenilənəndə təkrarlanmasın
  useEffect(() => {
    if (location.state) {
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const quizzes = selectAll(() =>
      supabase.from("quiz_attempts").select("lesson_id").eq("passed", true).order("id"),
    ).then(({ data }) => new Set((data ?? []).map((x) => x.lesson_id)));
    Promise.all([
      getMyRoadmaps(),
      getFullProgress(),
      getMobileTrack(),
      quizzes,
      idsWith("quiz->0"),
      idsWith("lab_data->steps->0"),
    ]).then(
      ([r, p, tr, qp, quizIds, labIds]) => {
        setContent({ quiz: quizIds, lab: labIds });
        if (wanted.lessonId) {
          for (const rm of r) {
            const stage = rm.stages.find((s) => s.lessons.some((l) => l.id === wanted.lessonId));
            if (!stage) continue;
            setSelected((prev) => ({ ...prev, [rm.id]: stage.id }));
            setOpenLesson(wanted.lessonId);
          }
        }
        setRoadmaps(r);
        setProgress(p);
        setTrack(tr);
        setQuizPassed(qp);
        setLoading(false);
      },
    );
  }, [wanted]);

  // Mobile yolunu dəyiş (React Native <-> Flutter)
  const pickTrack = async (id) => {
    if (id !== track && (await setMobileTrack(id))) {
      setTrack(id);
      setRoadmaps(await getMyRoadmaps());
      setToast(t("Switched to {name}", { name: id }));
    }
    setPickerOpen(false);
  };

  // hər roadmap-da ilk tamamlanmamış dərs və onun mərhələsi = "cari"
  const current = useMemo(() => {
    const lessons = new Set();
    const stages = new Set();
    roadmaps.forEach((r) => {
      for (const s of r.stages) {
        if (s.known) continue;
        const l = s.lessons.find((x) => progress[x.id] !== "completed");
        if (l) {
          lessons.add(l.id);
          stages.add(s.id);
          break;
        }
      }
    });
    return { lessons, stages };
  }, [roadmaps, progress]);

  const hasPart = (part, id) => part === "theory" || (content[part]?.has(id) ?? true);

  const stateOf = (id) => lessonState(progress, current.lessons, id);

  const fields = [...new Set(roadmaps.map((r) => r.field))];
  const fieldsKey = fields.join("|");
  const activeField = fields.includes(field) ? field : fields[0];
  const filtering = q.trim() !== "" || status !== "all";

  // seçimi yadda saxla: yeniləyəndə və dərsdən qayıdanda eyni yer açılsın
  useEffect(() => {
    if (loading || !activeField) return;
    savePlace({ field: activeField, stages: selected, openLesson });
  }, [loading, activeField, selected, openLesson]);

  // sürüşməni bir dəfə bərpa et, sonra izlə
  useLayoutEffect(() => {
    if (loading || !activeField || filtering) return undefined;
    let raf = 0;
    if (!restored.current) {
      raf = requestAnimationFrame(() => {
        restored.current = true;
        const y = wanted.lessonId ? null : readPlace().scroll?.[activeField];
        if (y != null) window.scrollTo({ top: y, behavior: "instant" });
        const id = wanted.lessonId ?? readPlace().openLesson;
        const row = id && document.querySelector(`[data-lesson="${id}"]`);
        const box = row?.getBoundingClientRect();
        if (box && (wanted.lessonId || box.bottom < 0 || box.top > window.innerHeight)) {
          row.scrollIntoView({ block: "center", behavior: "instant" });
        }
      });
    }
    const onScroll = () => {
      if (!restored.current) return;
      savePlace({ scroll: { ...readPlace().scroll, [activeField]: Math.round(window.scrollY) } });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, [loading, activeField, filtering, wanted]);

  // sürüşən alt xətt
  useEffect(() => {
    const wrap = tabsRef.current;
    const ind = indRef.current;
    if (!wrap || !ind) return;
    const place = () => {
      const on = wrap.querySelector(".lessons-tab.is-active");
      if (!on) return;
      ind.style.width = on.offsetWidth + "px";
      ind.style.transform = `translateX(${on.offsetLeft}px)`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [activeField, fieldsKey, loading]);

  // filtr düymələrindəki say
  const counts = { all: 0, not_started: 0, in_progress: 0, completed: 0 };
  roadmaps
    .filter((r) => r.field === activeField)
    .forEach((r) =>
      r.stages.forEach((s) =>
        s.lessons.forEach((l) => {
          counts.all++;
          counts[stateOf(l.id)]++;
        }),
      ),
    );

  const term = q.trim().toLowerCase();
  const visible = roadmaps
    .filter((r) => r.field === activeField)
    .map((r) => {
      const roadmapMatch = term && (r.title || "").toLowerCase().includes(term);
      const stages = r.stages
        .map((s) => ({
          ...s,
          lessons: s.lessons.filter((l) => {
            const okStatus = status === "all" || stateOf(l.id) === status;
            const okText =
              !term || roadmapMatch || (l.title || l.name || "").toLowerCase().includes(term);
            return okStatus && okText;
          }),
        }))
        .filter((s) => s.lessons.length > 0);
      return { ...r, visibleStages: stages };
    })
    .filter((r) => (filtering ? r.visibleStages.length > 0 : true));

  const stageInfo = (s, no, unlocked) => {
    const total = s.lessons.length;
    const done = s.lessons.filter((l) => progress[l.id] === "completed").length;
    const next = s.lessons.find((l) => progress[l.id] !== "completed");
    // Theory / Quiz / Lab: yalnız adi dərslər sayılır
    const plain = s.lessons.filter((l) => lessonKind(l) === "lesson" && l.kind !== "resource");
    const completed = (l) => progress[l.id] === "completed";
    const finished = plain.filter(completed).length;
    const withQuiz = plain.filter((l) => hasPart("quiz", l.id));
    const withLab = plain.filter((l) => hasPart("lab", l.id));
    const quizDone = withQuiz.filter((l) => completed(l) || quizPassed.has(l.id)).length;
    return {
      id: s.id,
      no: no + 1,
      title: s.title || s.name,
      total,
      done,
      pct: total ? Math.round((done / total) * 100) : 0,
      isDone: total > 0 && done === total,
      isCurrent: current.stages.has(s.id),
      locked: !unlocked.has(s.id),
      known: s.known,
      next: next ? next.title || next.name : null,
      parts: {
        theory: [finished, plain.length],
        quiz: [quizDone, withQuiz.length],
        lab: [withLab.filter(completed).length, withLab.length],
      },
    };
  };

  const selectStage = (r, s) => {
    if (s.locked) {
      showLock();
      return;
    }
    setSelected((prev) => ({ ...prev, [r.id]: s.id }));
    requestAnimationFrame(() =>
      document
        .getElementById(`lp-panel-${r.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  };

  const renderLesson = (l, li, locked, st) => {
    const stt = stateOf(l.id);
    const title = l.title || l.name;
    const isRes = l.kind === "resource";
    const isLesson = lessonKind(l) === "lesson" && !isRes;
    const isOpen = !locked && openLesson === l.id;
    const cls =
      "lessons-item" +
      (stt === "completed" ? " is-completed" : "") +
      (stt === "in_progress" ? " is-current" : "") +
      (locked ? " is-locked" : "") +
      (isOpen ? " is-open" : "");

    const pill = stt === "in_progress" && (
      <span className="lessons-start">{st.done > 0 ? t("Continue") : t("Start")}</span>
    );

    // Quiz / layihə / imtahan sətirləri
    if (!isLesson) {
      const inner = (
        <>
          <i className={"lessons-dot " + stt} />
          <span className="lessons-item-title">{t(title)}</span>
          {l.kind && !isRes && (
            <em className={"lessons-tag tag-" + lessonKind(l)}>
              {String(l.kind).replace(/_/g, " ")}
            </em>
          )}
          {pill}
          {locked ? (
            <LockIcon className="lessons-go" />
          ) : (
            <svg className="lessons-go" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          )}
        </>
      );
      return (
        <li key={l.id} data-lesson={l.id} style={{ "--i": Math.min(li, 14) }}>
          {locked ? (
            <button type="button" className={cls} aria-disabled="true" onClick={showLock}>
              {inner}
            </button>
          ) : (
            <Link to={`/lessons/lesson/${l.id}`} className={cls}>
              {inner}
            </Link>
          )}
        </li>
      );
    }

    // Adi dərs: bağlıdırsa bildiriş çıxır, açıqdırsa 3 hissə açılır
    return (
      <li key={l.id} data-lesson={l.id} style={{ "--i": Math.min(li, 14) }}>
        <button
          type="button"
          className={cls}
          aria-expanded={isOpen}
          aria-disabled={locked}
          onClick={() => (locked ? showLock() : setOpenLesson(isOpen ? null : l.id))}
        >
          <i className={"lessons-dot " + stt} />
          <span className="lessons-item-title">{t(title)}</span>
          {pill}
          {locked ? (
            <LockIcon className="lessons-drop" />
          ) : (
            <svg className="lessons-drop" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          )}
        </button>

        <div className={"lessons-parts" + (isOpen ? " is-open" : "")}>
          <div>
            {PARTS.filter((p) => hasPart(p.id, l.id)).map((p) => (
              <Link
                key={p.id}
                to={`/lessons/lesson/${l.id}/${p.id}`}
                className="lessons-part"
                tabIndex={isOpen ? 0 : -1}
              >
                <span>{p.label || title}</span>
                <em className="lessons-part-tag">{t(p.tag)}</em>
              </Link>
            ))}
          </div>
        </div>
      </li>
    );
  };

  const renderPanel = (info, lessons, st, id) => (
    <section className="lp-panel" id={id} key={info.id}>
      <div className="lp-panel-head">
        <span className={"lp-panel-no " + stateClass(info)}>
          <StageIcon title={info.title} />
        </span>
        <div className="lp-panel-title">
          <small>
            {t("Stage")} {String(info.no).padStart(2, "0")} · {info.done}/{info.total}
          </small>
          <h4>{info.title}</h4>
        </div>
        <span className="lp-meter" aria-hidden="true">
          <i style={{ width: `${info.pct}%` }} />
        </span>
        <b className="lp-panel-pct">{info.pct}%</b>
      </div>
      <ul className="lp-lessons">
        {lessons.map((l, li) => renderLesson(l, li, info.locked, st))}
      </ul>
    </section>
  );

  return (
    <Sidebar>
      <main className="lessons-page">
        <div className="lessons-header">
          <h1>{t("lessons.lessons")}</h1>
          <p>{t("lessons.browse_every_roadmap_and_pick")}</p>
        </div>

        <div className="lessons-sticky">
          <div className="lessons-toolbar">
            <label className="lessons-search">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                placeholder={t("lessons.search_lessons_or_roadmaps")}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <div className="lessons-statuses">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={"lessons-pill" + (status === f.id ? " is-active" : "")}
                  onClick={() => setStatus(f.id)}
                >
                  {t(f.label)}
                  <span className="lessons-pill-count">{counts[f.id]}</span>
                </button>
              ))}
            </div>
          </div>

          {fields.length > 0 && (
            <div className="lessons-tabs" ref={tabsRef}>
              {fields.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={"lessons-tab" + (activeField === f ? " is-active" : "")}
                  onClick={() => setField(f)}
                >
                  <svg className="lessons-tab-ic" viewBox="0 0 24 24" aria-hidden="true">
                    {TAB_ICONS[f] || TAB_ICONS.Web}
                  </svg>
                  {t(f)}
                </button>
              ))}
              <span className="lessons-tab-ind" ref={indRef} />
            </div>
          )}
        </div>

        {loading && (
          <article className="lessons-roadmap lessons-skel" aria-hidden="true">
            <div className="skel-hero" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="skel-row" key={i} />
            ))}
          </article>
        )}

        {!loading && roadmaps.length === 0 && (
          <div className="lessons-empty">
            <h2>{t("lessons.no_lessons_yet")}</h2>
            <p className="lessons-empty-text">{t("lessons.add_a_roadmap_from_your")}</p>
            <Link className="lessons-card-btn" to="/dashboard">
              {t("lessons.go_to_dashboard")}
            </Link>
          </div>
        )}

        {!loading && roadmaps.length > 0 && visible.length === 0 && (
          <div className="lessons-empty">
            <h2>{t("lessons.nothing_found")}</h2>
            <p className="lessons-empty-text">{t("lessons.try_a_different_search_or")}</p>
          </div>
        )}

        {visible.map((r) => {
          const st = roadmapStats(r, progress);
          const unlocked = unlockedStageIds(r, progress);
          const infos = r.stages.map((s, i) => stageInfo(s, i, unlocked));
          const selId =
            infos.find((s) => s.id === selected[r.id] && !s.locked)?.id ??
            infos.find((s) => s.isCurrent)?.id ??
            infos.find((s) => !s.locked)?.id ??
            infos[0]?.id;
          const selIndex = r.stages.findIndex((s) => s.id === selId);

          return (
            <article className="lessons-roadmap" key={r.id}>
              <header className="lessons-hero">
                <div className="lessons-hero-text">
                  <span className="lessons-card-field">{t(r.field)}</span>
                  <h3>{t(r.title)}</h3>
                  <div className="lessons-hero-meta">
                    <span>{t("lessons.n_lessons", { done: st.done, total: st.total })}</span>
                    <span>{t("lessons.n_stages", { n: r.stages.length })}</span>
                    <span>
                      {infos.filter((s) => !s.known && s.isDone).length}/{infos.filter((s) => !s.known).length} {t("stages done")}
                    </span>
                  </div>
                  {r.field === "Mobile" && (
                    <button
                      type="button"
                      className="lessons-switch"
                      onClick={() => setPickerOpen(true)}
                    >
                      {t("lessons.change_path")}
                    </button>
                  )}
                </div>
                <div className="lessons-ring" role="img" aria-label={`${st.percent}% complete`}>
                  <svg viewBox="0 0 64 64" aria-hidden="true">
                    <circle className="ring-bg" cx="32" cy="32" r="26" />
                    <circle
                      className="ring-fg"
                      cx="32"
                      cy="32"
                      r="26"
                      style={{ strokeDashoffset: RING * (1 - st.percent / 100) }}
                    />
                  </svg>
                  <b>{st.percent}%</b>
                </div>
              </header>

              {filtering ? (
                <div className="lp-results">
                  {r.visibleStages.map((s) => {
                    const no = r.stages.findIndex((x) => x.id === s.id);
                    return renderPanel(infos[no], s.lessons, st, undefined);
                  })}
                </div>
              ) : (
                <>
                  <StagePath
                    stages={infos}
                    selectedId={selId}
                    onSelect={(s) => selectStage(r, s)}
                    t={t}
                  />
                  {selIndex >= 0 &&
                    renderPanel(infos[selIndex], r.stages[selIndex].lessons, st, `lp-panel-${r.id}`)}
                </>
              )}
            </article>
          );
        })}

        <MobilePicker
          open={pickerOpen}
          current={track}
          onPick={pickTrack}
          onClose={() => setPickerOpen(false)}
        />

        {toast && (
          <div className="lessons-toast" role="status">
            {t(toast)}
          </div>
        )}
      </main>
    </Sidebar>
  );
}

export default LessonsPage;
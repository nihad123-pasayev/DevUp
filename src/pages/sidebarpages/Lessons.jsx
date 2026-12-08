import "./Lessons.css";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "../Sidebar";
import MobilePicker from "../MobilePicker";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  getMyRoadmaps,
  getFullProgress,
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
  "DevOps & Cloud": (
    <path d="M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z" />
  ),
};

const RING = 163.36; // 2 * PI * 26
const NODE_RING = 2 * Math.PI * 24;
const ROW = 84; // stage-lər arası şaquli məsafə
const PAD = 40; // yolun yuxarı/aşağı boşluğu
const OFFSETS = [0, 0.18, 0.28, 0.18, 0, -0.18, -0.28, -0.18];

const lessonState = (progress, currentIds, id) =>
  progress[id] === "completed"
    ? "completed"
    : currentIds.has(id)
      ? "in_progress"
      : "not_started";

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

function spot(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", e.clientX - r.left + "px");
  el.style.setProperty("--my", e.clientY - r.top + "px");
}

const stateClass = (s) =>
  s.isDone ? "is-done" : s.isCurrent ? "is-current" : s.locked ? "is-locked" : "is-open";

/* ===== Stage yolu ===== */
function StagePath({ stages, selectedId, onSelect, t }) {
  const wrapRef = useRef(null);
  const hideTimer = useRef(0);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(hideTimer.current);
    };
  }, []);

  const enter = (id) => {
    clearTimeout(hideTimer.current);
    setHover(id);
  };
  const leave = () => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHover(null), 160);
  };

  const narrow = width < 600;
  const pts = stages.map((s, i) => ({
    x: narrow ? 36 + (i % 2) * 20 : width / 2 + OFFSETS[i % 8] * width,
    y: PAD + i * ROW,
  }));
  const height = PAD * 2 + Math.max(0, stages.length - 1) * ROW;
  const active = narrow ? null : (hover ?? stages.find((s) => s.isCurrent)?.id ?? null);

  const statusText = (s) =>
    s.isDone
      ? t("Completed")
      : s.locked
        ? t("Locked")
        : s.done > 0
          ? `${s.pct}% · ${s.done}/${s.total}`
          : t("Not started");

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
            {pts.slice(0, -1).map((p, i) => {
              const q = pts[i + 1];
              const d = `M${p.x} ${p.y} C${p.x} ${p.y + ROW * 0.55} ${q.x} ${q.y - ROW * 0.55} ${q.x} ${q.y}`;
              return (
                <path
                  key={stages[i].id}
                  d={d}
                  className={"lp-line" + (stages[i].isDone ? " is-done" : "")}
                />
              );
            })}
          </svg>

          {stages.map((s, i) => {
            const p = pts[i];
            const right = narrow || p.x <= width / 2 + 1;
            const side = right ? { left: p.x + 36 } : { right: width - p.x + 36 };
            const st = stateClass(s);
            const selected = selectedId === s.id;
            const no = String(s.no).padStart(2, "0");

            return (
              <Fragment key={s.id}>
                <button
                  type="button"
                  className={`lp-node ${st}${selected ? " is-selected" : ""}`}
                  style={{ left: p.x, top: p.y }}
                  onClick={() => onSelect(s)}
                  onMouseEnter={() => enter(s.id)}
                  onMouseLeave={leave}
                  onFocus={() => enter(s.id)}
                  onBlur={leave}
                  aria-label={`${t("Stage")} ${s.no}: ${s.title}, ${s.pct}%`}
                >
                  <svg className="lp-ring" viewBox="0 0 52 52" aria-hidden="true">
                    <circle className="lp-ring-bg" cx="26" cy="26" r="24" />
                    {s.pct > 0 && (
                      <circle
                        className="lp-ring-fg"
                        cx="26"
                        cy="26"
                        r="24"
                        style={{ strokeDasharray: `${(NODE_RING * s.pct) / 100} ${NODE_RING}` }}
                      />
                    )}
                  </svg>
                  <span className="lp-core">
                    {s.isDone ? <CheckIcon /> : s.locked ? <LockIcon /> : s.no}
                  </span>
                </button>

                {active === s.id ? (
                  <div
                    className="lp-card"
                    style={{ ...side, top: p.y }}
                    onMouseEnter={() => enter(s.id)}
                    onMouseLeave={leave}
                  >
                    <small>
                      {t("Stage")} {no}
                    </small>
                    <b>{s.title}</b>
                    <span className={"lp-pill " + st}>
                      {s.isDone
                        ? t("Completed")
                        : s.locked
                          ? t("Locked")
                          : s.done > 0
                            ? t("In progress")
                            : t("Not started")}{" "}
                      · {s.pct}%
                    </span>
                    <p>{t("lessons.n_lessons", { done: s.done, total: s.total })}</p>
                    {s.next && !s.locked && !s.isDone && (
                      <p className="lp-next">
                        {t("Next")}: <strong>{s.next}</strong>
                      </p>
                    )}
                    <button
                      type="button"
                      className={"lp-go" + (s.locked ? " is-locked" : "")}
                      onClick={() => onSelect(s)}
                    >
                      {s.locked
                        ? t("Finish the previous stage")
                        : s.isDone
                          ? t("Review lessons")
                          : s.done > 0
                            ? t("Continue")
                            : t("Open lessons")}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    className={
                      "lp-label " + st + (right ? "" : " is-left") + (selected ? " is-selected" : "")
                    }
                    style={{
                      ...side,
                      top: p.y,
                      maxWidth: narrow ? Math.max(120, width - p.x - 48) : 230,
                    }}
                    onClick={() => onSelect(s)}
                    onMouseEnter={() => enter(s.id)}
                    onMouseLeave={leave}
                  >
                    <small>{no}</small>
                    <b>{s.title}</b>
                    <span>{statusText(s)}</span>
                  </button>
                )}
              </Fragment>
            );
          })}
        </>
      )}
    </div>
  );
}

function LessonsPage() {
  const { t } = useT();
  const [roadmaps, setRoadmaps] = useState([]);
  const [progress, setProgress] = useState({});
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [field, setField] = useState(null);
  const [selected, setSelected] = useState({}); // roadmapId -> stageId
  const tabsRef = useRef(null);
  const indRef = useRef(null);
  const [openLesson, setOpenLesson] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [track, setTrack] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [toast, setToast] = useState(location.state?.locked ? LOCK_MESSAGE : "");
  const showLock = () => setToast(LOCK_MESSAGE);

  // dərs səhifəsindən qıfıla görə qayıdanda bildirişi göstər, yenilənəndə təkrarlanmasın
  useEffect(() => {
    if (location.state?.locked) {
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
    Promise.all([getMyRoadmaps(), getFullProgress(), getMobileTrack()]).then(([r, p, tr]) => {
      setRoadmaps(r);
      setProgress(p);
      setTrack(tr);
      setLoading(false);
    });
  }, []);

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

  const stateOf = (id) => lessonState(progress, current.lessons, id);

  const fields = [...new Set(roadmaps.map((r) => r.field))];
  const fieldsKey = fields.join("|");
  const activeField = fields.includes(field) ? field : fields[0];
  const filtering = q.trim() !== "" || status !== "all";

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

  const stageInfo = (r, s, no, unlocked) => {
    const total = s.lessons.length;
    const done = s.lessons.filter((l) => progress[l.id] === "completed").length;
    const next = s.lessons.find((l) => progress[l.id] !== "completed");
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
      next: next ? next.title || next.name : null,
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
        <li key={l.id} style={{ "--i": Math.min(li, 14) }}>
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
      <li key={l.id} style={{ "--i": Math.min(li, 14) }}>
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
            {PARTS.map((p) => (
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

  const renderPanel = (r, info, lessons, st, id) => (
    <section className="lp-panel" id={id} key={info.id}>
      <div className="lp-panel-head">
        <span className={"lp-panel-no " + stateClass(info)}>
          {info.isDone ? <CheckIcon /> : info.no}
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
          const infos = r.stages.map((s, i) => stageInfo(r, s, i, unlocked));
          const selId =
            selected[r.id] ??
            infos.find((s) => s.isCurrent)?.id ??
            infos.find((s) => !s.locked)?.id ??
            infos[0]?.id;
          const selIndex = r.stages.findIndex((s) => s.id === selId);

          return (
            <article className="lessons-roadmap" key={r.id}>
              <header className="lessons-hero" onMouseMove={spot}>
                <div className="lessons-hero-text">
                  <span className="lessons-card-field">{t(r.field)}</span>
                  <h3>{t(r.title)}</h3>
                  <div className="lessons-hero-meta">
                    <span>{t("lessons.n_lessons", { done: st.done, total: st.total })}</span>
                    <span>{t("lessons.n_stages", { n: r.stages.length })}</span>
                    <span>
                      {infos.filter((s) => s.isDone).length}/{r.stages.length} {t("stages done")}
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
                    return renderPanel(r, infos[no], s.lessons, st, undefined);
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
                    renderPanel(
                      r,
                      infos[selIndex],
                      r.stages[selIndex].lessons,
                      st,
                      `lp-panel-${r.id}`,
                    )}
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
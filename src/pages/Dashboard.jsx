import { useEffect, useState, useRef } from "react";
import Skeleton, { SkeletonList } from "../motion/Skeleton.jsx";
import { useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import { DailyCard } from "./DailyChallenges.jsx";
import StudyGoal from "./StudyGoal.jsx";
import { supabase } from "../supabaseclient.js";
import GuidedTour from "./GuidedTour";
import { startTour } from "./tour";
import "./Dashboard.css";
import {
  getMyRoadmaps,
  getFullProgress,
  getStreakInfo,
  fieldStats,
  nextLesson,
  roadmapStats,
  lessonsOf,
  getMobileTrack,
  setMobileTrack,
} from "../progress.js";
import { readPlace } from "./lastPlace.js";
import MobilePicker from "./MobilePicker";
import NotificationBell from "./NotificationBell";
import Wrapped from "./Wrapped";
import { useT } from "../i18n/useT";
const FIELDS = [
  {
    name: "Web",
    desc: "HTML, CSS, JavaScript, React. Build what users see.",
    icon: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />,
  },
  {
    name: "Backend",
    desc: "Servers, databases, APIs. Build what makes apps work.",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="6" rx="1.5" />
        <rect x="3" y="14" width="18" height="6" rx="1.5" />
        <path d="M7 7h.01M7 17h.01" />
      </>
    ),
  },
  {
    name: "Mobile",
    desc: "Build apps for iOS and Android.",
    icon: (
      <>
        <rect x="7" y="2" width="10" height="20" rx="2" />
        <path d="M11 18h2" />
      </>
    ),
  },
  {
    name: "Cybersecurity",
    desc: "Networking basics, help desk, and how to defend systems.",
    icon: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  },
  {
    name: "Data",
    desc: "Collect, analyze and visualize data to find insights.",
    icon: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
        <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
      </>
    ),
  },
  {
    name: "Artificial Intelligence",
    desc: "Learn how machine learning and AI models work and build smart apps.",
    icon: (
      <>
        <rect x="7" y="7" width="10" height="10" rx="2" />
        <path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" />
        <path d="M12 9.5l.9 1.6 1.6.9-1.6.9-.9 1.6-.9-1.6-1.6-.9 1.6-.9z" />
      </>
    ),
  },
  {
    name: "DevOps & Cloud",
    desc: "Deploy, automate, and run software in the cloud.",
    icon: <path d="M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z" />,
  },
];
function spot(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  el.style.setProperty("--mx", x + "px");
  el.style.setProperty("--my", y + "px");
  el.style.setProperty("--px", x / r.width);
  el.style.setProperty("--py", y / r.height);
}

function spotOut(e) {
  e.currentTarget.style.setProperty("--px", 0.5);
  e.currentTarget.style.setProperty("--py", 0.5);
}

function CountUp({ value }) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [n, setN] = useState(0);

  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 900);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);

  return reduce ? value : n;
}
function Icon({ children }) {
  return (
    <svg className="i" viewBox="0 0 24 24">
      {children}
    </svg>
  );
}

const NS = "http://www.w3.org/2000/svg";
const easeInOut = (k) =>
  k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

// Brauzer tərcümə edəndə <html>-ə translated-ltr/rtl sinfi əlavə olunur
const isTranslated = () => /translated-(ltr|rtl)/.test(document.documentElement.className);

function HelloTitle({ text }) {
  const [translated, setTranslated] = useState(isTranslated);
  const h1Ref = useRef(null);
  const svgRef = useRef(null);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    let timer = 0;
    const h1 = h1Ref.current;
    const svg = svgRef.current;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const start = () => {
      if (!alive || !h1 || !svg) return;
      const cs = getComputedStyle(h1);
      const size = parseFloat(cs.fontSize);
      const font = `font-family:${cs.fontFamily};font-size:${size}px;font-weight:${cs.fontWeight};letter-spacing:${cs.letterSpacing};`;
      const baseY = size * 0.95;
      const D = size * 10;

      svg.replaceChildren();
      const meas = document.createElementNS(NS, "text");
      meas.setAttribute("y", baseY);
      meas.setAttribute("style", font);
      meas.textContent = text;
      svg.appendChild(meas);
      const width = meas.getComputedTextLength();
      const xs = Array.from(text, (_, i) => meas.getStartPositionOfChar(i).x);
      meas.remove();

      const mk = (ch, x, color) => {
        const el = document.createElementNS(NS, "text");
        el.textContent = ch;
        el.setAttribute("x", x);
        el.setAttribute("y", baseY);
        el.setAttribute(
          "style",
          `${font}fill:${color};stroke:${color};stroke-width:${size * 0.03}px;stroke-linejoin:round;`,
        );
        svg.appendChild(el);
        return el;
      };

      const items = [];
      for (let i = 0; i < text.length; i++) {
        if (!text[i].trim()) continue;
        const ink = mk(text[i], xs[i], "currentColor");
        const blue = mk(text[i], xs[i], "#0B72F5");
        ink.style.strokeDasharray = D;
        ink.style.strokeDashoffset = reduce ? 0 : D;
        ink.style.fillOpacity = reduce ? 1 : 0;
        blue.style.opacity = 0;
        items.push({ ink, blue });
      }
      svg.setAttribute("viewBox", `0 0 ${width + size * 0.1} ${size * 1.3}`);
      if (reduce) return;

      const timeline = (step, dur, each, done) => {
        cancelAnimationFrame(raf);
        const t0 = performance.now();
        const total = step * (items.length - 1) + dur;
        const frame = (t) => {
          const e = t - t0;
          items.forEach((it, i) =>
            each(it, Math.max(0, Math.min(1, (e - i * step) / dur))),
          );
          if (e < total) raf = requestAnimationFrame(frame);
          else done();
        };
        raf = requestAnimationFrame(frame);
      };

      const wave = () =>
        timeline(
          70,
          900,
          (it, k) => {
            it.blue.style.opacity = Math.sin(Math.PI * k);
          },
          () => {
            timer = setTimeout(wave, 2000);
          },
        );

      timeline(
        130,
        800,
        (it, k) => {
          it.ink.style.strokeDashoffset =
            D * (1 - easeInOut(Math.min(1, k / 0.7)));
          it.ink.style.fillOpacity = Math.max(0, (k - 0.5) / 0.5);
        },
        () => {
          timer = setTimeout(wave, 5000);
        },
      );
    };

    document.fonts.ready.then(start);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [text, translated]);

  useEffect(() => {
    const watch = new MutationObserver(() => setTranslated(isTranslated()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);

  // Hərf-hərf çəkilən SVG tərcümə olunmur, ona görə adi mətn göstərilir
  if (translated) return <h1 className="hello" key="plain">{text}</h1>;

  return (
    <h1 className="hello" key="drawn" ref={h1Ref}>
      <span className="sr-only">{text}</span>
      <svg ref={svgRef} aria-hidden="true" />
    </h1>
  );
}
function ContinueCarousel({ slides }) {
  const { t } = useT();
  // istifadəçi slaydı dəyişənə qədər sonuncu baxılan sahə göstərilir
  const [index, setIndex] = useState(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const viewport = useRef(null);
  const drag = useRef({
    id: null,
    x0: 0,
    y0: 0,
    t0: 0,
    active: false,
    moved: false,
  });

  const count = slides.length;
  const [lastField] = useState(() => readPlace().field);
  const idx = Math.min(
    index ?? Math.max(0, slides.findIndex((s) => s.key === lastField)),
    count - 1,
  );
  const go = (i) => setIndex(Math.max(0, Math.min(count - 1, i)));

  const onDown = (e) => {
    if (count < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: performance.now(),
      active: false,
      moved: false,
    };
  };

  const onMove = (e) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    const mx = e.clientX - d.x0;
    const my = e.clientY - d.y0;
    if (!d.active) {
      // kiçik tərpənmə klik sayılsın, şaquli hərəkət səhifəni sürüşdürsün
      if (Math.abs(mx) < 6 || Math.abs(mx) < Math.abs(my)) return;
      d.active = true;
      d.moved = true;
      viewport.current.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    const edge = (idx === 0 && mx > 0) || (idx === count - 1 && mx < 0);
    setDx(edge ? mx * 0.3 : mx); // kənarda rezin effekti
  };

  const finish = (e, cancelled) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    if (d.active) {
      const mx = e.clientX - d.x0;
      const dt = Math.max(1, performance.now() - d.t0);
      const w = viewport.current.clientWidth;
      const fast = Math.abs(mx) > 30 && Math.abs(mx) / dt > 0.5;
      if (!cancelled && (Math.abs(mx) > w * 0.2 || fast)) {
        go(idx + (mx < 0 ? 1 : -1));
      }
      setDragging(false);
      setDx(0);
    }
    d.id = null;
    d.active = false;
  };

  const onKey = (e) => {
    if (e.key === "ArrowLeft") go(idx - 1);
    if (e.key === "ArrowRight") go(idx + 1);
  };

  return (
    <div className="cont-carousel">
      <div
        className={"cont-viewport" + (dragging ? " dragging" : "")}
        ref={viewport}
        tabIndex={count > 1 ? 0 : undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onKeyDown={onKey}
        onClickCapture={(e) => {
          if (drag.current.moved) {
            e.preventDefault();
            e.stopPropagation();
            drag.current.moved = false;
          }
        }}
      >
        <div
          className="cont-track"
          style={{
            transform: `translateX(calc(${idx} * (-100% - var(--cont-gap)) + ${dx}px))`,
          }}
        >
          {slides.map((s, i) => (
            <section
              className={"cont" + (i === idx ? " active" : "")}
              key={s.key}
              onMouseMove={spot}
              onMouseLeave={spotOut}
              aria-hidden={i !== idx}
            >
              <small>{t("dashboard.continue_learning")}</small>
              <h2>{t(s.title)}</h2>
              <p>{t(s.sub)}</p>
              <div className="bar">
                <i style={{ width: `${s.pct}%` }} />
              </div>
              <button
                className="btn"
                type="button"
                disabled={s.disabled}
                onClick={s.onGo}
                tabIndex={i === idx ? 0 : -1}
              >
                {t(s.cta)}
              </button>
              <svg className="deco" viewBox="0 0 24 24">
                <path d="M5 19L19 5M9 5h10v10" />
              </svg>
            </section>
          ))}
        </div>
      </div>

      {count > 1 && (
        <div className="cont-nav">
          <button
            type="button"
            className="cont-arrow"
            onClick={() => go(idx - 1)}
            disabled={idx === 0}
            aria-label={t("dashboard.previous_roadmap")}
          >
            <svg viewBox="0 0 24 24">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <div className="cont-dots">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className={"cont-dot" + (i === idx ? " on" : "")}
                onClick={() => go(i)}
                aria-label={`Show ${s.name}`}
              />
            ))}
          </div>
          <button
            type="button"
            className="cont-arrow"
            onClick={() => go(idx + 1)}
            disabled={idx === count - 1}
            aria-label={t("dashboard.next_roadmap")}
          >
            <svg viewBox="0 0 24 24">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
function newsAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 3600e3) return Math.max(1, Math.round(diff / 60e3)) + " min";
  if (diff < 86400e3) return Math.round(diff / 3600e3) + " h";
  return Math.round(diff / 86400e3) + " d";
}

function NewsMeta({ n }) {
  const { t } = useT();
  return (
    <span className="news-meta">
      ▲ {n.score} · {n.comments} {t("comments")} · {newsAgo(n.published_at)}
    </span>
  );
}

function ItNews() {
  const { t } = useT();
  const [items, setItems] = useState(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let off = false;
    supabase
      .from("it_news")
      .select("id, source, title, url, summary, score, comments, published_at")
      .limit(60)
      .then(({ data }) => {
        if (off) return;
        // The two sources count popularity differently, so rank each against its own best story.
        const rows = data ?? [];
        const best = {};
        for (const r of rows) best[r.source] = Math.max(best[r.source] ?? 1, r.score);
        setItems(rows.slice().sort((a, b) => b.score / best[b.source] - a.score / best[a.source]));
      });
    return () => {
      off = true;
    };
  }, []);

  if (items === null || items.length === 0) return null;
  const [top, ...rest] = items;
  const side = rest.slice(0, 4);
  const more = rest.slice(4);

  return (
    <>
      <div className="news-head">
        <h3 className="sec">{t("IT news")}</h3>
        <span className="news-date">{new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
      </div>
      <div className="news-grid">
        <a className="news-top" href={top.url} target="_blank" rel="noopener noreferrer nofollow">
          <span className="news-num" aria-label={t("Most popular today")}>1</span>
          <b>{top.title}</b>
          {top.summary && <p>{top.summary}</p>}
          <NewsMeta n={top} />
          <span className="news-read">{t("Read story")} →</span>
        </a>
        <div className="news-side">
          {side.map((n, i) => (
            <a key={n.id} className="news-row" href={n.url} target="_blank" rel="noopener noreferrer nofollow">
              <em>{i + 2}</em>
              <span>
                <b>{n.title}</b>
                <NewsMeta n={n} />
              </span>
            </a>
          ))}
        </div>
      </div>
      {more.length > 0 && (
        <>
          {all && (
            <div className="news-more-grid">
              {more.map((n, i) => (
                <a key={n.id} className="news-row" href={n.url} target="_blank" rel="noopener noreferrer nofollow">
                  <em>{i + 6}</em>
                  <span>
                    <b>{n.title}</b>
                    <NewsMeta n={n} />
                  </span>
                </a>
              ))}
            </div>
          )}
          <button type="button" className="news-more" onClick={() => setAll((v) => !v)}>
            {all ? t("Show less") : t("Show all {n} stories", { n: items.length })} {all ? "" : "→"}
          </button>
        </>
      )}
    </>
  );
}

export default function DashboardPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [saving, setSaving] = useState(false);
  const [roadmaps, setRoadmaps] = useState([]);
  const [progress, setProgress] = useState({});
  const [streak, setStreak] = useState({ current: 0 });
  const [studySeconds, setStudySeconds] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [restore, setRestore] = useState(null);
  useEffect(() => {
    supabase.rpc("shop_state").then(({ data }) => setRestore(data?.restore ?? null));
  }, []);
  useEffect(() => {
    let off = false;
    const load = () =>
      supabase.rpc("my_study_seconds").then(({ data }) => {
        if (!off) setStudySeconds(Number(data) || 0);
      });
    load();
    window.addEventListener("devup:study", load);
    return () => {
      off = true;
      window.removeEventListener("devup:study", load);
    };
  }, []);
  const [mobilePick, setMobilePick] = useState(false);
  const [mobileTrack, setTrack] = useState(null);
  useEffect(() => {
    getMobileTrack().then(setTrack);
  }, []);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate("/login");
        return;
      }
      const u = data.session.user;
      const { data: p } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", u.id)
        .maybeSingle();
      setUser(u);
      setProfile(p);
    };
    load();
  }, [navigate]);

  useEffect(() => {
    if (!toDelete) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) setToDelete(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toDelete, saving]);
  useEffect(() => {
    if (!user) return;
    Promise.all([getMyRoadmaps(), getFullProgress(), getStreakInfo()]).then(
      ([r, p, s]) => {
        setRoadmaps(r);
        setProgress(p);
        setStreak(s);
        setLoaded(true);
      },
    );
  }, [user, profile]);

  if (!user)
    return (
      <Sidebar>
        <div className="dpage sk-stack">
          <Skeleton h={38} w="45%" />
          <Skeleton h={250} r={28} />
          <SkeletonList count={3} h={96} className="sk-row" />
          <Skeleton h={180} r={16} />
        </div>
      </Sidebar>
    );

  const fullName =
    profile?.full_name ??
    user.user_metadata?.full_name ??
    user.user_metadata?.name ??
    user.email.split("@")[0];
  const firstName = fullName.split(" ")[0];

  const myFieldNames = profile?.fields ?? [];
  const myFields = FIELDS.filter((f) => myFieldNames.includes(f.name));
  const otherFields = FIELDS.filter((f) => !myFieldNames.includes(f.name));
  const fStats = fieldStats(roadmaps, progress);

  const slides = myFields.length
    ? myFields.map((f) => {
        // Mobile-də iki yol var: irəli olanı götürürük
        const rm = roadmaps
          .filter((r) => r.field === f.name)
          .sort(
            (a, b) =>
              roadmapStats(b, progress).done - roadmapStats(a, progress).done,
          )[0];
        const pct = rm ? roadmapStats(rm, progress).percent : 0;
        const nxt = rm ? nextLesson(rm, progress) : null;
        return {
          key: f.name,
          name: f.name,
          title: t(
            pct > 0 ? "dashboard.continue_field" : "dashboard.start_field",
            { name: f.name },
          ),
          sub: `${f.name} · ${
            nxt
              ? nxt.title || nxt.name
              : rm
                ? t("dashboard.all_done")
                : t("dashboard.lesson_1")
          }`,
          pct,
          cta: t("dashboard.go_to_lessons"),
          disabled: false,
          onGo: () => navigate("/lessons", { state: { field: f.name, lessonId: nxt?.id } }),
        };
      })
    : [
        {
          key: "empty",
          name: "",
          title: t("dashboard.choose_first"),
          sub: t("dashboard.add_below"),
          pct: 0,
          cta: t("dashboard.choose_roadmap_cta"),
          disabled: true,
        },
      ];
  const stats = {
    lessons: roadmaps.reduce(
      (n, r) => n + lessonsOf(r).filter((l) => progress[l.id] === "completed").length,
      0,
    ),
    time: `${Math.floor(studySeconds / 3600)}h ${Math.floor((studySeconds % 3600) / 60)}m`,
    streak: streak.current,
  };

  const statusOf = (p) =>
    p >= 100 ? "Completed" : p > 0 ? "In progress" : "Not started";

  const saveFields = async (fields) => {
    const { error: saveError } = await supabase
      .from("profiles")
      .upsert({ id: user.id, fields });
    if (saveError) {
      setError(saveError.message);
      return false;
    }
    setProfile((prev) => ({ ...(prev ?? {}), id: user.id, fields }));
    return true;
  };

  const addField = async (name) => {
    setError("");
    await saveFields([...myFieldNames, name]);
  };

  const removeField = async () => {
    setError("");
    setSaving(true);
    await saveFields(myFieldNames.filter((n) => n !== toDelete));
    setSaving(false);
    setToDelete(null);
  };

  return (
    <Sidebar>
      <div className="dpage">
        <div className="dash-head">
          <HelloTitle text={`${t("Welcome back,")} ${firstName}`} />
          <button type="button" className="tour-open" onClick={startTour}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.2M12 17h.01" />
            </svg>
            {t("How it works")}
          </button>
        </div>
        <NotificationBell />
        <div className="chips">
          <span className="chip">
            {t("Daily goal:")} <b>{profile?.daily_time ?? t("Not set")}</b>
          </span>
        </div>

        {error && <p className="form-error">{t(error)}</p>}

        <Wrapped variant="banner" />

        <ContinueCarousel slides={slides} />

        {restore?.days > 0 && restore.days <= restore.left && (
          <button type="button" className="restore-banner" onClick={() => navigate("/shop")}>
            <b>{t("Your streak has a gap.")}</b> {t(restore.cost === 0 ? "Restore it for free in the Shop." : `Restore it for ${restore.cost} coins in the Shop.`)}
          </button>
        )}

        <div className="stats">
          <div className="stat" onMouseMove={spot}>
            <span>{t("dashboard.lessons_completed")}</span>
            <b>
              {loaded ? <CountUp value={stats.lessons} /> : <Skeleton h={24} w={48} className="sk-inline" />}
            </b>
          </div>
          <div className="stat" onMouseMove={spot}>
            <span>{t("dashboard.learning_time")}</span>
            <b translate="no" key={stats.time}>{loaded ? stats.time : <Skeleton h={24} w={80} className="sk-inline" />}</b>
          </div>
          <div className="stat" onMouseMove={spot}>
            <span>{t("dashboard.day_streak")}</span>
            <b>
              <svg className={"stat-flame" + (stats.streak > 0 ? " is-lit" : "")} viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
              </svg>
              <span translate="no">{loaded ? stats.streak : "…"}</span>{" "}
              <span key={stats.streak === 1 ? "day" : "days"}>{stats.streak === 1 ? "day" : "days"}</span>
            </b>
            {(streak.rest_today || streak.rest_used) && (
              <small className="stat-note">{t(streak.rest_today ? "Rest day today" : "Rest day used")}</small>
            )}
          </div>
        </div>

        <StudyGoal userId={user.id} roadmaps={roadmaps} progress={progress} />

        <DailyCard />

        <h3 className="sec">{t("dashboard.your_roadmaps")}</h3>
        {myFields.length > 0 ? (
          <div className="grid">
            {myFields.map((f) => {
              const pct = fStats[f.name]?.percent ?? 0;
              return (
                <div className="card" key={f.name} onMouseMove={spot}>
                  <button
                    className="del"
                    type="button"
                    aria-label={`Remove ${f.name} roadmap`}
                    onClick={() => setToDelete(f.name)}
                  >
                    <Icon>
                      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
                    </Icon>
                  </button>
                  <div className="top">
                    <div className="ic">
                      <Icon>{t(f.icon)}</Icon>
                    </div>
                    <div>
                      <b>{t(f.name)}</b>
                      <span className="m">{statusOf(pct)}</span>
                    </div>
                  </div>
                  <div className="row">
                    {t("Progress")}
                    <em>{t(pct)}%</em>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <b>{t("dashboard.you_have_not_chosen_any")}</b>
            <span>{t("dashboard.pick_a_field_below_to")}</span>
          </div>
        )}

        {otherFields.length > 0 && (
          <>
            <h3 className="sec">{t("dashboard.explore_other_fields")}</h3>
            <div className="list">
              {otherFields.map((f) => (
                <div className="item" key={f.name} onMouseMove={spot}>
                  <div className="ic">
                    <Icon>{t(f.icon)}</Icon>
                  </div>
                  <div className="txt">
                    <b>{t(f.name)}</b>
                    <span>{t(f.desc)}</span>
                  </div>
                  <button
                    className="add"
                    type="button"
                    onClick={() =>
                      f.name === "Mobile"
                        ? setMobilePick(true)
                        : addField(f.name)
                    }
                  >
                    {t("dashboard.add_roadmap")}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {profile?.show_it_news !== false && <ItNews />}

        {toDelete && (
          <div
            className="modal-bg"
            onClick={() => !saving && setToDelete(null)}
          >
            <div
              className="modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="del-title"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="del-title">{t("dashboard.remove_roadmap")}</h2>
              <p>
                {t("Are you sure you want to remove")} <b>{t(toDelete)}</b>{" "}
                {t("from your roadmaps? You can add it again later.")}
              </p>
              <div className="actions">
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => setToDelete(null)}
                  disabled={saving}
                >
                  {t("dashboard.cancel")}
                </button>
                <button
                  className="btn danger"
                  type="button"
                  onClick={removeField}
                  disabled={saving}
                >
                  {saving ? t("Removing...") : t("Yes, remove")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <MobilePicker
        open={mobilePick}
        current={mobileTrack}
        onClose={() => setMobilePick(false)}
        onPick={async (track) => {
          await setMobileTrack(track);
          setTrack(track);
          if (!myFields.some((x) => x.name === "Mobile"))
            await addField("Mobile");
          setMobilePick(false);
        }}
      />
      <GuidedTour auto={false} />
    </Sidebar>
  );
}

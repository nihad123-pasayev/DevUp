import "./EntryPage.css";
import { Link } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { supabase } from "../supabaseclient.js";
import logo from "/photos/logo.png";
import { DOWNLOAD_URL, canDownload } from "../desktop.js";
import EntryFooter from "./EntryFooter";
import { useT } from "../i18n/useT";

function BrandText() {
  return (
    <span>
      Dev
      <b>
        <svg
          viewBox="0 -20 68 120"
          aria-hidden="true"
          style={{
            height: "1.2em",
            verticalAlign: "0",
            margin: "0 0.02em 0 0.03em",
            overflow: "visible",
          }}
        >
          <path
            d="M10 28V70.5A21 21 0 0 0 52 70.5V10"
            fill="none"
            stroke="currentColor"
            strokeWidth="19"
          />
          <path d="M30 12L52 -16L74 12Z" fill="currentColor" />
        </svg>
        p
      </b>
    </span>
  );
}

const HERO_WORDS = [
  { word: "Web", cmd: "web" },
  { word: "Backend", cmd: "backend" },
  { word: "Mobile", cmd: "mobile" },
  { word: "Security", cmd: "cybersecurity" },
  { word: "Data", cmd: "data" },
  { word: "AI", cmd: "ai" },
  { word: "DevOps", cmd: "devops" },
];

const TERM_LINES = [
  "✓ Roadmap loaded",
  "✓ Lessons · quizzes · projects",
  "✓ Final exam + certificate",
];

const prefersReduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function CodeRain() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const zone = canvas.parentElement;
    const ctx = canvas.getContext("2d");
    const SYMBOLS = "0101010101{}</>;=()[]#$&|";
    const rnd = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
    const between = (a, b) => a + Math.random() * (b - a);
    const reduce = prefersReduced();
    const FONT = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    const BLUE = "#2f78ff";
    const TEAL = "#4df0e0";
    const HEAD = "#d9fffb";

    // iki hərəkətli qat: arxa (xırda, yavaş), ön (iri, parlaq başlı)
    const LAYERS = [
      {
        size: 12,
        gap: 17,
        speed: [3, 5],
        len: [14, 30],
        alpha: 0.5,
        glow: false,
      },
      {
        size: 16,
        gap: 28,
        speed: [5, 8.5],
        len: [10, 22],
        alpha: 0.95,
        glow: true,
      },
    ];

    // başın ətrafındakı parıltı (bir dəfə çəkilir, hər kadrda kopyalanır)
    const glow = document.createElement("canvas");
    glow.width = glow.height = 64;
    {
      const g = glow.getContext("2d");
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(100,255,235,0.6)");
      gr.addColorStop(0.35, "rgba(40,200,230,0.22)");
      gr.addColorStop(1, "rgba(0,150,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }

    // hərəkətsiz solğun fon sütunları (bir dəfə çəkilir)
    const backdrop = document.createElement("canvas");

    let w = 0;
    let h = 0;
    let streams = [];
    let raf = 0;
    let last = 0;
    let visible = true;

    const respawn = (s, first) => {
      s.speed = between(s.L.speed[0], s.L.speed[1]);
      s.len = Math.round(between(s.L.len[0], s.L.len[1]));
      s.pos = first ? between(-s.len, s.rows + s.len) : -between(2, 40); // yuxarıdan, müxtəlif gecikmələrlə
    };

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = zone.clientWidth;
      h = zone.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      streams = [];
      LAYERS.forEach((L) => {
        const rows = Math.ceil(h / L.size) + 1;
        const count = Math.ceil(w / L.gap);
        for (let i = 0; i < count; i++) {
          const s = {
            L,
            rows,
            x: i * L.gap + between(0, 4),
            chars: Array.from({ length: rows + 2 }, rnd),
          };
          respawn(s, true);
          streams.push(s);
        }
      });

      backdrop.width = w * dpr;
      backdrop.height = h * dpr;
      const b = backdrop.getContext("2d");
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.font = `12px ${FONT}`;
      b.textBaseline = "top";
      b.fillStyle = BLUE;
      for (let x = 2; x < w; x += 14) {
        b.globalAlpha = between(0.05, 0.16);
        for (let y = 0; y < h; y += 12) {
          if (Math.random() < 0.8) b.fillText(rnd(), x, y);
        }
      }
    };

    const draw = (dt) => {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(backdrop, 0, 0, w, h);
      ctx.textBaseline = "top";

      // 1) izlər
      let cur = null;
      for (const s of streams) {
        if (!reduce) {
          s.pos += s.speed * dt;
          if (s.pos - s.len > s.rows + 1) respawn(s, false);
          if (Math.random() < 0.6 * dt) {
            s.chars[Math.floor(Math.random() * s.chars.length)] = rnd();
          }
        }
        const { L } = s;
        if (L !== cur) {
          cur = L;
          ctx.font = `${L.size}px ${FONT}`;
        }
        const top = Math.max(0, Math.floor(s.pos - s.len));
        const bot = Math.min(s.rows, Math.ceil(s.pos));
        for (let r = top; r <= bot; r++) {
          const d = s.pos - r;
          const a = d < 0 ? 1 + d : Math.pow(1 - d / s.len, 1.6);
          if (a <= 0.02) continue;
          ctx.globalAlpha = a * L.alpha;
          ctx.fillStyle = d < 3 ? TEAL : BLUE;
          ctx.fillText(s.chars[r], s.x, r * L.size);
        }
      }

      // 2) parlaq başlar və parıltı
      cur = null;
      for (const s of streams) {
        const { L } = s;
        const r = Math.floor(s.pos);
        if (r < 0 || r > s.rows) continue;
        if (L !== cur) {
          cur = L;
          ctx.font = `${L.size}px ${FONT}`;
        }
        if (L.glow) {
          const gs = L.size * 3.4;
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(
            glow,
            s.x + L.size * 0.3 - gs / 2,
            s.pos * L.size + L.size / 2 - gs / 2,
            gs,
            gs,
          );
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.globalAlpha = L.alpha;
        ctx.fillStyle = HEAD;
        ctx.fillText(s.chars[r], s.x, r * L.size);
      }
      ctx.globalAlpha = 1;
    };

    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (!visible) {
        last = t;
        return;
      }
      const dt = (t - last) / 1000;
      if (dt < 0.025) return;
      last = t;
      draw(Math.min(dt, 0.08));
    };

    build();
    if (reduce) draw(0);
    else raf = requestAnimationFrame(tick);

    // yalnız həqiqi ölçü dəyişəndə sıfırla (terminal yazılanda yox)
    const ro = new ResizeObserver(() => {
      const nw = zone.clientWidth;
      const nh = zone.clientHeight;
      if (nw === w && Math.abs(nh - h) < 24) return;
      build();
      if (reduce) draw(0);
    });
    ro.observe(zone);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(zone);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas className="code-rain" ref={ref} aria-hidden="true" />;
}
function HeroTerminal({ cmd }) {
  const { t } = useT();
  const full = `devup start ${cmd}`;
  const [typed, setTyped] = useState(() =>
    prefersReduced() ? full.length : 0,
  );
  const [shown, setShown] = useState(() =>
    prefersReduced() ? TERM_LINES.length : 0,
  );

  useEffect(() => {
    if (prefersReduced()) return;
    const timers = [];
    let i = 0;
    const type = setInterval(() => {
      i++;
      setTyped(i);
      if (i >= full.length) {
        clearInterval(type);
        TERM_LINES.forEach((_, k) =>
          timers.push(setTimeout(() => setShown(k + 1), 350 * (k + 1))),
        );
      }
    }, 45);
    return () => {
      clearInterval(type);
      timers.forEach(clearTimeout);
    };
  }, [full]);

  return (
    <div className="term" aria-hidden="true">
      <div className="term-bar">
        <span className="dot" />
        <span className="dot" />
        <span className="dot" />
        <span className="term-title">{t("entry.devup_terminal")}</span>
      </div>
      <div className="term-body">
        <div className="term-line">
          <span className="term-prompt">$</span>
          {full.slice(0, typed)}
          {shown === 0 && <span className="term-cursor" />}
        </div>
        {TERM_LINES.slice(0, shown).map((l) => (
          <div className="term-line term-out" key={l}>
            {t(l)}
          </div>
        ))}
        {shown >= TERM_LINES.length && (
          <div className="term-line">
            <span className="term-prompt">$</span>
            <span className="term-cursor" />
          </div>
        )}
      </div>
    </div>
  );
}
const TECH = [
  "HTML",
  "CSS",
  "JavaScript",
  "TypeScript",
  "React",
  "Next.js",
  "Git",
  "Node.js",
  "Redis",
  "Supabase",
  "React Native",
  "Flutter",
  "AWS",
  "Docker",
  "SQL",
  "Python",
];
const FIELD_LIST = [
  {
    id: "frontend",
    name: "Web",
    desc: "HTML, CSS, JavaScript, React. Build what users see.",
    img: "/photos/fields/frontend.jpg",
  },
  {
    id: "backend",
    name: "Backend",
    desc: "Servers, databases, APIs. Build what makes apps work.",
    img: "/photos/fields/backend.jpg",
  },
  {
    id: "mobile",
    name: "Mobile",
    desc: "Build apps for iOS and Android.",
    img: "/photos/fields/mobile.jpg",
  },
  {
    id: "cybersecurity",
    name: "Cybersecurity",
    desc: "Networking basics, help desk, and how to defend systems.",
    img: "/photos/fields/cybersecurity.jpg",
  },
  {
    id: "data",
    name: "Data",
    desc: "Collect, analyze and visualize data to turn it into useful insights.",
    img: "/photos/fields/data.jpg",
  },
  {
    id: "ai",
    name: "Artificial Intelligence",
    desc: "Learn how machine learning and AI models work and build intelligent applications.",
    img: "/photos/fields/ai.jpg",
  },
  {
    id: "devops",
    name: "DevOps & Cloud",
    desc: "Deploy, automate, and run software in the cloud.",
    img: "/photos/fields/devops.jpg",
  },
];

const FIELD_COLUMN = "field"; // roadmaps cədvəlində field-i saxlayan sütun
const ord = (x) => x.position ?? x.order_index ?? x.sort_order ?? x.id;

function EntryPage() {
  const { t } = useT();
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const [wordIdx, setWordIdx] = useState(0);
  const [dark, setDark] = useState(() => prefersReduced());
  const zoneRef = useRef(null);

  useEffect(() => {
    const zone = zoneRef.current;
    const nav = zone?.querySelector(".site-head"); // the white area
    if (!zone || !nav) return;
    const set = () =>
      zone.style.setProperty("--nav-h", nav.offsetHeight + "px");
    set();
    const ro = new ResizeObserver(set);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (prefersReduced()) return;
    const id = setTimeout(() => setDark(true), 250);
    return () => clearTimeout(id);
  }, []);
  const heroWord = HERO_WORDS[wordIdx];

  const [openField, setOpenField] = useState(null);
  const [roadmapData, setRoadmapData] = useState({});
  const [loadingField, setLoadingField] = useState(null);
  const [openStages, setOpenStages] = useState({});
  const [activePath, setActivePath] = useState({});

  useEffect(() => {
    if (prefersReduced()) return;
    const id = setInterval(
      () => setWordIdx((i) => (i + 1) % HERO_WORDS.length),
      4200,
    );
    return () => clearInterval(id);
  }, []);

  const openRoadmap = async (fieldId) => {
    setOpenField(fieldId);
    if (roadmapData[fieldId]) return;

    setLoadingField(fieldId);
    const { data, error } = await supabase
      .from("roadmaps")
      .select("*, stages(*, lessons(*))")
      .eq(FIELD_COLUMN, FIELD_LIST.find((x) => x.id === fieldId).name);

    if (error) console.error(t("Roadmap error:"), error);

    const list = (data || []).map((r) => ({
      ...r,
      stages: (r.stages || [])
        .sort((a, b) => ord(a) - ord(b))
        .map((s) => ({
          ...s,
          lessons: (s.lessons || []).sort((a, b) => ord(a) - ord(b)),
        })),
    }));

    setRoadmapData((prev) => ({
      ...prev,
      [fieldId]: { list, error: error?.message || null },
    }));
    setLoadingField(null);
  };

  const closeRoadmap = () => setOpenField(null);

  const toggleStage = (stageId) =>
    setOpenStages((prev) => ({ ...prev, [stageId]: !prev[stageId] }));

  useEffect(() => {
    if (!openField) return;
    const onKey = (e) => e.key === "Escape" && setOpenField(null);
    window.addEventListener("keydown", onKey);

    // Səhifəni dondur, amma scroll yerini saxla (başa qayıtmasın)
    const y = window.scrollY;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    const b = document.body.style;
    const prev = { position: b.position, top: b.top, width: b.width, paddingRight: b.paddingRight };
    b.position = "fixed";
    b.top = `-${y}px`;
    b.width = "100%";
    if (gap > 0) b.paddingRight = `${gap}px`;

    return () => {
      window.removeEventListener("keydown", onKey);
      b.position = prev.position;
      b.top = prev.top;
      b.width = prev.width;
      b.paddingRight = prev.paddingRight;
      window.scrollTo({ top: y, left: 0, behavior: "instant" });
    };
  }, [openField]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      },
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    // yalnız bu cihazdan çıx; "hər yerdən çıx" Settings-dədir
    await supabase.auth.signOut({ scope: "local" });
    localStorage.removeItem("lp-quiz-passed");
    localStorage.removeItem("lp-owner");
    setConfirmLogout(false);
  };

  useEffect(() => {
    if (!confirmLogout) return;
    const onKey = (e) => e.key === "Escape" && setConfirmLogout(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmLogout]);

  useEffect(() => {
    const items = document.querySelectorAll(".field-item, .reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("in-view"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in-view");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.25 },
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div>
      <div ref={zoneRef} className={"hero-zone" + (dark ? " dark" : "")}>
        <CodeRain />
        <div className="wrap">
          <div className="site-head">
            <nav>
              <a className="brand" href="#">
                <img src={logo} alt="" />
                <BrandText />
              </a>
              <div className="links">
                <a href="#fields">{t("entry.fields")}</a>
                <a href="#how">{t("entry.how_it_works")}</a>
                <a href="#about">{t("entry.about")}</a>
              </div>
              <div className="nav-cta">
                {!checking &&
                  (user ? (
                    <button
                      className="btn ghost"
                      type="button"
                      onClick={() => setConfirmLogout(true)}
                    >{t("entry.log_out")}</button>
                  ) : (
                    <Link className="animated-button" to="/login">
                      <svg
                        viewBox="0 0 24 24"
                        className="arr-2"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path d="M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z"></path>
                      </svg>
                      <span className="text">{t("entry.log_in")}</span>
                      <span className="circle"></span>
                      <svg
                        viewBox="0 0 24 24"
                        className="arr-1"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path d="M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z"></path>
                      </svg>
                    </Link>
                  ))}
                <Link
                  className="cssbuttons-io"
                  to={user ? "/dashboard" : "/login"}
                >
                  <span>
                    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path d="M0 0h24v24H0z" fill="none"></path>
                      <path
                        d="M24 12l-5.657 5.657-1.414-1.414L21.172 12l-4.243-4.243 1.414-1.414L24 12zM2.828 12l4.243 4.243-1.414 1.414L0 12l5.657-5.657L7.07 7.757 2.828 12zm6.96 9H7.66l6.552-18h2.128L9.788 21z"
                        fill="currentColor"
                      ></path>
                    </svg>{t("entry.get_started")}</span>
                </Link>
              </div>
            </nav>
            {canDownload && (
              <div className="dl-strip">
                <p>{t("Download desktop app")}</p>
                <a href={DOWNLOAD_URL}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3v12M7 11l5 5 5-5M5 21h14" />
                  </svg>
                  {t("Download")}
                </a>
              </div>
            )}
          </div>

          <header className="hero">
            <div>
              <h1>
                <span className="h1-top">
                  {t("hero.before") && <><span>{t("hero.before")}</span>{" "}</>}
                  <span>
                    <span className="h1-word" key={heroWord.word}>
                      {t(heroWord.word)}
                    </span>
                  </span>
                </span>{" "}
                <span>{t("hero.after")}</span>
              </h1>
              <p>{t("entry.devup_gives_you_a_clear")}</p>
              <div className="actions">
                <Link className="hover-btn" to={user ? "/dashboard" : "/login"}>
                  <span className="text">{t("entry.start_learning")}</span>
                </Link>
                <a className="btn" href="#fields">{t("entry.browse_fields")}</a>
              </div>
            </div>

            <div className="hero-side">
              <HeroTerminal key={heroWord.cmd} cmd={heroWord.cmd} />
              <div
                className="tiles"
                aria-label={t("entry.it_fields_you_can_learn")}
              >
                <a href="#frontend" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
                    </svg>
                  </i>{t("entry.web")}</a>
                <a href="#backend" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="4" width="18" height="6" rx="1.5" />
                      <rect x="3" y="14" width="18" height="6" rx="1.5" />
                      <path d="M7 7h.01M7 17h.01" />
                    </svg>
                  </i>{t("entry.backend")}</a>
                <a href="#mobile" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <rect x="7" y="2" width="10" height="20" rx="2" />
                      <path d="M11 18h2" />
                    </svg>
                  </i>{t("entry.mobile")}</a>
                <a href="#cybersecurity" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                    </svg>
                  </i>{t("entry.cybersecurity")}</a>
                <a href="#data" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <ellipse cx="12" cy="5" rx="8" ry="3" />
                      <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
                      <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
                    </svg>
                  </i>{t("entry.data")}</a>
                <a href="#ai" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <rect x="7" y="7" width="10" height="10" rx="2" />
                      <path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" />
                      <path d="M12 9.5l.9 1.6 1.6.9-1.6.9-.9 1.6-.9-1.6-1.6-.9 1.6-.9z" />
                    </svg>
                  </i>{t("entry.artificial_intelligence")}</a>
                <a href="#devops" className="tile">
                  <i>
                    <svg viewBox="0 0 24 24">
                      <path d="M7 18a4 4 0 010-8 5 5 0 019.5-1A4.5 4.5 0 0117 18z" />
                    </svg>
                  </i>{t("entry.devops_cloud")}</a>
              </div>
            </div>
          </header>
        </div>
      </div>

      <section id="fields">
        <div className="wrap">
          <h2>{t("entry.pick_a_field_follow_the")}</h2>
          <p className="sub">{t("entry.every_field_starts_at_zero")}</p>
          <div className="fields-list">
            {FIELD_LIST.map((f, i) => (
              <article
                id={f.id}
                className={"field-item" + (i % 2 === 1 ? " reverse" : "")}
                key={f.name}
              >
                <div className="field-img">
                  <img src={f.img} alt={`${f.name} roadmap illustration`} />
                </div>
                <div className="field-text">
                  <span className="field-num">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3>{t(f.name)}</h3>
                  <p>{t(f.desc)}</p>
                  <button
                    type="button"
                    className="field-link"
                    onClick={() => openRoadmap(f.id)}
                  >{t("entry.view_roadmap")}<svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="how" id="how">
        <div className="wrap">
          <h2>{t("entry.how_devup_works")}</h2>
          <p className="sub">{t("entry.three_steps_repeated_until_you")}</p>
          <ol>
            <li className="reveal" style={{ "--d": "0s" }}>
              <b>{t("entry.choose_a_field")}</b>
              <span>{t("entry.select_the_area_you_want")}</span>
            </li>
            <li className="reveal" style={{ "--d": "0.12s" }}>
              <b>{t("entry.practice_and_level_up")}</b>
              <span>{t("entry.do_exercises_and_track_your")}</span>
            </li>
            <li className="reveal" style={{ "--d": "0.24s" }}>
              <b>{t("entry.complete_lessons_and_get_a")}</b>
              <span>{t("entry.complete_short_lessons_in_the")}</span>
            </li>
          </ol>
        </div>
      </section>

      <section className="marquee" aria-label={t("entry.technologies_you_will_learn")}>
        <p className="marquee-label">{t("entry.technologies_you_will_learn")}</p>
        <div className="marquee-track">
          <div className="marquee-row">
            {[...TECH, ...TECH].map((tx, i) => (
              <span
                className="tech-pill"
                key={i}
                aria-hidden={i >= TECH.length}
              >
                {t(tx)}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="cta" id="about">
        <div className="wrap reveal">
          <h2>{t("entry.ready_to_level_up")}</h2>
          <p>{t("entry.create_a_free_account_and")}</p>
          <a className="btn primary" href="#">{t("entry.get_started")}</a>
        </div>
      </section>

      <EntryFooter brand={<BrandText />} />

      <div
        className={"rm-overlay" + (openField ? " open" : "")}
        onClick={closeRoadmap}
      >
        <aside
          className="rm-drawer"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
        >
          {(() => {
            const f = FIELD_LIST.find((x) => x.id === openField);
            const info = openField ? roadmapData[openField] : null;
            const list = info?.list || [];
            const current = list[activePath[openField] || 0];

            return (
              <>
                <div className="rm-top">
                  <h3>{f ? `${f.name} roadmap` : ""}</h3>
                  <button
                    type="button"
                    className="rm-close"
                    onClick={closeRoadmap}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>

                <div className="rm-body">
                  {loadingField === openField && (
                    <p className="rm-msg">{t("entry.loading_roadmap")}</p>
                  )}
                  {info?.error && (
                    <p className="rm-msg">{t("entry.could_not_load_the_roadmap")}</p>
                  )}
                  {info && !info.error && list.length === 0 && (
                    <p className="rm-msg">{t("entry.no_roadmap_found_for_this")}</p>
                  )}

                  {list.length > 1 && (
                    <div className="rm-tabs">
                      {list.map((r, idx) => (
                        <button
                          key={r.id}
                          type="button"
                          className={
                            (activePath[openField] || 0) === idx ? "on" : ""
                          }
                          onClick={() =>
                            setActivePath((prev) => ({
                              ...prev,
                              [openField]: idx,
                            }))
                          }
                        >
                          {r.title || r.name}
                        </button>
                      ))}
                    </div>
                  )}

                  {current && (
                    <ul className="rm-stages">
                      {current.stages.map((s, si) => {
                        const open = !!openStages[s.id];
                        return (
                          <li
                            key={s.id}
                            className={"rm-stage" + (open ? " open" : "")}
                          >
                            <button
                              type="button"
                              className="rm-head"
                              aria-expanded={open}
                              onClick={() => toggleStage(s.id)}
                            >
                              <svg
                                className="rm-chev"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <path d="M9 6l6 6-6 6" />
                              </svg>
                              <span className="rm-no">{si + 1}</span>
                              <span className="rm-title">
                                {s.title || s.name}
                              </span>
                              <span className="rm-count">
                                {s.lessons.length}
                              </span>
                            </button>
                            <div className="rm-sub">
                              <ul>
                                {s.lessons.map((l) => (
                                  <li key={l.id}>
                                    <i className="rm-dot" />
                                    <span className="rm-ltitle">
                                      {l.title || l.name}
                                    </span>
                                    {l.type && (
                                      <em
                                        className={
                                          "rm-tag tag-" +
                                          String(l.type)
                                            .toLowerCase()
                                            .replace(/\s+/g, "-")
                                        }
                                      >
                                        {t(l.type)}
                                      </em>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            );
          })()}
        </aside>
      </div>

      {confirmLogout && (
        <div className="lo-bg" onClick={() => setConfirmLogout(false)}>
          <div
            className="lo-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lo-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="lo-title">{t("entry.log_out_2")}</h2>
            <p>{t("entry.are_you_sure_you_want")}</p>
            <div className="lo-actions">
              <button type="button" onClick={() => setConfirmLogout(false)}>{t("entry.cancel")}</button>
              <button className="lo-yes" type="button" onClick={handleLogout}>{t("entry.yes_log_out")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EntryPage;
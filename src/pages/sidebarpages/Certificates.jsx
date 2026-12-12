import "@fontsource/fraunces/400.css";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/400-italic.css";
import "./Certificates.css";
import { useEffect, useId, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import Sidebar from "../Sidebar";
import { supabase } from "/src/supabaseclient.js";
import { useT } from "../../i18n/useT";

const ORG = "DevUp";
const PAPER_W = 1000;
const PAPER_H = 707;

// Roadmap-in sertifikatda görünən adı
function displayName(rm) {
  const f = rm?.field || "";
  if (f === "Web") return "Web Development";
  if (f === "Backend") return "Backend Development";
  if (f === "Mobile")
    return rm?.track
      ? `Mobile Development (${rm.track})`
      : "Mobile Development";
  if (f === "Data") return "Data Analytics";
  if (f) return f;
  return (rm?.title || "DevUp").replace(/\s*Roadmap.*$/i, "");
}

const BLURB = {
  Web: "Demonstrated the skills required to build modern, responsive web applications from scratch.",
  Backend:
    "Demonstrated the skills required to design, build and deploy reliable backend services.",
  Mobile:
    "Demonstrated the skills required to build and publish cross-platform mobile applications.",
  Cybersecurity:
    "Demonstrated the skills required to find, analyze and defend against security threats.",
  Data: "Demonstrated the skills required to collect, clean, analyze and present data.",
  "Artificial Intelligence":
    "Demonstrated the skills required to build and apply machine learning and AI systems.",
  "DevOps & Cloud":
    "Demonstrated the skills required to build, ship and operate software in the cloud.",
};
// Sertifikatda görünən ümumi qruplar (stage adlarına görə)
const SKILL_GROUPS = {
  Backend: [
    [
      "JavaScript, TypeScript & Node.js",
      ["JavaScript Essentials", "Node.js", "TypeScript"],
    ],
    ["Express.js & REST APIs", ["Express.js & REST APIs"]],
    ["SQL, NoSQL & Caching", ["Databases & SQL", "NoSQL & Caching"]],
    [
      "Authentication, Security & Testing",
      ["Authentication & Security", "Testing"],
    ],
    [
      "Docker, Deployment & Cloud Services",
      [
        "Advanced Backend",
        "Backend-as-a-Service & Full-Stack Frameworks",
        "Docker & Deployment",
      ],
    ],
  ],
  Web: [
    ["HTML & CSS", ["HTML", "CSS"]],
    ["JavaScript & TypeScript", ["JavaScript", "TypeScript"]],
    ["React & Next.js", ["React", "Next.js"]],
    [
      "APIs, Git & Deployment",
      [
        "Working with APIs & Deployment",
        "Git & GitHub",
        "Web Fundamentals & Tools",
      ],
    ],
  ],
};

function groupSkills(field, titles) {
  const groups = SKILL_GROUPS[field];
  if (!groups) return titles;
  const out = groups
    .filter(([, members]) => members.some((t) => titles.includes(t)))
    .map(([label]) => label);
  return out.length ? out : titles;
}

const dateText = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/* Fərqlənmə möhürü: final imtahan və quizlər 90%+ */
function Seal({ label }) {
  const points = (n, r1, r2, turn = 0) =>
    Array.from({ length: n * 2 }, (_, i) => {
      const r = i % 2 ? r2 : r1;
      const a = (Math.PI * i) / n + turn;
      return `${(120 + r * Math.cos(a)).toFixed(1)},${(46 + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  return (
    <svg className="cf-seal" viewBox="0 0 240 144" role="img" aria-label={label}>
      <path d="M95 71L81 116L96 108L107 121L119 78Z" fill="#2f6cf0" />
      <path d="M145 71L159 116L144 108L133 121L121 78Z" fill="#1c4fc4" />
      <polygon points={points(28, 45, 41)} fill="#c9972f" />
      <circle cx="120" cy="46" r="36" fill="#f3d688" />
      <circle cx="120" cy="46" r="30.5" fill="#132039" stroke="#c9972f" strokeWidth="1.5" />
      <polygon points={points(5, 19, 8, -Math.PI / 2)} fill="#f3d688" />
      <text
        x="120"
        y="139"
        textAnchor="middle"
        fontSize="12.5"
        fontWeight="700"
        letterSpacing="2.5"
        fill="#9a7020"
      >
        {label.toUpperCase()}
      </text>
    </svg>
  );
}

/* ---------- Sertifikat kağızı (1000 x 707) ---------- */
function Paper({ name, program, blurb, issued, code, distinction }) {
  const { t } = useT();
  const uid = useId().replace(/:/g, "");
  const verifyUrl = `${window.location.origin}/verify/${code}`;
  return (
    <div className="cf-paper" style={{ width: PAPER_W, height: PAPER_H }}>
      {/* künc dalğaları */}
      <svg
        className="cf-waves"
        viewBox="0 0 1536 1024"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}a`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2f6cf0" stopOpacity=".30" />
            <stop offset="1" stopColor="#8fb4f7" stopOpacity=".10" />
          </linearGradient>
          <linearGradient id={`${uid}b`} x1="1" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#2f6cf0" stopOpacity=".38" />
            <stop offset="1" stopColor="#8fb4f7" stopOpacity=".08" />
          </linearGradient>
        </defs>
        <path
          d="M0 0H560C430 70 300 70 190 150C110 210 60 300 0 420Z"
          fill={`url(#${uid}a)`}
        />
        <path
          d="M0 0H330C240 60 160 90 100 160C50 220 20 290 0 340Z"
          fill="#2f6cf0"
          opacity=".16"
        />
        <path
          d="M1536 1024H950C1090 960 1220 950 1330 870C1420 800 1480 700 1536 560Z"
          fill={`url(#${uid}b)`}
        />
        <path
          d="M1536 1024H1200C1290 970 1370 940 1430 870C1490 800 1520 740 1536 680Z"
          fill="#2f6cf0"
          opacity=".16"
        />
        <path
          d="M1536 0H1300C1380 20 1460 60 1536 130Z"
          fill="#2f6cf0"
          opacity=".07"
        />
        <path
          d="M0 1024H260C170 1000 90 950 0 860Z"
          fill="#2f6cf0"
          opacity=".07"
        />
      </svg>

      {/* çərçivə */}
      <div className="cf-border" />
      <div className="cf-border cf-border-inner" />

      {/* solda: ikon + DevUp */}
      <div className="cf-brand">
        <svg
          className="cf-brand-icon"
          viewBox="0 0 244 248"
          aria-hidden="true"
        >
          <path
            d="M15 10 L11 14 L12 139 L114 85 L99 68 L101 62 L160 55 L173 55 L175 57 L167 130 L161 130 L143 113 L92 165 L92 238 L134 238 L153 235 L178 225 L197 212 L211 197 L225 172 L233 138 L233 110 L229 88 L217 60 L207 46 L184 26 L169 18 L139 10Z"
            fill="#132039"
          />
          <path
            d="M73 129 L11 161 L11 238 L72 238 L75 235 L75 131Z"
            fill="#0b72f5"
          />
        </svg>
        <span className="cf-brand-sep" />
        <svg
          className="cf-brand-logo"
          viewBox="0 0 514 242"
          role="img"
          aria-label={t("certificates.devup")}
        >
          <path
            d="M205 112L230 188L268 189L295 112L262 113L251 166L249 165L238 113ZM137 118L126 131L122 145L122 160L124 168L128 175L138 185L155 191L176 191L192 187L193 167L179 172L165 172L159 170L153 164L154 161L201 160L201 143L199 134L191 120L183 114L171 110L155 110L143 114ZM152 142L153 137L160 129L166 129L172 135L172 144L154 144ZM11 80L10 188L66 189L81 185L94 177L105 164L109 156L112 143L111 115L103 98L92 88L78 82L67 80ZM44 105L58 105L67 109L74 116L78 125L78 143L74 152L67 160L58 164L44 164L42 162L42 107Z"
            fill="#132039"
            fillRule="evenodd"
          />
          <path
            d="M487 112L481 110L466 110L460 112L451 120L449 119L448 112L416 113L417 225L449 224L450 181L456 187L464 191L477 191L489 185L499 173L503 162L504 153L503 134L498 122ZM457 133L465 134L470 139L472 145L472 154L470 161L462 168L456 168L453 166L448 157L449 141ZM383 10L380 11L349 51L366 52L368 54L368 143L366 151L360 158L352 161L342 160L335 154L332 149L331 78L302 78L302 145L304 157L308 166L317 177L326 184L339 189L360 189L374 183L385 174L390 167L395 155L396 54L398 52L415 51Z"
            fill="#0b72f5"
            fillRule="evenodd"
          />
        </svg>
      </div>

      {/* sağda: QR */}
      <div className="cf-qr">
        <div className="cf-qr-box">
          <QRCodeSVG
            value={verifyUrl}
            size={70}
            level="M"
            fgColor="#132039"
            bgColor="#ffffff"
          />
        </div>
        <div className="cf-qr-label">{t("certificates.scan_to_verify")}</div>
        <div className="cf-qr-id">{t("certificates.id_code", { code })}</div>
      </div>

      <div className="cf-kicker-row">
        <i />
        <span className="cf-kicker">{t("certificates.certificate_of_completion")}</span>
        <i />
      </div>

      <div className="cf-small">{t("certificates.this_is_proudly_presented_to")}</div>
      <div className="cf-name">{t(name)}</div>
      <div className="cf-for">{t("certificates.for_completing")}</div>
      <div className="cf-program">{t(program)}</div>
      <div className="cf-blurb">{t(blurb)}</div>

      {distinction && <Seal label={t("certificates.with_distinction")} />}

      <div className="cf-foot">
        <div>
          <div className="cf-label">{t("certificates.issued")}</div>
          <div className="cf-date">{t(issued)}</div>
        </div>
        <div className="cf-sign">
          <div className="cf-sign-script">{t("certificates.devup_academy")}</div>
          <div className="cf-sign-line" />
          <div className="cf-label">{t("certificates.authorized_signature")}</div>
        </div>
      </div>
    </div>
  );
}

/* Kağızı konteynerin enine görə kiçildir */
function Scaled({ paperRef, children }) {
  const box = useRef(null);
  const [scale, setScale] = useState(0.6);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / PAPER_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="cf-frame" style={{ height: PAPER_H * scale }}>
      <div className="cf-scale" style={{ transform: `scale(${scale})` }}>
        <div ref={paperRef}>{children}</div>
      </div>
    </div>
  );
}

function EarnedCard({ cert, name }) {
  const { t } = useT();
  const paperRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const shownName = cert.recipient_name || name;
  const rm = cert.roadmap;
  const program = displayName(rm);
  const issued = dateText(cert.issued_at);
  const supportLink =
    "https://mail.google.com/mail/?" +
    new URLSearchParams({
      view: "cm",
      fs: "1",
      to: "devup.support.az@gmail.com",
      su: `Certificate name correction - ${program}`,
      body: `Hello DevUp team,\n\nThe name on my "${program}" certificate is wrong.\n\nCurrent name: ${shownName}\nCorrect name: \n\nThank you.`,
    }).toString();
  const paper = (
    <Paper
      name={shownName}
      program={program}
      blurb={
        BLURB[rm?.field] ||
        t("certificates.default_blurb")
      }
      issued={issued}
      code={cert.code}
      distinction={cert.distinction}
    />
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function download() {
    const node = paperRef.current?.firstChild;
    if (!node) return;
    setBusy(true);
    setErr("");
    try {
      const [{ toPng }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);
      const png = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        width: PAPER_W,
        height: PAPER_H,
        style: { transform: "none" },
      });
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [PAPER_W, PAPER_H],
        compress: true,
      });
      pdf.addImage(png, "PNG", 0, 0, PAPER_W, PAPER_H);
      pdf.save(`DevUp - ${program} certificate.pdf`);
    } catch (e) {
      console.error(t("certificate pdf:"), e);
      setErr("Couldn't create the PDF. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function linkedin() {
    const d = new Date(cert.issued_at);
    const q = new URLSearchParams({
      startTask: "CERTIFICATION_NAME",
      name: `${program} Certificate`,
      organizationName: ORG,
      issueYear: String(d.getFullYear()),
      issueMonth: String(d.getMonth() + 1),
      certId: cert.code,
      certUrl: `${window.location.origin}/verify/${cert.code}`,
    });
    window.open(
      `https://www.linkedin.com/profile/add?${q.toString()}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <article className="certs-card certs-earned">
      <div className="certs-row">
        <span className="certs-badge">{t(rm?.field)}</span>
        <span className="certs-status is-earned">{t("certificates.earned")}</span>
      </div>
      <Scaled>{t(paper)}</Scaled>
      <div className="certs-row">
        <h3>{t(program)}</h3>
        <span className="certs-note">{t("certificates.issued_on", { date: issued })}</span>
      </div>
      <button
        type="button"
        className="certs-start"
        onClick={() => setOpen(true)}
      >{t("certificates.view_certificate")}</button>

      {open && (
        <div className="cf-overlay" onClick={() => setOpen(false)}>
          <div
            className="cf-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${program} certificate`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="cf-close"
              aria-label={t("certificates.close")}
              onClick={() => setOpen(false)}
            >{t("certificates.text")}</button>
            <Scaled paperRef={paperRef}>{t(paper)}</Scaled>
            <div className="cf-row">
              <div>
                <h2 className="cf-title">{t(program)}</h2>
                <p className="cf-meta">{t("certificates.issued_on", { date: issued })}</p>
              </div>
              <div className="cf-actions">
                <button
                  type="button"
                  className="cf-btn is-primary"
                  onClick={download}
                  disabled={busy}
                >
                  {busy ? t("Preparing PDF…") : t("Download PDF")}
                </button>
                <button type="button" className="cf-btn" onClick={linkedin}>{t("certificates.add_to_linkedin")}</button>
              </div>
            </div>
            <p className="cf-hint">
              {t("certificates.name_wrong")}{" "}
              <a href={supportLink} target="_blank" rel="noopener noreferrer">
                {t("certificates.contact_support")}
              </a>
              .
            </p>
            {err && (
              <p className="cf-error" role="alert">
                {t(err)}
              </p>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

const FIELDS = [
  "All fields",
  "Web",
  "Backend",
  "Mobile",
  "Cybersecurity",
  "Data",
  "Artificial Intelligence",
  "DevOps & Cloud",
];
const RANK = { earned: 0, progress: 1, new: 2 };
const TABS = [
  { id: "all", label: "All" },
  { id: "earned", label: "Earned" },
  { id: "progress", label: "In progress" },
  { id: "new", label: "Not started" },
];
const EMPTY = {
  earned: [
    "No certificates yet",
    "Pass a roadmap's Final Exam to earn your first certificate.",
  ],
  progress: [
    "Nothing in progress",
    "Start a lesson and your roadmap will show up here.",
  ],
  new: ["Everything started", "You've started every roadmap."],
  all: ["No roadmaps yet", "Roadmaps and certificates will appear here soon."],
};

export default function Certificates() {
  const { t } = useT();
  const [data, setData] = useState({
    loading: true,
    error: "",
    name: "",
    roadmaps: [],
    certs: [],
    prog: {},
    stages: [],
  });
  const [tab, setTab] = useState("all");
  const [field, setField] = useState("All fields");

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) {
        if (!off)
          setData((d) => ({
            ...d,
            loading: false,
            error: t("Sign in to see your certificates."),
          }));
        return;
      }
      const [rm, ct, pr, st, pg] = await Promise.all([
        supabase
          .from("roadmaps")
          .select("id, title, field, track")
          .order("field"),
        supabase
          .from("certificates")
          .select(
            "id, code, issued_at, roadmap_id, recipient_name, name_changes, name_set, distinction",
          )
          .eq("user_id", user.id),
        supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("stages")
          .select("roadmap_id, title, position, kind")
          .eq("kind", "learning")
          .order("position"),
        supabase.rpc("my_roadmap_progress"),
      ]);
      if (off) return;
      if (rm.error) console.error(t("roadmaps:"), rm.error.message);
      if (ct.error) console.error(t("certificates:"), ct.error.message);
      if (pg.error) console.error(t("progress:"), pg.error.message);
      const prog = {};
      (pg.data || []).forEach((r) => {
        prog[r.roadmap_id] = { total: r.total, done: r.done };
      });

      // Final Exam keçilib, amma sertifikat hələ yaranmayıbsa, yarat
      let certRows = ct.data || [];
      const missing = (rm.data || []).filter((r) => {
        const p = prog[r.id];
        return (
          p &&
          p.total > 0 &&
          p.done >= p.total &&
          !certRows.some((c) => c.roadmap_id === r.id)
        );
      });
      if (missing.length) {
        const ex = await supabase
          .from("lessons")
          .select("id, stage:stages(roadmap_id)")
          .eq("kind", "exam");
        const exams = (ex.data || []).map((x) => ({
          id: x.id,
          roadmapId: (Array.isArray(x.stage) ? x.stage[0] : x.stage)
            ?.roadmap_id,
        }));
        for (const r of missing) {
          const e = exams.find((x) => x.roadmapId === r.id);
          if (e)
            await supabase.functions
              .invoke("send-certificate-email", { body: { lessonId: e.id } })
              .catch(() => {});
        }
        const again = await supabase
          .from("certificates")
          .select(
            "id, code, issued_at, roadmap_id, recipient_name, name_changes, name_set, distinction",
          )
          .eq("user_id", user.id);
        if (!again.error) certRows = again.data || [];
        if (off) return;
      }
      const name =
        pr.data?.full_name ||
        user.user_metadata?.full_name ||
        (user.email || "").split("@")[0] ||
        "DevUp Learner";
      setData({
        loading: false,
        error: rm.error ? t("Couldn't load roadmaps.") : "",
        name,
        roadmaps: rm.data || [],
        certs: certRows,
        prog,
        stages: st.data || [],
      });
    })();
    return () => {
      off = true;
    };
  }, [t]);

  const { loading, error, name, roadmaps, certs, prog, stages } = data;

  const certByRoadmap = {};
  certs.forEach((c) => {
    certByRoadmap[c.roadmap_id] = c;
  });

  const items = roadmaps
    .map((rm) => {
      const cert = certByRoadmap[rm.id];
      const p = prog[rm.id] || { total: 0, done: 0 };
      const state = cert ? "earned" : p.done > 0 ? "progress" : "new";
      return { rm, cert, p, state };
    })
    .sort((a, b) => RANK[a.state] - RANK[b.state]);

  const counts = {
    all: items.length,
    earned: items.filter((i) => i.state === "earned").length,
    progress: items.filter((i) => i.state === "progress").length,
    new: items.filter((i) => i.state === "new").length,
  };

  const visible = items.filter(
    (i) =>
      (tab === "all" || i.state === tab) &&
      (field === "All fields" || i.rm.field === field),
  );

  return (
    <Sidebar>
      <div className="certs-page cf-page">
        <header className="cf-head">
          <h1>{t("certificates.certificates")}</h1>
          <p>{t("certificates.pass_a_roadmap_s_final")}</p>
        </header>

        <div className="certs-tabs" role="tablist">
          {TABS.map((tx) => (
            <button
              key={tx.id}
              type="button"
              role="tab"
              aria-selected={tab === tx.id}
              className={"certs-tab" + (tab === tx.id ? " is-active" : "")}
              onClick={() => setTab(tx.id)}
            >
              {t(tx.label)} <span className="certs-count">{counts[tx.id]}</span>
            </button>
          ))}
        </div>

        <div className="certs-fields">
          {FIELDS.map((f) => (
            <button
              key={f}
              type="button"
              className={"certs-field" + (field === f ? " is-active" : "")}
              onClick={() => setField(f)}
            >
              {t(f)}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="certs-empty">
            <p className="certs-empty-text">{t("certificates.loading")}</p>
          </div>
        ) : error ? (
          <div className="certs-empty">
            <p className="certs-empty-text" role="alert">
              {t(error)}
            </p>
          </div>
        ) : counts[tab] === 0 ? (
          <div className="certs-empty">
            <h2>{EMPTY[tab][0]}</h2>
            <p className="certs-empty-text">{EMPTY[tab][1]}</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="certs-empty">
            <h2>{t("certificates.no_results")}</h2>
            <p className="certs-empty-text">{t("certificates.try_a_different_field")}</p>
          </div>
        ) : (
          <div className="certs-grid">
            {visible.map(({ rm, cert, p, state }) => {
              if (state === "earned") {
                const titles = stages
                  .filter(
                    (s) =>
                      s.roadmap_id === rm.id &&
                      !/additional tools/i.test(s.title),
                  )
                  .map((s) => s.title);
                const skills = groupSkills(rm.field, titles);
                return (
                  <EarnedCard
                    key={rm.id}
                    cert={{ ...cert, roadmap: rm, skills }}
                    name={name}
                  />
                );
              }
              const percent = p.total
                ? Math.min(100, Math.round((p.done / p.total) * 100))
                : 0;
              return (
                <article className="certs-card" key={rm.id}>
                  <div className="certs-row">
                    <span className="certs-badge">{t(rm.field)}</span>
                    <span
                      className={
                        "certs-status" +
                        (state === "progress" ? " is-progress" : "")
                      }
                    >
                      {state === "progress" ? t("In progress") : t("Not started")}
                    </span>
                  </div>
                  <h3>{displayName(rm)}</h3>
                  <div className="certs-bar">
                    <div
                      className="certs-bar-fill"
                      style={{ width: percent + "%" }}
                    />
                  </div>
                  <p className="certs-note">
                    {t("certificates.progress_note", { done: p.done, total: p.total })}
                  </p>
                  <a className="certs-start" href="/lessons">
                    {state === "progress" ? t("common.continue") : t("certificates.start_roadmap")}
                  </a>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </Sidebar>
  );
}
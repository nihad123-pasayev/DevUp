import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../supabaseclient.js";
import "./Wrapped.css";

// Learner-type names live here, change them freely.
const TYPES = {
  night_shift: { name: "The Night Shift", line: (p) => `${p}% of your activity happened after 10 PM` },
  early_build: { name: "The Early Build", line: (p) => `${p}% of your activity started before 9 AM` },
  long_run: { name: "The Long Run", line: (p) => `Your longest streak reached ${p} days` },
  specialist: { name: "The Specialist", line: (p, f) => `${p}% of your lessons were in ${f}` },
  generalist: { name: "The Generalist", line: (p) => `You made real progress in ${p} different fields` },
  weekend_coder: { name: "Weekend Coder", line: (p) => `${p}% of your activity happened on weekends` },
  steady: { name: "The Steady Learner", line: (p) => `You showed up on ${p} different days` },
};

function buildSlides(d) {
  const s = [{ id: "intro" }];
  if (d.short) return [...s, { id: "greeting" }, { id: "summary" }];
  s.push({ id: "journey" }, { id: "lessons" });
  if (d.fields && d.fields.length) s.push({ id: "fields" });
  if (d.streak >= 2) s.push({ id: "streak" });
  if (d.latest) s.push({ id: "latest" });
  if (d.quiz_count > 0 || d.certificates > 0) s.push({ id: "results" });
  if (d.rank_total >= 20 && d.top_percent) s.push({ id: "rank" });
  s.push({ id: "type" }, { id: "greeting" }, { id: "summary" });
  return s;
}

function Wordmark() {
  return (
    <span className="wr-word">
      Dev<span>Up</span>
    </span>
  );
}

function Slide({ id, d }) {
  const type = TYPES[d.type && d.type.key] || TYPES.steady;
  switch (id) {
    case "intro":
      return (
        <div className="wr-s wr-navy">
          <p className="wr-eyebrow">DevUp Wrapped</p>
          <h1 className="wr-huge">{d.year}</h1>
          <p className="wr-lead">{d.name ? `${d.name}, here` : "Here"} is your year in code.</p>
        </div>
      );
    case "journey":
      return (
        <div className="wr-s wr-white">
          {d.first_day && <p className="wr-lead wr-mute">You opened your first lesson on</p>}
          {d.first_day && <h2 className="wr-big wr-ink">{d.first_day}</h2>}
          <p className="wr-lead wr-mute">Since then you showed up on</p>
          <h2 className="wr-big wr-blue">{d.active_days} days</h2>
        </div>
      );
    case "lessons":
      return (
        <div className="wr-s wr-bluebg">
          <p className="wr-lead wr-onblue">You finished</p>
          <h1 className="wr-huge">{d.lessons}</h1>
          <p className="wr-lead wr-onblue">lessons this year</p>
          <span className="wr-chip">{Number(d.xp).toLocaleString("en-US")} XP earned</span>
        </div>
      );
    case "fields":
      return (
        <div className="wr-s wr-navy">
          <p className="wr-lead">You spent the most time in</p>
          <h2 className="wr-big wr-amber">{d.top_field}</h2>
          <div className="wr-bars">
            {d.fields.map((f, k) => (
              <div className="wr-bar" key={f.name}>
                <span>{f.name}</span>
                <div>
                  <i className={k === 0 ? "top" : ""} style={{ width: `${f.pct}%` }} />
                </div>
                <b>{f.pct}%</b>
              </div>
            ))}
          </div>
        </div>
      );
    case "streak":
      return (
        <div className="wr-s wr-orange">
          <p className="wr-lead wr-dark">Your longest streak</p>
          <h1 className="wr-huge wr-dark">{d.streak}</h1>
          <p className="wr-lead wr-dark">days in a row</p>
        </div>
      );
    case "latest":
      return (
        <div className="wr-s wr-navy">
          <p className="wr-lead">Your latest visit was at</p>
          <h1 className="wr-huge">{d.latest}</h1>
          <p className="wr-lead">Late nights, big progress.</p>
        </div>
      );
    case "results":
      return (
        <div className="wr-s wr-white">
          {d.quiz_count > 0 && <p className="wr-lead wr-mute">Average quiz score</p>}
          {d.quiz_count > 0 && <h2 className="wr-big wr-blue">{d.quiz_avg}%</h2>}
          {d.certificates > 0 && <p className="wr-lead wr-mute">Certificates earned</p>}
          {d.certificates > 0 && <h2 className="wr-big wr-ink">{d.certificates}</h2>}
        </div>
      );
    case "rank":
      return (
        <div className="wr-s wr-bluebg">
          <p className="wr-lead wr-onblue">You are in the</p>
          <h1 className="wr-huge">Top {d.top_percent}%</h1>
          <p className="wr-lead wr-onblue">of DevUp learners this year</p>
        </div>
      );
    case "type":
      return (
        <div className="wr-s wr-navy">
          <p className="wr-lead">Your learner type</p>
          <div className="wr-card">
            <b>{"</>"}</b>
            <h2>{type.name}</h2>
            <p>{type.line(d.type.pct, d.type.field)}</p>
          </div>
        </div>
      );
    case "greeting":
      return (
        <div className="wr-s wr-navy">
          <svg className="wr-sticker" viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r="38" fill="#fff" />
            <circle cx="40" cy="40" r="31" fill="#0B72F5" />
            <path d="M40 18c8 6 11 16 9 28H31c-2-12 1-22 9-28z" fill="#fff" />
            <circle cx="40" cy="33" r="4" fill="#0B72F5" />
            <path d="M31 46l-6 8 8-2zM49 46l6 8-8-2z" fill="#FFB020" />
          </svg>
          <p className="wr-eyebrow">HAPPY NEW YEAR</p>
          <h1 className="wr-huge">{d.year + 1}</h1>
          <p className="wr-wish">
            We wish you a healthy, happy and successful {d.year + 1}: may every project you start get
            finished, every bug be easy to find, and every goal you set come true.
          </p>
          <p className="wr-from">
            Happy New Year from the <Wordmark /> team <span className="wr-heart">♥</span>
          </p>
        </div>
      );
    default:
      return null;
  }
}

function Summary({ d, onReplay, onSave, onShare }) {
  const tiles = [
    [d.lessons, "lessons"],
    [d.active_days, "active days"],
    [d.streak, "days longest streak"],
  ];
  if (d.rank_total >= 20 && d.top_percent) tiles.push([`Top ${d.top_percent}%`, "of learners"]);
  return (
    <div className="wr-s wr-white">
      <div className="wr-sum">
        <Wordmark />
        <p>WRAPPED {d.year}</p>
        <div className="wr-tiles">
          {tiles.map(([v, l]) => (
            <div key={l}>
              <b>{v}</b>
              <span>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="wr-actions">
        <button type="button" onClick={onShare}>
          Share
        </button>
        <button type="button" onClick={onSave}>
          Save image
        </button>
        <button type="button" className="ghost" onClick={onReplay}>
          Replay
        </button>
      </div>
    </div>
  );
}

function drawCard(d) {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1350;
  const x = c.getContext("2d");
  x.fillStyle = "#162136";
  x.fillRect(0, 0, 1080, 1350);
  x.textAlign = "center";
  x.fillStyle = "#fff";
  x.font = "800 72px Manrope, sans-serif";
  x.fillText("DevUp", 540, 150);
  x.fillStyle = "#9FB3D1";
  x.font = "700 36px Manrope, sans-serif";
  x.fillText(`WRAPPED ${d.year}`, 540, 230);
  x.fillStyle = "#FFB020";
  x.font = "800 300px Manrope, sans-serif";
  x.fillText(String(d.lessons), 540, 640);
  x.fillStyle = "#fff";
  x.font = "700 56px Manrope, sans-serif";
  x.fillText("lessons on DevUp", 540, 730);
  const tiles = [
    [d.streak, "day streak"],
    [d.active_days, "active days"],
    [d.certificates, "certificates"],
  ];
  tiles.forEach(([v, l], k) => {
    const left = 90 + k * 310;
    x.fillStyle = "#fff";
    x.beginPath();
    x.roundRect(left, 860, 280, 260, 28);
    x.fill();
    x.fillStyle = "#162136";
    x.font = "800 90px Manrope, sans-serif";
    x.fillText(String(v), left + 140, 990);
    x.fillStyle = "#5B6B85";
    x.font = "600 30px Manrope, sans-serif";
    x.fillText(l, left + 140, 1060);
  });
  x.fillStyle = "#9FB3D1";
  x.font = "600 34px Manrope, sans-serif";
  x.fillText("Learn IT from zero · devup-site.vercel.app", 540, 1250);
  return c;
}

function Story({ year, onClose }) {
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    let alive = true;
    supabase.rpc("get_my_wrapped", { p_year: year }).then(({ data, error }) => {
      if (!alive) return;
      if (error || !data) setFailed(true);
      else setD(data);
    });
    return () => {
      alive = false;
    };
  }, [year]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const slides = d ? buildSlides(d) : [];
  const last = slides.length - 1;
  const cur = slides[i] ? slides[i].id : null;
  const light = cur === "streak" || cur === "journey" || cur === "results" || cur === "summary";
  const next = () => setI((v) => Math.min(v + 1, last));
  const prev = () => setI((v) => Math.max(v - 1, 0));

  const save = () => {
    drawCard(d).toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `devup-wrapped-${d.year}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  };

  const share = () => {
    drawCard(d).toBlob(async (b) => {
      if (!b) return;
      const file = new File([b], `devup-wrapped-${d.year}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `My DevUp Wrapped ${d.year}` });
        } catch {
          // share sheet closed by the user
        }
      } else {
        save();
      }
    });
  };

  return (
    <div className="wr-overlay" role="dialog" aria-modal="true" aria-label="DevUp Wrapped">
      <div className={"wr-phone" + (light ? " wr-light" : "")}>
        <button type="button" className="wr-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
        {!d && (
          <div className="wr-s wr-navy">
            <p className="wr-lead">{failed ? "Wrapped is not available yet." : "Loading…"}</p>
          </div>
        )}
        {d && (
          <>
            <div className="wr-progress">
              {slides.map((s, k) => (
                <span key={s.id} className={k <= i ? "on" : ""} />
              ))}
            </div>
            {cur === "summary" ? (
              <Summary d={d} onReplay={() => setI(0)} onSave={save} onShare={share} />
            ) : (
              <Slide id={cur} d={d} />
            )}
            {cur !== "summary" && (
              <>
                <button type="button" className="wr-zone wr-zl" aria-label="Previous" onClick={prev} />
                <button type="button" className="wr-zone wr-zr" aria-label="Next" onClick={next} />
                <p className="wr-hint">Tap to continue</p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// variant="banner": Dashboard (only during the 7-day window)
// variant="archive": Achievements (permanent, also opens from the bell via ?wrapped=1)
export default function Wrapped({ variant }) {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(null);
  const [open, setOpen] = useState(() => variant === "archive" && params.get("wrapped") === "1");

  useEffect(() => {
    let alive = true;
    supabase.rpc("wrapped_status").then(({ data }) => {
      if (alive && data && data.available) setStatus(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const close = () => {
    setOpen(false);
    if (params.get("wrapped")) {
      const p = new URLSearchParams(params);
      p.delete("wrapped");
      setParams(p, { replace: true });
    }
  };

  if (!status) return null;
  const isBanner = variant === "banner";
  if (isBanner && !status.banner) return null;

  return (
    <>
      <div className={"wr-entry" + (isBanner ? " wr-entry-banner" : "")}>
        <div className="wr-entry-text">
          <b>{isBanner ? `Your ${status.year} Wrapped is here` : `Wrapped ${status.year}`}</b>
          <span>
            {isBanner
              ? `See your year on DevUp. Available for ${status.days_left} more ${status.days_left === 1 ? "day" : "days"} here, and always in Achievements.`
              : "Your year on DevUp, in a few taps."}
          </span>
        </div>
        <button type="button" onClick={() => setOpen(true)}>
          {isBanner ? "Watch now" : "Open"}
        </button>
      </div>
      {open && <Story year={status.year} onClose={close} />}
    </>
  );
}

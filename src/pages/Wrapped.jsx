import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../supabaseclient.js";
import { uploadPostImage, removePostImages } from "../uploads.js";
import "./Wrapped.css";

// Learner-type names and taglines live here, change them freely.
const TYPES = {
  night_shift: {
    name: "The Night Shift",
    tag: "You do your best work when everyone else is offline.",
    line: (p) => `${p}% of your activity happened after 10 PM.`,
  },
  early_build: {
    name: "The Early Build",
    tag: "You start the day by building something.",
    line: (p) => `${p}% of your activity started before 9 AM.`,
  },
  long_run: {
    name: "The Long Run",
    tag: "Consistency is your superpower.",
    line: (p) => `Your longest streak reached ${p} days.`,
  },
  specialist: {
    name: "The Specialist",
    tag: "You pick one field and go deep.",
    line: (p, f) => `${p}% of your lessons were in ${f}.`,
  },
  generalist: {
    name: "The Generalist",
    tag: "You like to see how everything connects.",
    line: (p) => `You made real progress in ${p} different fields.`,
  },
  weekend_coder: {
    name: "Weekend Coder",
    tag: "Weekends are for building.",
    line: (p) => `${p}% of your activity happened on weekends.`,
  },
  steady: {
    name: "The Steady Learner",
    tag: "Small steps, every time you showed up.",
    line: (p) => (p > 1 ? `You showed up on ${p} different days.` : "Your learning story starts now."),
  },
};

// Every learner sees the same 11 slides; slides with no data show an encouraging version.
const SLIDES = ["intro", "journey", "lessons", "fields", "streak", "latest", "results", "rank", "type", "greeting", "summary"];

const WM_DEV = "M140 2490V1050H606Q623 1050 676 1051Q729 1052 778 1058Q952 1079 1073 1179Q1194 1279 1257 1433Q1320 1587 1320 1770Q1320 1953 1257 2107Q1194 2261 1073 2361Q952 2461 778 2482Q729 2488 676 2489Q623 2490 606 2490ZM416 2234H606Q633 2234 679 2232Q725 2231 762 2224Q856 2205 916 2136Q975 2067 1004 1970Q1032 1873 1032 1770Q1032 1662 1002 1565Q973 1468 913 1401Q853 1334 762 1316Q725 1308 679 1307Q633 1306 606 1306H416Z M2032 2520Q1866 2520 1740 2448Q1613 2377 1542 2252Q1470 2126 1470 1964Q1470 1787 1540 1656Q1610 1525 1733 1452Q1856 1380 2016 1380Q2186 1380 2305 1460Q2424 1540 2481 1685Q2538 1830 2521 2026H1763Q1776 2123 1824 2183Q1889 2266 2016 2266Q2096 2266 2153 2231Q2210 2196 2240 2130L2512 2208Q2451 2356 2320 2438Q2188 2520 2032 2520ZM2246 1824Q2234 1736 2200 1688Q2147 1616 2028 1616Q1889 1616 1824 1700Q1786 1749 1770 1824Z M3008 2490 2616 1410H2888L3144 2158L3400 1410H3672L3280 2490Z";
const WM_U = "M3822 1050 L3822 1934 A586 586 0 0 0 4994 1934 L4994 560 L5258 560 L4858 20 L4458 560 L4722 560 L4722 1934 A314 314 0 0 1 4094 1934 L4094 1050 Z";
const WM_P = "M5774 2520Q5621 2520 5516 2452V2970H5242V1410H5482V1469Q5491 1462 5501 1455Q5606 1380 5760 1380Q5915 1380 6030 1454Q6145 1528 6208 1656Q6272 1785 6272 1950Q6272 2112 6210 2241Q6147 2370 6035 2445Q5923 2520 5774 2520ZM5730 2278Q5818 2278 5874 2234Q5930 2190 5957 2116Q5984 2041 5984 1950Q5984 1860 5956 1786Q5928 1711 5870 1666Q5811 1622 5720 1622Q5635 1622 5582 1663Q5530 1704 5506 1778Q5482 1852 5482 1950Q5482 2048 5506 2122Q5530 2196 5584 2237Q5639 2278 5730 2278Z";

const FILL = {
  position: "absolute",
  inset: 0,
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
};
const lead = { margin: 0, fontSize: 22, fontWeight: 700, color: "#C9D6EE" };

function Frame({ bg, color, pad = "96px 28px 150px", gap = 10, justify = "center", align, children }) {
  return (
    <div
      style={{
        ...FILL,
        background: bg,
        color: color || "#fff",
        padding: pad,
        gap,
        justifyContent: justify,
        alignItems: align,
      }}
    >
      {children}
    </div>
  );
}

function Wordmark({ dev, size }) {
  return (
    <svg
      viewBox="0 0 6312 2990"
      role="img"
      aria-label="DevUp"
      style={{
        display: "inline-block",
        width: "3.156em",
        height: "1.495em",
        verticalAlign: "-0.250em",
        fontSize: size,
        overflow: "visible",
      }}
    >
      <path d={WM_DEV} fill={dev} stroke={dev} strokeWidth="90" strokeLinejoin="round" />
      <path d={WM_U} fill="#1F82F8" stroke="#1F82F8" strokeWidth="90" strokeLinejoin="round" />
      <path d={WM_P} fill="#1F82F8" stroke="#1F82F8" strokeWidth="90" strokeLinejoin="round" />
    </svg>
  );
}

function Slide({ id, d }) {
  const type = TYPES[d.type && d.type.key] || TYPES.steady;
  const nextYear = d.year + 1;
  switch (id) {
    case "intro":
      return (
        <Frame bg="#162136" gap={16}>
          <div className="wr-a1" style={{ fontSize: 16, fontWeight: 700, color: "#7DB4FF", letterSpacing: "0.12em" }}>
            DEVUP WRAPPED
          </div>
          <h1 className="wr-a2" style={{ margin: 0, fontSize: 124, lineHeight: 0.95, fontWeight: 800, letterSpacing: "-0.04em" }}>
            {d.year}
          </h1>
          <p className="wr-a3" style={{ margin: 0, fontSize: 22, lineHeight: 1.35, fontWeight: 500, color: "#C9D6EE", maxWidth: 300 }}>
            {d.name ? `${d.name}, a` : "A"} year of learning, one lesson at a time. Ready to look back?
          </p>
        </Frame>
      );
    case "journey":
      return (
        <Frame bg="#0E1626">
          {d.first_day ? (
            <>
              <h2 className="wr-a1" style={lead}>You opened your first lesson on</h2>
              <div
                className="wr-pp"
                style={{
                  fontSize: d.first_day.length > 8 ? 56 : 84,
                  lineHeight: 1,
                  fontWeight: 800,
                  letterSpacing: "-0.03em",
                  color: "#7DB4FF",
                }}
              >
                {d.first_day}
              </div>
            </>
          ) : (
            <>
              <h2 className="wr-a1" style={lead}>Your journey on DevUp</h2>
              <div className="wr-pp" style={{ fontSize: 56, lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.03em", color: "#7DB4FF" }}>
                is just beginning
              </div>
            </>
          )}
          <h2 className="wr-a3" style={{ ...lead, margin: "28px 0 0" }}>
            {d.active_days > 0 ? "This year, you showed up on" : "Your first day is waiting"}
          </h2>
          {d.active_days > 0 && (
            <div className="wr-a4" style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontSize: 130, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>{d.active_days}</span>
              <span style={{ fontSize: 28, fontWeight: 800 }}>{d.active_days === 1 ? "day" : "days"}</span>
            </div>
          )}
        </Frame>
      );
    case "lessons":
      return d.lessons > 0 ? (
        <Frame bg="#0B72F5" gap={8}>
          <h2 className="wr-a1" style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>This year you finished</h2>
          <div className="wr-pp" style={{ fontSize: 168, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>
            {d.lessons}
          </div>
          <div className="wr-a3" style={{ fontSize: 30, fontWeight: 800 }}>{d.lessons === 1 ? "lesson" : "lessons"}</div>
          <div
            className="wr-a4"
            style={{
              marginTop: 20,
              alignSelf: "flex-start",
              background: "#fff",
              color: "#162136",
              fontSize: 18,
              fontWeight: 800,
              padding: "12px 20px",
              borderRadius: 999,
            }}
          >
            {Number(d.xp).toLocaleString("en-US")} XP earned
          </div>
        </Frame>
      ) : (
        <Frame bg="#0B72F5" gap={8}>
          <h2 className="wr-a1" style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Every expert started with</h2>
          <div className="wr-pp" style={{ fontSize: 84, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.03em" }}>
            lesson one
          </div>
          <div className="wr-a3" style={{ fontSize: 24, lineHeight: 1.35, fontWeight: 700, marginTop: 12 }}>
            Yours is waiting. It takes just a few minutes.
          </div>
        </Frame>
      );
    case "fields":
      return (
        <Frame bg="#162136" gap={12}>
          <h2 className="wr-a1" style={{ ...lead, fontSize: 20 }}>
            {d.fields && d.fields.length ? "Most of your time went to" : "Your field is still open"}
          </h2>
          <div className="wr-a2" style={{ fontSize: d.fields && d.fields.length ? 46 : 40, lineHeight: 1.05, fontWeight: 800, color: "#FFB020", letterSpacing: "-0.02em" }}>
            {d.fields && d.fields.length ? d.top_field : "Pick what excites you"}
          </div>
          {d.fields && d.fields.length ? (
            <div className="wr-a3" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 18 }}>
              {d.fields.map((f, k) => (
                <div key={f.name} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 700 }}>
                    <span>{f.name}</span>
                    <span>{f.pct}%</span>
                  </div>
                  <div style={{ height: 12, borderRadius: 6, background: "#22314F" }}>
                    <div
                      className="wr-gr"
                      style={{ height: 12, borderRadius: 6, background: k === 0 ? "#FFB020" : "#6B8FD0", width: `${f.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="wr-a3" style={{ margin: "12px 0 0", fontSize: 20, lineHeight: 1.5, fontWeight: 500, color: "#C9D6EE" }}>
              Web, Backend, Mobile, Cybersecurity, Data, AI, DevOps. Seven fields are waiting, and you can start with any of them.
            </p>
          )}
        </Frame>
      );
    case "streak":
      return (
        <Frame bg="#FFB020" color="#162136">
          <h2 className="wr-a1" style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Your longest streak</h2>
          <div className="wr-pp" style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <svg width="84" height="84" viewBox="0 0 24 24" fill="#162136" aria-hidden="true">
              <path d="M12 2c1 4-3 5-3 9a3 3 0 0 0 6 0c0-1-.5-2-1-3 3 1 5 4 5 7a7 7 0 0 1-14 0c0-6 6-8 7-13z" />
            </svg>
            <span style={{ fontSize: 128, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>{d.streak}</span>
          </div>
          <div className="wr-a3" style={{ fontSize: 28, fontWeight: 800 }}>{d.streak === 1 ? "day" : "days"} in a row</div>
          {d.streak < 3 && (
            <p className="wr-a3" style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 700, lineHeight: 1.4 }}>
              Every long streak starts with day one.
            </p>
          )}
          {Array.isArray(d.heat) && (
            <div
              className="wr-a4"
              style={{ marginTop: 22, display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 8, width: 300 }}
            >
              {d.heat.map((on, k) => (
                <div
                  key={k}
                  style={{ aspectRatio: "1 / 1", borderRadius: 8, background: on ? "#162136" : "rgba(22,33,54,0.18)" }}
                />
              ))}
            </div>
          )}
        </Frame>
      );
    case "latest":
      return (
        <Frame bg="#0E1626" gap={12}>
          <svg className="wr-pp" width="72" height="72" viewBox="0 0 24 24" fill="#FFB020" aria-hidden="true">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
          <h2 className="wr-a2" style={lead}>{d.latest ? "Your latest session this year" : "Night owl or early bird?"}</h2>
          <div className="wr-a3" style={{ fontSize: 116, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>
            {d.latest || "?"}
          </div>
          <p className="wr-a4" style={{ margin: 0, fontSize: 24, lineHeight: 1.3, fontWeight: 700, color: "#7DB4FF" }}>
            {!d.latest
              ? "Your first session will tell."
              : Number(d.latest.slice(0, 2)) < 6 || Number(d.latest.slice(0, 2)) >= 22
                ? "That is a real night owl."
                : "Whenever you learn, it counts."}
          </p>
        </Frame>
      );
    case "results":
      return (
        <Frame bg="#162136">
          <h2 className="wr-a1" style={lead}>{d.quiz_count > 0 ? "Your average quiz score" : "Your first quiz"}</h2>
          {d.quiz_count > 0 ? (
            <div
              className="wr-pp"
              style={{ fontSize: 136, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em", color: "#7DB4FF" }}
            >
              {d.quiz_avg}%
            </div>
          ) : (
            <div className="wr-pp" style={{ fontSize: 56, lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.03em", color: "#7DB4FF" }}>
              is a few minutes away
            </div>
          )}
          <div className="wr-a3" style={{ margin: "22px 0", height: 2, background: "#22314F" }} />
          <h2 className="wr-a3" style={lead}>{d.certificates > 0 ? "Certificates earned" : "Your first certificate"}</h2>
          {d.certificates > 0 ? (
            <div className="wr-a4" style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontSize: 136, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.04em" }}>{d.certificates}</span>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{d.certificates === 1 ? "field completed" : "fields completed"}</span>
            </div>
          ) : (
            <div className="wr-a4" style={{ fontSize: 30, lineHeight: 1.2, fontWeight: 800 }}>is the next goal.</div>
          )}
        </Frame>
      );
    case "rank":
      return d.rank_total >= 20 && d.top_percent ? (
        <Frame bg="#0B72F5" gap={20} align="center">
          <div style={{ position: "relative", width: 260, height: 260 }}>
            <svg width="260" height="260" viewBox="0 0 160 160" aria-hidden="true">
              <circle cx="80" cy="80" r="70" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="16" />
              <circle
                className="wr-rg"
                style={{ "--off": Math.round(440 * (d.top_percent / 100)) }}
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="#fff"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray="440"
                strokeDashoffset={Math.round(440 * (d.top_percent / 100))}
                transform="rotate(-90 80 80)"
              />
            </svg>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span style={{ fontSize: 22, fontWeight: 700 }}>You are in the top</span>
              <span style={{ fontSize: 72, lineHeight: 1, fontWeight: 800 }}>{d.top_percent}%</span>
            </div>
          </div>
          <h2 className="wr-a3" style={{ margin: 0, fontSize: 24, lineHeight: 1.3, fontWeight: 800, textAlign: "center" }}>
            of all DevUp learners this year
          </h2>
        </Frame>
      ) : (
        <Frame bg="#0B72F5" gap={12}>
          <h2 className="wr-a1" style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>You joined DevUp in its first year</h2>
          <div className="wr-pp" style={{ fontSize: 76, lineHeight: 1, fontWeight: 800, letterSpacing: "-0.03em" }}>
            Founding learner
          </div>
          <p className="wr-a3" style={{ margin: "10px 0 0", fontSize: 22, lineHeight: 1.4, fontWeight: 700 }}>
            Early learners help shape what we build next.
          </p>
        </Frame>
      );
    case "type":
      return (
        <Frame bg="#0E1626" pad="96px 24px 150px" gap={18}>
          <h2 className="wr-a1" style={{ ...lead, margin: "0 4px" }}>Your learner type</h2>
          <div
            className="wr-pp"
            style={{
              background: "#fff",
              color: "#162136",
              borderRadius: 28,
              padding: 28,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: "#0B72F5",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 26,
                fontWeight: 800,
              }}
            >
              {"</>"}
            </div>
            <div style={{ fontSize: 44, lineHeight: 1.05, fontWeight: 800, letterSpacing: "-0.02em" }}>{type.name}</div>
            <p style={{ margin: 0, fontSize: 18, lineHeight: 1.45, fontWeight: 500, color: "#3A4A68" }}>{type.tag}</p>
            <div
              style={{
                borderTop: "2px solid #E3EAF6",
                paddingTop: 14,
                fontSize: 15,
                lineHeight: 1.4,
                fontWeight: 700,
                color: "#0B5BC4",
              }}
            >
              {type.line(d.type.pct, d.type.field)}
            </div>
          </div>
        </Frame>
      );
    case "greeting":
      return (
        <Frame bg="#0E1626" gap={16} justify="flex-end">
          <div style={{ position: "absolute", top: 64, right: 24, width: 136, height: 136, transform: "rotate(-8deg)" }}>
            <div
              className="wr-pp"
              style={{
                width: 136,
                height: 136,
                borderRadius: "50%",
                background: "#fff",
                boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  width: 118,
                  height: 118,
                  borderRadius: "50%",
                  background: "#0B72F5",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="84" height="84" viewBox="0 0 64 64" role="img" aria-label="Rocket sticker">
                  <path d="M20 40 L9 51 L20 49 Z" fill="#FFB020" />
                  <path d="M44 40 L55 51 L44 49 Z" fill="#FFB020" />
                  <path d="M28 48 L32 61 L36 48 Z" fill="#FFB020" />
                  <path d="M32 5 C43 13 47 26 44 40 L38 47 H26 L20 40 C17 26 21 13 32 5 Z" fill="#fff" />
                  <circle cx="32" cy="25" r="6" fill="#0B72F5" />
                  <circle cx="32" cy="25" r="2.5" fill="#fff" />
                </svg>
              </div>
            </div>
          </div>
          <div className="wr-a1" style={{ fontSize: 16, fontWeight: 700, color: "#7DB4FF", letterSpacing: "0.12em" }}>
            HAPPY NEW YEAR
          </div>
          <div className="wr-a2" style={{ fontSize: 132, lineHeight: 0.95, fontWeight: 800, letterSpacing: "-0.04em" }}>
            {nextYear}
          </div>
          <p className="wr-a3" style={{ margin: 0, fontSize: 18, lineHeight: 1.45, fontWeight: 500, color: "#C9D6EE" }}>
            Thank you for learning with us this year.{" "}
            {d.lessons > 0 && d.active_days > 0 && `You finished ${d.lessons} lessons and came back on ${d.active_days} different days. `}
            We wish you a healthy, happy and successful {nextYear}: may every project you start get finished, every
            bug be easy to find, and every goal you set come true.
          </p>
          <div className="wr-a4" style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 18, fontWeight: 800 }}>Happy New Year from the</span>
            <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.5, paddingTop: 6 }}>
              <Wordmark dev="#ffffff" size={26} />
              <span style={{ marginLeft: 8 }}>team</span>
              <svg
                className="wr-hb"
                viewBox="0 0 24 24"
                role="img"
                aria-label="heart"
                style={{ display: "inline-block", width: "0.95em", height: "0.95em", verticalAlign: "-0.1em", marginLeft: 10 }}
              >
                <path d="M12 21s-7.5-4.6-9.5-9.2C1 8 3.2 4.5 6.8 4.5c2 0 3.5 1 5.2 3 1.7-2 3.2-3 5.2-3 3.6 0 5.8 3.5 4.3 7.3C19.5 16.4 12 21 12 21z" fill="#FF4D6D" />
              </svg>
            </div>
          </div>
        </Frame>
      );
    default:
      return null;
  }
}

function Summary({ d, onReplay, onSave, onShare, onPost, post }) {
  const tiles = [
    [d.lessons, d.lessons === 1 ? "Lesson finished" : "Lessons finished"],
    [d.active_days, "Active days"],
    [`${d.streak} ${d.streak === 1 ? "day" : "days"}`, "Longest streak"],
    d.rank_total >= 20 && d.top_percent
      ? [`Top ${d.top_percent}%`, "Of all learners"]
      : [Number(d.xp).toLocaleString("en-US"), "XP earned"],
  ];
  const outline = {
    flex: 1,
    height: 46,
    border: "2px solid #fff",
    borderRadius: 999,
    background: "transparent",
    color: "#fff",
    fontSize: 14,
    fontWeight: 800,
  };
  return (
    <>
      <Frame bg="#162136" pad="84px 24px 170px">
        <div
          className="wr-pp"
          style={{
            background: "#fff",
            color: "#162136",
            borderRadius: 28,
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 18,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ paddingTop: 2 }}>
              <Wordmark dev="#162136" size={24} />
            </div>
            <span style={{ fontSize: 14, fontWeight: 800, color: "#0B5BC4" }}>WRAPPED {d.year}</span>
          </div>
          <h2 style={{ margin: 0, fontSize: 34, lineHeight: 1.1, fontWeight: 800, letterSpacing: "-0.02em" }}>
            Your year in code
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            {tiles.map(([n, l]) => (
              <div key={l} style={{ background: "#EEF3FC", borderRadius: 18, padding: 16, display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 30, lineHeight: 1.05, fontWeight: 800, color: "#0B5BC4" }}>{n}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#3A4A68" }}>{l}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#3A4A68" }}>devup-site.vercel.app</div>
        </div>
      </Frame>
      <div
        style={{ position: "absolute", left: 24, right: 24, bottom: 28, display: "flex", flexDirection: "column", gap: 10, zIndex: 4 }}
      >
        <button
          type="button"
          onClick={onPost}
          disabled={post.state === "busy" || post.state === "done"}
          style={{ height: 54, border: 0, borderRadius: 999, background: "#0B72F5", color: "#fff", fontSize: 17, fontWeight: 800, opacity: post.state === "busy" ? 0.7 : 1 }}
        >
          {post.state === "busy" ? "Posting…" : post.state === "done" ? "Posted to your profile" : "Post to my profile"}
        </button>
        {post.error && (
          <div role="alert" style={{ fontSize: 13, fontWeight: 700, color: "#FFB020", textAlign: "center" }}>
            {post.error}
          </div>
        )}
        {post.state === "done" && post.link && (
          <button
            type="button"
            onClick={post.link}
            style={{ border: 0, background: "transparent", color: "#7DB4FF", fontSize: 14, fontWeight: 800, textDecoration: "underline" }}
          >
            View my post
          </button>
        )}
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" onClick={onShare} style={outline}>Share</button>
          <button type="button" onClick={onSave} style={outline}>Save image</button>
          <button type="button" onClick={onReplay} style={outline}>Replay</button>
        </div>
      </div>
    </>
  );
}

const FIELD_SHORT = { Cybersecurity: "Cyber", "Artificial Intelligence": "AI", "DevOps & Cloud": "DevOps" };

// Draws the 1080x1350 share image (same layout as the approved Share design).
async function renderCard(d) {
  try {
    await document.fonts.load("800 100px Manrope");
    await document.fonts.load("700 40px Manrope");
  } catch {
    // falls back to the system font
  }
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1350;
  const x = c.getContext("2d");
  const font = (w, size) => `${w} ${size}px Manrope, system-ui, sans-serif`;
  const fit = (text, w, size, size0) => {
    let f = size;
    x.font = font(w, f);
    while (x.measureText(text).width > size0 && f > 20) {
      f -= 2;
      x.font = font(w, f);
    }
    return f;
  };

  x.fillStyle = "#162136";
  x.fillRect(0, 0, 1080, 1350);

  // header: wordmark + WRAPPED year
  x.save();
  x.translate(80, 100);
  x.scale(164 / 6312, 164 / 6312);
  x.lineJoin = "round";
  x.lineWidth = 90;
  [
    [WM_DEV, "#ffffff"],
    [WM_U, "#1F82F8"],
    [WM_P, "#1F82F8"],
  ].forEach(([path, color]) => {
    const p2 = new Path2D(path);
    x.fillStyle = color;
    x.strokeStyle = color;
    x.fill(p2);
    x.stroke(p2);
  });
  x.restore();
  x.textAlign = "right";
  x.textBaseline = "alphabetic";
  x.fillStyle = "#7DB4FF";
  x.font = font(800, 34);
  if ("letterSpacing" in x) x.letterSpacing = "4px";
  x.fillText(`WRAPPED ${d.year}`, 1000, 150);
  if ("letterSpacing" in x) x.letterSpacing = "0px";

  // middle block
  x.textAlign = "left";
  x.fillStyle = "#C9D6EE";
  x.font = font(700, 44);
  x.fillText("This year I finished", 80, 327);
  const num = String(d.lessons);
  x.fillStyle = "#ffffff";
  x.font = font(800, fit(num, 800, 400, 920));
  x.fillText(num, 80, 682);
  x.fillStyle = "#FFB020";
  x.font = font(800, 72);
  x.fillText(d.lessons === 1 ? "lesson on DevUp" : "lessons on DevUp", 80, 805);

  // tiles
  const tiles = [[String(d.streak), "day longest streak"]];
  tiles.push(
    d.rank_total >= 20 && d.top_percent ? [`Top ${d.top_percent}%`, "of all learners"] : [String(d.active_days), "active days"],
  );
  tiles.push(
    d.top_field
      ? [FIELD_SHORT[d.top_field] || d.top_field, "most-studied field"]
      : [String(d.certificates), d.certificates === 1 ? "certificate" : "certificates"],
  );
  const tw = (920 - 48) / 3;
  tiles.forEach(([v, l], k) => {
    const left = 80 + k * (tw + 24);
    x.fillStyle = "#ffffff";
    x.beginPath();
    x.roundRect(left, 931, tw, 190, 36);
    x.fill();
    x.fillStyle = "#0B5BC4";
    x.font = font(800, fit(v, 800, 76, tw - 72));
    x.fillText(v, left + 36, 931 + 101);
    x.fillStyle = "#3A4A68";
    x.font = font(700, fit(l, 700, 28, tw - 60));
    x.fillText(l, left + 36, 931 + 147);
  });

  // footer
  x.fillStyle = "#C9D6EE";
  x.font = font(700, 30);
  x.textAlign = "left";
  x.fillText("Learn IT from zero", 80, 1270);
  x.textAlign = "right";
  x.fillText("devup-site.vercel.app", 1000, 1270);

  return new Promise((resolve) => c.toBlob(resolve, "image/png"));
}

const calcScale = () => Math.min(1, (window.innerHeight - 24) / 844, window.innerWidth / 390);

function Story({ year, onClose }) {
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(calcScale);
  const [post, setPost] = useState({ state: "idle", error: "", link: null });
  const navigate = useNavigate();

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
    const onResize = () => setScale(calcScale());
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [onClose]);

  const slides = d ? SLIDES : [];
  const last = slides.length - 1;
  const cur = slides[i];
  const light = cur === "streak";
  const on = light ? "#162136" : "#FFFFFF";
  const off = light ? "rgba(22,33,54,0.25)" : "rgba(255,255,255,0.3)";
  const next = () => setI((v) => Math.min(v + 1, last));
  const prev = () => setI((v) => Math.max(v - 1, 0));

  const save = () => {
    renderCard(d).then((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `devup-wrapped-${d.year}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  };

  const publish = async () => {
    if (post.state === "busy" || post.state === "done") return;
    setPost({ state: "busy", error: "", link: null });
    const blob = await renderCard(d);
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth && auth.user ? auth.user.id : null;
    if (!blob || !uid) {
      setPost({ state: "idle", error: "Could not prepare the image. Try again.", link: null });
      return;
    }
    const id = crypto.randomUUID();
    let paths;
    try {
      paths = await uploadPostImage(uid, id, new File([blob], "wrapped.png", { type: "image/png" }));
    } catch (err) {
      setPost({ state: "idle", error: err.message, link: null });
      return;
    }
    const caption = `My ${d.year} on DevUp: ${d.lessons} lessons, ${d.active_days} active days, ${d.streak} day longest streak. #DevUpWrapped`;
    const { error } = await supabase.from("profile_posts").insert({
      id,
      user_id: uid,
      caption,
      image_path: paths.imagePath,
      thumb_path: paths.thumbPath,
    });
    if (error) {
      await removePostImages([paths.imagePath, paths.thumbPath]);
      setPost({
        state: "idle",
        error: /limit/i.test(error.message) ? error.message : "Could not publish the post. Try again.",
        link: null,
      });
      return;
    }
    const { data: me } = await supabase.from("profiles").select("username").eq("id", uid).maybeSingle();
    const username = me && me.username;
    setPost({ state: "done", error: "", link: username ? () => navigate(`/u/${username}`) : null });
  };

  const share = () => {
    renderCard(d).then(async (b) => {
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
    <div className="wr-overlay" role="dialog" aria-modal="true" aria-label="DevUp Wrapped" onClick={onClose}>
      <button type="button" className="wr-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div style={{ width: 390 * scale, height: 844 * scale }} onClick={(e) => e.stopPropagation()}>
        <div className="wr-phone" style={{ transform: `scale(${scale})` }}>
          {!d && (
            <Frame bg="#162136">
              <p style={{ ...lead, textAlign: "center" }}>{failed ? "Wrapped is not available yet." : "Loading…"}</p>
            </Frame>
          )}
          {d && (
            <>
              {cur === "summary" ? (
                <Summary d={d} onReplay={() => setI(0)} onSave={save} onShare={share} onPost={publish} post={post} />
              ) : (
                <Slide key={cur} id={cur} d={d} />
              )}
              <div style={{ position: "absolute", top: 20, left: 20, right: 20, display: "flex", gap: 4, zIndex: 4 }}>
                {slides.map((s, k) => (
                  <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: k <= i ? on : off }} />
                ))}
              </div>
              {i > 0 && (
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Previous slide"
                  style={{ position: "absolute", left: 0, top: 44, bottom: 130, width: "35%", border: 0, background: "transparent", padding: 0, zIndex: 3 }}
                />
              )}
              {i < last && (
                <>
                  <button
                    type="button"
                    onClick={next}
                    aria-label="Next slide"
                    style={{ position: "absolute", right: 0, top: 44, bottom: 130, width: "65%", border: 0, background: "transparent", padding: 0, zIndex: 3 }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: 24,
                      right: 24,
                      bottom: 32,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      zIndex: 4,
                    }}
                  >
                    <span style={{ fontSize: 14, fontWeight: 700, color: light ? "#162136" : "#FFFFFF" }}>Tap to continue</span>
                    <button
                      type="button"
                      onClick={next}
                      style={{ height: 52, padding: "0 32px", border: 0, borderRadius: 999, background: "#fff", color: "#162136", fontSize: 17, fontWeight: 800 }}
                    >
                      Next
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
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

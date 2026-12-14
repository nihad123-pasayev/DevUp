import { Fragment, useEffect, useState } from "react"
import Badge from "../../shop/Badge.jsx";
import Name from "../../shop/Name.jsx";
import Sidebar from "../Sidebar"
import { supabase } from "../../supabaseclient"
import "./Achievements.css"
import Wrapped from "../Wrapped"
import { SkeletonList } from "../../motion/Skeleton.jsx"
import { useT } from "../../i18n/useT";

const FLAME =
  "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
const BOLT = "M13 2L3 14h9l-1 8 10-12h-9z"
const UP = "M12 19V5M5 12l7-7 7 7"
const INFO = "M12 16v-4M12 8h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z"
const PREV = "M15 18l-6-6 6-6"
const NEXT = "M9 18l6-6-6-6"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const pad = (n) => String(n).padStart(2, "0")

const TABS = [
  { id: "board", label: "Leaderboard" },
  { id: "badges", label: "Badges" },
  { id: "activity", label: "Activity" },
]

const PERIODS = [
  { id: "week", label: "This week", note: "Resets every Monday" },
  { id: "month", label: "This month", note: "Resets on the 1st of each month" },
  { id: "all", label: "All time", note: "Since you joined" },
]

const XP_RULES = [
  { what: "Lesson", xp: 20 },
  { what: "Mini project or Unit Quiz", xp: 30 },
  { what: "Unit Project", xp: 100 },
  { what: "Final Exam", xp: 200 },
  { what: "Resource", xp: 5 },
  { what: "Daily challenge (easy / medium / hard)", xp: "10 / 20 / 30" },
  { what: "All 3 daily challenges done (bonus)", xp: 20 },
  { what: "Certificate", xp: 300 },
]

const TINTS = ["#DCE8FB", "#FDEBD3", "#E0F2EF", "#EFE3F7", "#FBE1E1"]

// metric = key returned by get_my_achievements()
const BADGE_DEFS = [
  { title: "First lesson", desc: "Complete your very first lesson.", metric: "lessons_done", goal: 1, unit: "lessons",
    d: "M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" },
  { title: "7-day streak", desc: "Learn for 7 days in a row.", metric: "longest_streak", goal: 7, unit: "days", d: FLAME },
  { title: "First project", desc: "Finish a unit project.", metric: "projects_done", goal: 1, unit: "projects",
    d: "M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2z" },
  { title: "Quiz master", desc: "Pass 10 unit quizzes.", metric: "quizzes_done", goal: 10, unit: "quizzes",
    d: "M9 12l2 2 4-4M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z" },
  { title: "30-day streak", desc: "Learn for 30 days in a row.", metric: "longest_streak", goal: 30, unit: "days", d: FLAME },
  { title: "Helper", desc: "Answer 5 questions in Community.", metric: "answers", goal: 5, unit: "answers",
    d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
  { title: "Note taker", desc: "Write 10 notes while learning.", metric: "notes", goal: 10, unit: "notes",
    d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8" },
  { title: "Roadmap complete", desc: "Finish a full roadmap and pass the final exam.", metric: "certificates", goal: 1, unit: "certificates",
    d: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.21 13.89L7 23l5-3 5 3-1.21-9.12" },
]

const EMPTY_STATS = {
  total_xp: 0, level: 1, xp_into_level: 0, xp_per_level: 500, week_xp: 0, today_xp: 0,
  current_streak: 0, longest_streak: 0, lessons_done: 0, quizzes_done: 0,
  projects_done: 0, exams_done: 0, certificates: 0, answers: 0, notes: 0,
}

function heatLevel(xp) {
  if (xp <= 0) return 0
  if (xp < 20) return 1
  if (xp < 50) return 2
  if (xp < 100) return 3
  return 4
}

const fmt = (n) => Number(n).toLocaleString("en-US")

async function syncTimezone() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { data } = await supabase.auth.getUser()
  if (!tz || !data.user) return
  await supabase.from("profiles").update({ timezone: tz }).eq("id", data.user.id).neq("timezone", tz)
}

function Icon({ d, size = 22, className = "" }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

function Achievements() {
  const { t } = useT();
  const [tab, setTab] = useState("board")
  const [period, setPeriod] = useState("week")
  const [stats, setStats] = useState(null)
  const [activity, setActivity] = useState([])
  const [boards, setBoards] = useState({})
  const [showInfo, setShowInfo] = useState(false)
  const [monthOffset, setMonthOffset] = useState(0)
  const [restToday, setRestToday] = useState(false)

  useEffect(() => {
    supabase.rpc("get_my_streak").then(({ data }) => setRestToday(!!data?.rest_today))
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadStats() {
      await syncTimezone()
      const [s, a] = await Promise.all([
        supabase.rpc("get_my_achievements"),
        supabase.rpc("get_my_activity", { p_days: 366 }),
      ])
      if (cancelled) return
      setStats(s.data || EMPTY_STATS) // on an error show zeros, not an endless placeholder
      setActivity(a.data || [])
    }
    loadStats()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadBoard() {
      const { data } = await supabase.rpc("get_leaderboard", { p_period: period })
      if (cancelled) return
      setBoards((prev) => ({ ...prev, [period]: data || [] }))
    }
    loadBoard()
    return () => {
      cancelled = true
    }
  }, [period])

  const s = stats || EMPTY_STATS
  const periodNote = PERIODS.find((p) => p.id === period).note
  const rows = boards[period]
  const levelPct = Math.round((s.xp_into_level / s.xp_per_level) * 100)

  // calendar
  const xpByDay = {}
  activity.forEach((d) => {
    xpByDay[d.day] = d.xp
  })
  const todayKey = activity.length ? activity[activity.length - 1].day : null
  const curIdx = todayKey ? Number(todayKey.slice(0, 4)) * 12 + Number(todayKey.slice(5, 7)) - 1 : 0
  const firstIdx = activity.length ? Number(activity[0].day.slice(0, 4)) * 12 + Number(activity[0].day.slice(5, 7)) - 1 : 0
  const viewIdx = curIdx + monthOffset
  const viewYear = Math.floor(viewIdx / 12)
  const viewMonth = viewIdx % 12
  const blanks = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const calendar = []
  for (let i = 0; i < blanks; i++) calendar.push({ blank: true, key: "b" + i })
  for (let n = 1; n <= daysInMonth; n++) {
    const key = `${viewYear}-${pad(viewMonth + 1)}-${pad(n)}`
    calendar.push({
      key,
      n,
      xp: xpByDay[key] || 0,
      future: todayKey ? key > todayKey : false,
      today: key === todayKey,
    })
  }

  const badges = BADGE_DEFS.map((b) => {
    const value = Math.min(s[b.metric] || 0, b.goal)
    return {
      ...b,
      earned: value >= b.goal,
      pct: Math.round((value / b.goal) * 100),
      progress: `${value} / ${b.goal} ${b.unit}`,
    }
  })

  let hint = null
  if (rows && rows.length > 0) {
    const myIndex = rows.findIndex((r) => r.is_you)
    if (myIndex === 0) {
      hint = "You are #1. Keep going!"
    } else if (myIndex > 0) {
      const above = rows[myIndex - 1]
      const gap = above.xp - rows[myIndex].xp + 1
      hint = `You are #${rows[myIndex].rank}. Earn ${fmt(gap)} XP to pass ${above.display_name}`
    }
  }

  const podium = (rows || []).filter((p) => p.rank <= 3).slice(0, 3)
  const others = (rows || []).filter((p) => !podium.includes(p))

  return (
    <Sidebar>
      <div className="ach-page">
        <h1 className="ach-title">{t("achievements.achievements")}</h1>

        {!stats && <SkeletonList count={3} h={160} className="ach-summary ach-loading" />}
        <div className="ach-summary" hidden={!stats}>
          <div className="ach-card">
            <span className="ach-label">{t("achievements.level")}</span>
            <div className="ach-big-row">
              <span className="ach-big">{s.level}</span>
            </div>
            <div className="ach-bar"><div className="ach-bar-fill" style={{ width: levelPct + "%" }} /></div>
            <span className="ach-note">
              {t("achievements.xp_to_level", { xp: s.xp_per_level - s.xp_into_level, level: s.level + 1 })}
            </span>
          </div>

          <div className="ach-card">
            <div className="ach-label-row">
              <span className="ach-label">{t("achievements.total_xp")}</span>
              <button
                className="ach-info-btn"
                aria-label={t("achievements.how_xp_works")}
                aria-expanded={showInfo}
                onClick={() => setShowInfo((v) => !v)}
              >
                <Icon d={INFO} size={20} />
              </button>
            </div>
            <div className="ach-big-row">
              <Icon d={BOLT} size={30} className="ach-bolt" />
              <span className="ach-big">{fmt(s.total_xp)}</span>
            </div>
            <span className="ach-note">{t("achievements.week_xp", { xp: fmt(s.week_xp) })}</span>
          </div>

          <div className="ach-card">
            <span className="ach-label">{t("achievements.current_streak")}</span>
            <div className="ach-big-row">
              <Icon d={FLAME} size={32} className="ach-flame" />
              <span className="ach-big">{t(s.current_streak)}</span>
              <span className="ach-sub">{t("achievements.days")}</span>
            </div>
            <span className="ach-note">
              {s.today_xp > 0 ? t("Streak is safe for today") : restToday ? t("Rest day today") : t("Finish one lesson today to keep it")}
            </span>
          </div>
        </div>

        <Wrapped variant="archive" />

        {showInfo && (
          <section className="ach-panel">
            <h2 className="ach-h2">{t("achievements.how_xp_works")}</h2>
            <table className="ach-table">
              <thead>
                <tr><th>{t("achievements.what_you_complete")}</th><th>{t("achievements.xp")}</th></tr>
              </thead>
              <tbody>
                {XP_RULES.map((r) => (
                  <tr key={r.what}><td>{t(r.what)}</td><td>{r.xp}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="ach-info-note">{t("achievements.each_lesson_counts_once_you")}</p>
          </section>
        )}

        <div className="ach-tabs" role="tablist">
          {TABS.map((tx) => (
            <button
              key={tx.id}
              role="tab"
              aria-selected={tab === tx.id}
              className={"ach-tab" + (tab === tx.id ? " active" : "")}
              onClick={() => setTab(tx.id)}
            >
              {t(tx.label)}
            </button>
          ))}
        </div>

        {tab === "board" && (
          <section className="ach-panel">
            <div className="ach-panel-head">
              <div>
                <h2 className="ach-h2">{t("achievements.leaderboard")}</h2>
                <span className="ach-muted">{t(periodNote)}</span>
              </div>
              <div className="ach-periods">
                {PERIODS.map((p) => (
                  <button
                    key={p.id}
                    aria-pressed={period === p.id}
                    className={"ach-pill" + (period === p.id ? " active" : "")}
                    onClick={() => setPeriod(p.id)}
                  >
                    {t(p.label)}
                  </button>
                ))}
              </div>
            </div>

            {hint && (
              <div className="ach-hint">
                <Icon d={UP} size={20} />
                <span>{t(hint)}</span>
              </div>
            )}

            {!rows && <SkeletonList count={4} h={56} />}
            {rows && rows.length === 0 && <p className="ach-empty">{t("achievements.no_learners_yet")}</p>}

            {podium.length > 0 && (
              <div className="ach-podium" key={period}>
                {[2, 1, 3].map((place) => {
                  const p = podium[place - 1]
                  return (
                    <div key={place} className={"ach-spot p" + place + (p?.is_you ? " you" : "") + (p ? "" : " free")}>
                      <div className="ach-spot-avatar">{p ? p.display_name.charAt(0) : "?"}</div>
                      <span className="ach-spot-name">
                        {p ? <Name color={p.name_color}>{p.display_name}</Name> : t("Free spot")}
                        {p && <Badge id={p.badge} />}
                      </span>
                      {p?.is_you && <span className="ach-you">{t("achievements.you")}</span>}
                      {p && (
                        <span className="ach-spot-stats">
                          <b>{fmt(p.xp)}</b> {t("achievements.xp")}
                          <span className="ach-streak" aria-label={`Streak ${p.streak} days`}>
                            <Icon d={FLAME} size={15} className="ach-flame" />
                            {p.streak}
                          </span>
                        </span>
                      )}
                      <div className="ach-step">{place}</div>
                    </div>
                  )
                })}
              </div>
            )}

            {others.length > 0 && (
              <div className="ach-rows">
                {others.map((p, i) => (
                  <Fragment key={p.rank}>
                    {p.rank - rows[rows.indexOf(p) - 1]?.rank > 1 && (
                      <div className="ach-gap" aria-hidden="true">···</div>
                    )}
                    <div className={"ach-row" + (p.is_you ? " you" : "")}>
                      <span className={"ach-rank" + (p.rank <= 3 ? " medal m" + p.rank : "")}>{t(p.rank)}</span>
                      <div
                        className="ach-avatar"
                        style={p.is_you ? undefined : { background: TINTS[i % TINTS.length] }}
                      >
                        {p.display_name.charAt(0)}
                      </div>
                      <div className="ach-name-wrap">
                        <span className="ach-name"><Name color={p.name_color}>{t(p.display_name)}</Name></span>
                        <Badge id={p.badge} />
                        {p.is_you && <span className="ach-you">{t("achievements.you")}</span>}
                      </div>
                      <div className="ach-streak" aria-label={`Streak ${p.streak} days`}>
                        <Icon d={FLAME} size={18} className="ach-flame" />
                        <span>{p.streak}</span>
                      </div>
                      <span className="ach-xp">{fmt(p.xp)} <small>{t("achievements.xp")}</small></span>
                    </div>
                  </Fragment>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "badges" && (
          <section className="ach-badges">
            {badges.map((b) => (
              <div key={b.title} className="ach-badge">
                <div className={"ach-badge-icon" + (b.earned ? " earned" : "")}>
                  <Icon d={b.d} size={26} />
                </div>
                <div className="ach-badge-text">
                  <span className="ach-badge-title">{t(b.title)}</span>
                  <span className="ach-badge-desc">{t(b.desc)}</span>
                </div>
                {b.earned ? (
                  <span className="ach-earned">{t("achievements.earned")}</span>
                ) : (
                  <div className="ach-progress">
                    <div className="ach-bar"><div className="ach-bar-fill grey" style={{ width: b.pct + "%" }} /></div>
                    <span className="ach-progress-text">{t(b.progress)}</span>
                  </div>
                )}
              </div>
            ))}
          </section>
        )}

        {tab === "activity" && (
          <section className="ach-activity">
            <div className="ach-panel">
              <div className="ach-goal-head">
                <h2 className="ach-h2">{t("achievements.daily_goal")}</h2>
                <span className="ach-goal-text">{t("achievements.today_xp", { xp: Math.min(s.today_xp, 50) })}</span>
              </div>
              <div className="ach-bar thick">
                <div className="ach-bar-fill" style={{ width: Math.min(100, (s.today_xp / 50) * 100) + "%" }} />
              </div>
            </div>

            <div className="ach-panel">
              {activity.length === 0 ? (
                <p className="ach-empty">{t("achievements.loading")}</p>
              ) : (
                <>
                  <div className="ach-cal-head">
                    <h2 className="ach-h2">{MONTHS[viewMonth]} {t(viewYear)}</h2>
                    <div className="ach-cal-nav">
                      <button
                        className="ach-nav-btn"
                        aria-label={t("achievements.previous_month")}
                        disabled={viewIdx <= firstIdx}
                        onClick={() => setMonthOffset((o) => o - 1)}
                      >
                        <Icon d={PREV} size={20} />
                      </button>
                      <button
                        className="ach-nav-btn"
                        aria-label={t("achievements.next_month")}
                        disabled={monthOffset >= 0}
                        onClick={() => setMonthOffset((o) => o + 1)}
                      >
                        <Icon d={NEXT} size={20} />
                      </button>
                    </div>
                  </div>

                  <div className="ach-cal">
                    {WEEKDAYS.map((w) => (
                      <span key={w} className="ach-wd">{t(w)}</span>
                    ))}
                    {calendar.map((c) =>
                      c.blank ? (
                        <span key={c.key} />
                      ) : (
                        <div
                          key={c.key}
                          className={
                            "ach-day lv" + heatLevel(c.xp) + (c.future ? " future" : "") + (c.today ? " today" : "")
                          }
                          title={`${c.key}: ${c.xp} XP`}
                        >
                          {t(c.n)}
                        </div>
                      )
                    )}
                  </div>

                  <div className="ach-legend">
                    <span>{t("achievements.less")}</span>
                    {[0, 1, 2, 3, 4].map((lv) => (
                      <span key={lv} className={"ach-swatch lv" + lv} />
                    ))}
                    <span>{t("achievements.more")}</span>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </Sidebar>
  )
}

export default Achievements
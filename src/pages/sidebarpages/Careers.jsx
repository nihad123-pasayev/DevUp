import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient";
import { selectAll } from "../../progress.js";
import FilterSelect from "../FilterSelect";
import "./Careers.css";

const PAGE_SIZE = 30;
const AI = "Artificial Intelligence";

const FIELD_LIST = ["Web", "Backend", "Mobile", "Cybersecurity", "Data", AI, "DevOps & Cloud"];
const short = (f) => (f === AI ? "AI" : f);

const FIELDS = [["all", "All fields"], ...FIELD_LIST.map((f) => [f, short(f)])];
const WORK = [
  ["all", "Any work type"],
  ["remote", "Remote"],
  ["onsite", "On-site"],
  ["hybrid", "Hybrid"],
];
const LEVELS = [
  ["all", "Any level"],
  ["junior", "Junior"],
  ["mid", "Mid"],
  ["senior", "Senior"],
];
const POSTED = [
  ["all", "Any time"],
  ["1", "Last 24 hours"],
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
];
const MATCH = [
  ["all", "Any match"],
  ["30", "30%+ match"],
  ["60", "60%+ match"],
];
const SORT = [
  ["new", "Newest first"],
  ["match", "Best match first"],
];
const VERDICT = {
  good: ["Good fit", "is-high"],
  partial: ["Partial fit", "is-mid"],
  not_yet: ["Not yet", "is-low"],
};
const SOURCES = {
  arbeitnow: { name: "Arbeitnow", url: "https://www.arbeitnow.com" },
  remoteok: { name: "Remote OK", url: "https://remoteok.com" },
};
const WORK_LABEL = { remote: "Remote", onsite: "On-site", hybrid: "Hybrid" };

// DevUp stage titles -> skills a learner has after finishing that stage
const STAGE_SKILLS = [
  [/^html$/i, ["HTML"]],
  [/^css$/i, ["CSS"]],
  [/javascript/i, ["JavaScript"]],
  [/typescript/i, ["TypeScript"]],
  [/^react$/i, ["React"]],
  [/next\.js/i, ["Next.js", "React"]],
  [/node\.js/i, ["Node.js"]],
  [/express|rest api/i, ["REST APIs", "Node.js"]],
  [/\bgit\b/i, ["Git"]],
  [/\bsql\b/i, ["SQL", "PostgreSQL"]],
  [/nosql|caching/i, ["MongoDB", "Redis"]],
  [/docker/i, ["Docker"]],
  [/kubernetes/i, ["Kubernetes"]],
  [/\baws\b|cloud/i, ["AWS"]],
  [/linux/i, ["Linux"]],
  [/ci\/cd/i, ["CI/CD"]],
  [/terraform|infrastructure as code/i, ["Terraform"]],
  [/python/i, ["Python"]],
  [/pandas|data cleaning/i, ["Pandas"]],
  [/excel/i, ["Excel"]],
  [/bi tools/i, ["Power BI", "Tableau"]],
  [/machine learning/i, ["Machine Learning"]],
  [/deep learning/i, ["PyTorch", "TensorFlow"]],
  [/llm|generative/i, ["LLMs"]],
  [/react native/i, ["React Native"]],
  [/flutter/i, ["Flutter"]],
  [/networking/i, ["Networking"]],
  [/blue team|defensive/i, ["SIEM"]],
  [/graphql/i, ["GraphQL"]],
];

// technical interview questions per field (roadmap.sh, open source)
const TECH_Q = {
  Web: "https://roadmap.sh/questions/frontend",
  Backend: "https://roadmap.sh/questions/backend",
  Data: "https://roadmap.sh/questions/data-analyst",
  [AI]: "https://roadmap.sh/questions/data-science",
  "DevOps & Cloud": "https://roadmap.sh/questions/devops",
};
const TECH_Q_ALL = "https://github.com/DopplerHQ/awesome-interview-questions";

function readyItems(r, skillCount) {
    const techLinks = (r.fields.length ? r.fields : ["Web"]).slice(0, 2).map((f) => [
    `${short(f)} questions`,
    TECH_Q[f] || TECH_Q_ALL,
  ]);
  return [
    { id: "skills", auto: true, done: skillCount >= 3, title: "Learn 3+ job skills on DevUp", links: [["Go to lessons", "/lessons"]] },
    { id: "project", auto: true, done: r.projects > 0, title: "Build and submit a project", links: [["Projects", "/projects"]] },
    { id: "cert", auto: true, done: r.certs > 0, title: "Earn a DevUp certificate", links: [["Certificates", "/certificates"]] },
    { id: "links", auto: true, done: r.github && r.linkedin, title: "Add GitHub and LinkedIn to your profile", links: [["Settings", "/settings"]] },
    { id: "cv", title: "Write a one-page CV", links: [["Resume guide", "https://www.techinterviewhandbook.org/resume/"]] },
    { id: "tech", title: "Practice technical questions", links: techLinks },
    { id: "behavioral", title: "Prepare answers with the STAR method", links: [["Behavioral guide", "https://www.techinterviewhandbook.org/behavioral-interview/"]] },
    {
      id: "mock",
      title: "Do a mock interview",
      links: [
        ["Pramp", "https://www.pramp.com"],
        ["Interview Warmup", "https://grow.google/certificates/interview-warmup/"],
      ],
    },
  ];
}

function JobReady({ ready, skillCount, onToggle }) {
  const items = readyItems(ready, skillCount).map((it) => (it.auto ? it : { ...it, done: Boolean(ready.manual[it.id]) }));
  const done = items.filter((it) => it.done).length;

  return (
    <section className="cr-panel cr-ready">
      <div className="cr-ready-head">
        <h3>Are you job-ready?</h3>
        <b>
          {done}/{items.length}
        </b>
      </div>
      <div className="cr-bar">
        <i style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="cr-ready-list">
        {items.map((it) => (
          <li key={it.id} className={it.done ? "is-done" : ""}>
            <button
              type="button"
              className="cr-check-box"
              role="checkbox"
              aria-checked={it.done}
              aria-label={it.title}
              disabled={it.auto}
              title={it.auto ? "Checked automatically from your DevUp progress" : undefined}
              onClick={() => onToggle(it.id)}
            >
              {it.done ? "✓" : ""}
            </button>
            <div>
              <span className="cr-ready-title">
                {it.title}
                {it.auto && <em>auto</em>}
              </span>
              <span className="cr-ready-links">
                {it.links.map(([label, href]) =>
                  href.startsWith("/") ? (
                    <Link key={href} to={href}>
                      {label}
                    </Link>
                  ) : (
                    <a key={href} href={href} target="_blank" rel="noopener noreferrer">
                      {label}
                    </a>
                  )
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ageLabel(iso, now) {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

function salaryLabel(min, max) {
  const k = (n) => `$${Math.round(n / 1000)}k`;
  if (min && max) return `${k(min)} – ${k(max)}`;
  if (min) return `from ${k(min)}`;
  if (max) return `up to ${k(max)}`;
  return null;
}

function JobCard({ job, saved, onSave, mySkills, open, onToggle }) {
  const src = SOURCES[job.source];
  const salary = salaryLabel(job.salary_min, job.salary_max);
  const skills = job.skills || [];
  const known = skills.filter((s) => mySkills.has(s));
  const match =
    job.match ?? (mySkills.size && skills.length ? Math.round((known.length / skills.length) * 100) : null);

  return (
    <article className={`cr-card${open ? " is-open" : ""}`}>
      <div className="cr-card-top">
        {job.company_logo ? (
          <img className="cr-logo" src={job.company_logo} alt="" loading="lazy" />
        ) : (
          <div className="cr-logo cr-logo-letter">{(job.company || "?").charAt(0).toUpperCase()}</div>
        )}
        <div className="cr-card-head">
          <h3 className="cr-title">{job.title}</h3>
          <p className="cr-meta">
            {job.company || "Unknown company"}
            {job.location ? ` · ${job.location}` : ""}
          </p>
        </div>
        <div className="cr-card-side">
          {match !== null && (
            <span className={`cr-match${match >= 60 ? " is-high" : match >= 30 ? " is-mid" : ""}`}>{match}% match</span>
          )}
          <span className="cr-age">{job.age}</span>
        </div>
      </div>

      <div className="cr-chips">
        <span className={`cr-chip cr-chip-${job.work_type}`}>{WORK_LABEL[job.work_type]}</span>
        {job.level && <span className="cr-chip">{job.level[0].toUpperCase() + job.level.slice(1)}</span>}
        {job.fields.slice(0, 2).map((f) => (
          <span className="cr-chip cr-chip-field" key={f}>{short(f)}</span>
        ))}
        {salary && <span className="cr-chip cr-chip-salary">{salary}</span>}
      </div>

      {skills.length > 0 && (
        <div className="cr-skills">
          {skills.slice(0, open ? skills.length : 6).map((s) => (
            <span key={s} className={`cr-skill${mySkills.has(s) ? " is-known" : ""}`}>
              {mySkills.has(s) ? "✓ " : ""}
              {s}
            </span>
          ))}
        </div>
      )}

      {job.description && <p className={`cr-desc${open ? " is-full" : ""}`}>{job.description}</p>}

      <div className="cr-card-foot">
        <div className="cr-foot-left">
          {job.description && (
            <button type="button" className="cr-link" onClick={() => onToggle(job.id)}>
              {open ? "Show less" : "Show details"}
            </button>
          )}
          {src && (
            <a className="cr-source" href={src.url} target="_blank" rel="noopener noreferrer">
              via {src.name}
            </a>
          )}
        </div>
        <div className="cr-actions">
          <button type="button" className={`cr-btn cr-btn-ghost${saved ? " is-saved" : ""}`} onClick={() => onSave(job)}>
            {saved ? "Saved" : "Save"}
          </button>
          <a className="cr-btn cr-btn-primary" href={job.apply_url} target="_blank" rel="noopener noreferrer">
            Apply
          </a>
        </div>
      </div>
    </article>
  );
}

function CheckJob({ mySkills, loggedIn }) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);

  async function check() {
    const value = input.trim();
    if (value.length < 8 || busy) return;
    setBusy(true);
    setRes(null);
    const { data, error } = await supabase.functions.invoke("check-job", {
      body: { input: value, skills: [...mySkills] },
    });
    let msg = null;
    if (error) {
      try {
        msg = (await error.context.json()).error;
      } catch {
        msg = "Could not check this job. Try again.";
      }
    }
    setRes(msg ? { error: msg } : data);
    setBusy(false);
  }

  const ai = res?.ai;
  const verdict = ai && ai.is_job ? VERDICT[ai.verdict] : null;

  return (
    <section className="cr-panel cr-check">
      <h3>Check a job</h3>
      <p className="cr-panel-text">Paste a job link or the job text. We will tell you if it fits you.</p>
      <textarea
        className="cr-check-input"
        rows={4}
        placeholder="https://… or paste the job description"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        disabled={!loggedIn}
      />
      <button
        type="button"
        className="cr-btn cr-btn-primary cr-check-btn"
        onClick={check}
        disabled={!loggedIn || busy || input.trim().length < 8}
      >
        {busy ? "Checking…" : "Check"}
      </button>
      {!loggedIn && <p className="cr-panel-text">Log in to use this.</p>}

      {res?.error && <p className="cr-check-error">{res.error}</p>}

      {res && !res.error && (
        <div className="cr-check-result">
          {ai && !ai.is_job && <p className="cr-check-error">This doesn't look like a job posting.</p>}
          {verdict && (
            <div className="cr-check-head">
              <span className={`cr-match ${verdict[1]}`}>{verdict[0]}</span>
              <b>{ai.score}% fit</b>
            </div>
          )}
          {ai?.is_job && ai.title && <p className="cr-check-title">{ai.title}</p>}
          {ai?.is_job && ai.summary && <p className="cr-panel-text">{ai.summary}</p>}
          {ai?.is_job && ai.strengths?.length > 0 && (
            <>
              <h4>Strengths</h4>
              <ul>{ai.strengths.map((t) => <li key={t}>{t}</li>)}</ul>
            </>
          )}
          {ai?.is_job && ai.gaps?.length > 0 && (
            <>
              <h4>Gaps</h4>
              <ul>{ai.gaps.map((t) => <li key={t}>{t}</li>)}</ul>
            </>
          )}
          {(res.have?.length > 0 || res.missing?.length > 0) && (
            <div className="cr-panel-chips">
              {res.have.map((s) => (
                <span key={s} className="cr-skill is-known">✓ {s}</span>
              ))}
              {res.missing.map((s) => (
                <span key={s} className="cr-skill">{s}</span>
              ))}
            </div>
          )}
          {!ai && res.match !== null && (
            <p className="cr-panel-text">You have {res.match}% of the skills this job asks for.</p>
          )}
          {ai?.is_job && ai.advice && <p className="cr-check-advice">{ai.advice}</p>}
        </div>
      )}
    </section>
  );
}

function Select({ value, onChange, options, label }) {
  return (
    <label className="cr-select">
      <span className="cr-sr">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function Careers() {
  const [tab, setTab] = useState("jobs");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [field, setField] = useState("all");
  const [work, setWork] = useState("all");
  const [level, setLevel] = useState("all");
  const [posted, setPosted] = useState("all");
  const [minMatch, setMinMatch] = useState("all");
  const [sort, setSort] = useState("new");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [result, setResult] = useState({ key: "", rows: [], total: 0, error: null });
  const [stats, setStats] = useState(null);
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [mySkills, setMySkills] = useState(() => new Set());
  const [userId, setUserId] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [ready, setReady] = useState(null);

  const skillList = useMemo(() => [...mySkills].sort(), [mySkills]);
  const key = useMemo(
    () => JSON.stringify([tab, query, field, work, level, posted, minMatch, sort, limit, skillList]),
    [tab, query, field, work, level, posted, minMatch, sort, limit, skillList]
  );
  const loading = result.key !== key;

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setLimit(PAGE_SIZE);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  // stats for the strip and side panel
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.rpc("careers_stats");
      if (!alive || !data) return;
      setStats({ ...data, updated: data.updated_at ? ageLabel(data.updated_at, Date.now()) : null });
    })();
    return () => {
      alive = false;
    };
  }, []);

  // user: saved jobs, alert setting, skills learned on DevUp
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id ?? null;
      if (!alive || !uid) return;
      setUserId(uid);

      const [savedRes, profRes, doneRes, certRes, projRes] = await Promise.all([
        supabase.from("saved_items").select("item_id").eq("user_id", uid).eq("item_type", "job"),
        supabase
          .from("profiles")
          .select("notification_prefs, fields, github_url, linkedin_url, career_checklist")
          .eq("id", uid)
          .maybeSingle(),
        selectAll(() =>
          supabase
            .from("user_progress")
            .select("lesson_id, lessons(stage_id, stages(title))")
            .eq("user_id", uid)
            .not("completed_at", "is", null)
            .order("lesson_id"),
        ),
        supabase.from("certificates").select("id", { count: "exact", head: true }).eq("user_id", uid).is("revoked_at", null),
        supabase.from("project_submissions").select("id", { count: "exact", head: true }).eq("user_id", uid),
      ]);
      if (!alive) return;
      if (savedRes.data) setSavedIds(new Set(savedRes.data.map((r) => r.item_id)));
      const prof = profRes.data || {};
      setPrefs(prof.notification_prefs || {});
      setReady({
        fields: prof.fields || [],
        github: Boolean(prof.github_url),
        linkedin: Boolean(prof.linkedin_url),
        certs: certRes.count || 0,
        projects: projRes.count || 0,
        manual: prof.career_checklist || {},
      });

      const doneByStage = {};
      const titles = {};
      for (const r of doneRes.data || []) {
        const sid = r.lessons?.stage_id;
        if (!sid) continue;
        doneByStage[sid] = (doneByStage[sid] || 0) + 1;
        titles[sid] = r.lessons.stages?.title || "";
      }
      const stageIds = Object.keys(doneByStage);
      if (!stageIds.length) return;
      const { data: all } = await supabase.from("lessons").select("stage_id").in("stage_id", stageIds);
      if (!alive) return;
      const totalByStage = {};
      for (const l of all || []) totalByStage[l.stage_id] = (totalByStage[l.stage_id] || 0) + 1;
      const skills = new Set();
      for (const sid of stageIds) {
        if (doneByStage[sid] * 2 < (totalByStage[sid] || 1)) continue; // at least half the stage done
        for (const [re, list] of STAGE_SKILLS) if (re.test(titles[sid])) list.forEach((s) => skills.add(s));
      }
      setMySkills(skills);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // job list
  useEffect(() => {
    let alive = true;
    (async () => {
      const useMatch = skillList.length > 0;
      let q = supabase
        .rpc("search_jobs", { p_skills: skillList }, { count: "exact" })
        .eq("is_internship", tab === "internships");
      if (useMatch && minMatch !== "all") q = q.gte("match", Number(minMatch));
      if (useMatch && sort === "match") q = q.order("match", { ascending: false, nullsFirst: false });
      q = q.order("posted_at", { ascending: false }).range(0, limit - 1);
      if (field !== "all") q = q.contains("fields", [field]);
      if (work !== "all") q = q.eq("work_type", work);
      if (tab === "jobs" && level !== "all") q = q.eq("level", level);
      if (posted !== "all") {
        const since = new Date(Date.now() - Number(posted) * 86400000).toISOString();
        q = q.gte("posted_at", since);
      }
      if (query) {
        const safe = query.replace(/[%,()*]/g, " ");
        q = q.or(`title.ilike.%${safe}%,company.ilike.%${safe}%,location.ilike.%${safe}%`);
      }
      const { data, count, error } = await q;
      if (!alive) return;
      const now = Date.now();
      const rows = (data || []).map((j) => ({ ...j, age: ageLabel(j.posted_at, now) }));
      setResult({ key, rows, total: count || 0, error: error ? error.message : null });
    })();
    return () => {
      alive = false;
    };
  }, [key, tab, query, field, work, level, posted, minMatch, sort, limit, skillList]);

  const resetPaging = (setter) => (v) => {
    setter(v);
    setLimit(PAGE_SIZE);
  };

  async function toggleSave(job) {
    if (!userId) return;
    const isSaved = savedIds.has(job.id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.delete(job.id);
      else next.add(job.id);
      return next;
    });
        const { error } = isSaved
      ? await supabase.from("saved_items").delete().eq("user_id", userId).eq("item_type", "job").eq("item_id", job.id)
      : await supabase.from("saved_items").insert({
          user_id: userId,
          item_type: "job",
          item_id: job.id,
          title: job.title,
          description: [job.company, job.location].filter(Boolean).join(" · "),
          field: job.fields[0] || null,
          link: job.apply_url,
        });
    if (error) {
      // undo the button state if the database refused
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(job.id);
        else next.delete(job.id);
        return next;
      });
    }
  }

  async function toggleReady(id) {
    if (!userId || !ready) return;
    const manual = { ...ready.manual, [id]: !ready.manual[id] };
    setReady({ ...ready, manual });
    await supabase.from("profiles").update({ career_checklist: manual }).eq("id", userId);
  }

  async function toggleAlerts() {
    if (!userId || !prefs) return;
    const next = { ...prefs, jobs: prefs.jobs === false };
    setPrefs(next);
    await supabase.from("profiles").update({ notification_prefs: next }).eq("id", userId);
  }

  const rows = result.rows;
  const total = result.total;
  const alertsOn = prefs ? prefs.jobs !== false : false;
  const topSkills = stats?.top_skills || [];
  const maxSkill = topSkills[0]?.count || 1;

  return (
    <Sidebar>
      <div className="cr-page">
        <header className="cr-header">
          <div>
            <h1>Careers</h1>
            <p>Real, active tech jobs and internships from trusted job boards, refreshed every few hours.</p>
          </div>
          {stats?.updated && <span className="cr-updated">Updated {stats.updated}</span>}
        </header>

        {stats && (
          <div className="cr-stats">
            <div className="cr-stat">
              <strong>{stats.total}</strong>
              <span>Active jobs</span>
            </div>
            <div className="cr-stat">
              <strong>{stats.internships}</strong>
              <span>Internships</span>
            </div>
            <div className="cr-stat">
              <strong>{stats.remote}</strong>
              <span>Remote</span>
            </div>
            <div className="cr-stat">
              <strong>{stats.today}</strong>
              <span>New in 24 hours</span>
            </div>
          </div>
        )}

        <nav className="cr-tabs" role="tablist">
          {[
            ["jobs", "Jobs"],
            ["internships", "Internships"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`cr-tab${tab === id ? " is-active" : ""}`}
              onClick={() => {
                setTab(id);
                setLimit(PAGE_SIZE);
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="cr-layout">
          <main className="cr-main">
            <div className="cr-filters">
              <input
                className="cr-search"
                type="search"
                placeholder="Search title, company or city"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <FilterSelect label="Field" value={field} onChange={resetPaging(setField)} options={FIELDS.map(([value, label]) => ({ value, label }))} />
              <Select label="Work type" value={work} onChange={resetPaging(setWork)} options={WORK} />
              {tab === "jobs" && <Select label="Level" value={level} onChange={resetPaging(setLevel)} options={LEVELS} />}
              <Select label="Posted" value={posted} onChange={resetPaging(setPosted)} options={POSTED} />
              {mySkills.size > 0 && (
                <>
                  <Select label="Match" value={minMatch} onChange={resetPaging(setMinMatch)} options={MATCH} />
                  <Select label="Sort" value={sort} onChange={resetPaging(setSort)} options={SORT} />
                </>
              )}
            </div>

            <p className="cr-count">
              {loading && !rows.length ? "Loading…" : `${total} ${tab === "internships" ? "internships" : "jobs"} found`}
            </p>

            {result.error && <p className="cr-empty">Could not load jobs. Please try again later.</p>}
            {!loading && !result.error && rows.length === 0 && (
              <p className="cr-empty">No results for these filters. Try a different field or time range.</p>
            )}

            <div className={`cr-list${loading ? " is-loading" : ""}`}>
              {rows.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  saved={savedIds.has(job.id)}
                  onSave={toggleSave}
                  mySkills={mySkills}
                  open={openId === job.id}
                  onToggle={(id) => setOpenId((cur) => (cur === id ? null : id))}
                />
              ))}
            </div>

            {rows.length < total && (
              <button
                type="button"
                className="cr-btn cr-btn-ghost cr-more"
                disabled={loading}
                onClick={() => setLimit((l) => l + PAGE_SIZE)}
              >
                {loading ? "Loading…" : "Load more"}
              </button>
            )}
          </main>

          <aside className="cr-aside">
            <section className="cr-panel">
              <h3>Your skill match</h3>
              {mySkills.size ? (
                <>
                  <p className="cr-panel-text">
                    You know <b>{mySkills.size}</b> job skills from DevUp. Each job shows how many of its skills you already have.
                  </p>
                  <div className="cr-panel-chips">
                    {[...mySkills].map((s) => (
                      <span key={s} className="cr-skill is-known">
                        {s}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <p className="cr-panel-text">
                  Finish stages in your roadmap and jobs will show how well they match your skills.{" "}
                  <Link to="/lessons">Go to lessons</Link>
                </p>
              )}
            </section>

            <CheckJob mySkills={mySkills} loggedIn={Boolean(userId)} />

            {ready && <JobReady ready={ready} skillCount={mySkills.size} onToggle={toggleReady} />}

            {topSkills.length > 0 && (
              <section className="cr-panel">
                <h3>Trending skills</h3>
                <ul className="cr-bars">
                  {topSkills.map((s) => (
                    <li key={s.name}>
                      <div className="cr-bar-label">
                        <span>
                          {mySkills.has(s.name) ? "✓ " : ""}
                          {s.name}
                        </span>
                        <b>{s.count}</b>
                      </div>
                      <div className="cr-bar">
                        <i style={{ width: `${(s.count / maxSkill) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {userId && prefs && (
              <section className="cr-panel cr-alerts">
                <div>
                  <h3>Job alerts</h3>
                  <p className="cr-panel-text">Get a notification when new jobs appear in your fields.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={alertsOn}
                  className={`cr-switch${alertsOn ? " is-on" : ""}`}
                  onClick={toggleAlerts}
                >
                  <span />
                </button>
              </section>
            )}
          </aside>
        </div>
      </div>
    </Sidebar>
  );
}
import { useEffect, useMemo, useState } from "react";
import Sidebar from "../Sidebar";
import { supabase } from "../../supabaseclient";
import "./Careers.css";

const PAGE_SIZE = 30;

const FIELDS = [
  ["all", "All fields"],
  ["Web", "Web"],
  ["Backend", "Backend"],
  ["Mobile", "Mobile"],
  ["Cybersecurity", "Cybersecurity"],
  ["Data", "Data"],
  ["Artificial Intelligence", "AI"],
  ["DevOps & Cloud", "DevOps & Cloud"],
];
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
const SOURCES = {
  arbeitnow: { name: "Arbeitnow", url: "https://www.arbeitnow.com" },
  remoteok: { name: "Remote OK", url: "https://remoteok.com" },
};
const WORK_LABEL = { remote: "Remote", onsite: "On-site", hybrid: "Hybrid" };
const FIELD_SHORT = { "Artificial Intelligence": "AI" };

const PREP = [
  {
    id: "interview",
    title: "Interview",
    text: "How tech interviews work, the questions recruiters ask and how to answer them with clear stories.",
    links: [
      ["Behavioral questions", "The most common behavioral questions at tech companies", "https://www.techinterviewhandbook.org/behavioral-questions/"],
      ["Behavioral interviews", "How to prepare stories and answer with the STAR method", "https://www.techinterviewhandbook.org/behavioral-interview/"],
      ["Questions to ask", "Good questions to ask the interviewer at the end", "https://www.techinterviewhandbook.org/final-questions/"],
      ["Interview formats", "What each round looks like at well-known companies", "https://www.techinterviewhandbook.org/interview-formats/"],
      ["Resume guide", "How to write a resume that passes the first screen", "https://www.techinterviewhandbook.org/resume/"],
    ],
  },
  {
    id: "technical",
    title: "Technical prep",
    text: "Practice the technical questions for your field before the real interview.",
    links: [
      ["Front-end questions", "HTML, CSS and JavaScript questions used in real interviews", "https://h5bp.org/Front-end-Developer-Interview-Questions/"],
      ["Coding interview prep", "Study plan, algorithms cheatsheets and practice order", "https://www.techinterviewhandbook.org/coding-interview-prep/"],
      ["Questions by technology", "Lists of interview questions for Node.js, Python, SQL, Docker, security and more", "https://github.com/DopplerHQ/awesome-interview-questions"],
      ["System design", "How to approach system design rounds", "https://www.techinterviewhandbook.org/system-design/"],
    ],
  },
  {
    id: "soft",
    title: "Soft skills",
    text: "Communication, teamwork and how companies judge these skills during interviews.",
    links: [
      ["How you are evaluated", "What interviewers look for in behavioral rounds", "https://www.techinterviewhandbook.org/behavioral-interview-rubrics/"],
      ["Self introduction", "How to answer 'Tell me about yourself'", "https://www.techinterviewhandbook.org/self-introduction/"],
      ["Negotiation", "How to talk about salary and offers", "https://www.techinterviewhandbook.org/negotiation/"],
    ],
  },
];

function ageLabel(iso, now) {
  const days = Math.floor((now - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function salaryLabel(min, max) {
  const k = (n) => `$${Math.round(n / 1000)}k`;
  if (min && max) return `${k(min)} – ${k(max)}`;
  if (min) return `from ${k(min)}`;
  if (max) return `up to ${k(max)}`;
  return null;
}

function JobCard({ job, saved, onSave }) {
  const src = SOURCES[job.source];
  const salary = salaryLabel(job.salary_min, job.salary_max);
  return (
    <article className="cr-card">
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
        <span className="cr-age">{job.age}</span>
      </div>

      <div className="cr-chips">
        <span className={`cr-chip cr-chip-${job.work_type}`}>{WORK_LABEL[job.work_type]}</span>
        {job.level && <span className="cr-chip">{job.level[0].toUpperCase() + job.level.slice(1)}</span>}
        {job.fields.slice(0, 2).map((f) => (
          <span className="cr-chip cr-chip-field" key={f}>{FIELD_SHORT[f] || f}</span>
        ))}
        {salary && <span className="cr-chip cr-chip-salary">{salary}</span>}
      </div>

      {job.description && <p className="cr-desc">{job.description}</p>}

      <div className="cr-card-foot">
        {src && (
          <a className="cr-source" href={src.url} target="_blank" rel="noopener noreferrer">
            via {src.name}
          </a>
        )}
        <div className="cr-actions">
          <button
            type="button"
            className={`cr-btn cr-btn-ghost${saved ? " is-saved" : ""}`}
            onClick={() => onSave(job)}
          >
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

function Select({ value, onChange, options, label }) {
  return (
    <label className="cr-select">
      <span className="cr-sr">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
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
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [result, setResult] = useState({ key: "", rows: [], total: 0, error: null });
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [userId, setUserId] = useState(null);

  const key = useMemo(
    () => JSON.stringify([tab, query, field, work, level, posted, limit]),
    [tab, query, field, work, level, posted, limit]
  );
  const loading = tab !== "prep" && result.key !== key;

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setLimit(PAGE_SIZE);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id ?? null;
      if (!alive || !uid) return;
      setUserId(uid);
      const { data: rows } = await supabase
        .from("saved_items")
        .select("item_id")
        .eq("user_id", uid)
        .eq("item_type", "job");
      if (alive && rows) setSavedIds(new Set(rows.map((r) => r.item_id)));
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (tab === "prep") return undefined;
    let alive = true;
    (async () => {
      let q = supabase
        .from("jobs")
        .select(
          "id, source, title, company, company_logo, location, work_type, level, fields, salary_min, salary_max, description, apply_url, posted_at",
          { count: "exact" }
        )
        .eq("is_internship", tab === "internships")
        .order("posted_at", { ascending: false })
        .range(0, limit - 1);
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
  }, [key, tab, query, field, work, level, posted, limit]);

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
    if (isSaved) {
      await supabase.from("saved_items").delete().eq("user_id", userId).eq("item_type", "job").eq("item_id", job.id);
    } else {
      await supabase.from("saved_items").insert({
        user_id: userId,
        item_type: "job",
        item_id: job.id,
        title: job.title,
        description: [job.company, job.location].filter(Boolean).join(" · "),
        field: job.fields[0] || null,
        link: job.apply_url,
      });
    }
  }

  const rows = result.rows;
  const total = result.total;

  return (
    <Sidebar>
      <div className="cr-page">
        <header className="cr-header">
          <h1>Careers</h1>
          <p>Real, active tech jobs and internships, updated every day, plus guides to get ready for interviews.</p>
        </header>

        <nav className="cr-tabs" role="tablist">
          {[
            ["jobs", "Jobs"],
            ["internships", "Internships"],
            ["prep", "Preparation"],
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

        {tab === "prep" ? (
          <div className="cr-prep">
            {PREP.map((sec) => (
              <section className="cr-prep-sec" key={sec.id}>
                <h2>{sec.title}</h2>
                <p className="cr-prep-text">{sec.text}</p>
                <div className="cr-prep-grid">
                  {sec.links.map(([title, desc, url]) => (
                    <a className="cr-prep-card" key={url} href={url} target="_blank" rel="noopener noreferrer">
                      <strong>{title}</strong>
                      <span>{desc}</span>
                      <em>{new URL(url).hostname.replace(/^www\./, "")}</em>
                    </a>
                  ))}
                </div>
              </section>
            ))}
            <p className="cr-note">
              Guides by Tech Interview Handbook (MIT), h5bp Front-end Interview Questions (MIT) and the
              awesome-interview-questions list. Links open the original pages.
            </p>
          </div>
        ) : (
          <>
            <div className="cr-filters">
              <input
                className="cr-search"
                type="search"
                placeholder="Search title, company or city"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select label="Field" value={field} onChange={resetPaging(setField)} options={FIELDS} />
              <Select label="Work type" value={work} onChange={resetPaging(setWork)} options={WORK} />
              {tab === "jobs" && (
                <Select label="Level" value={level} onChange={resetPaging(setLevel)} options={LEVELS} />
              )}
              <Select label="Posted" value={posted} onChange={resetPaging(setPosted)} options={POSTED} />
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
                <JobCard key={job.id} job={job} saved={savedIds.has(job.id)} onSave={toggleSave} />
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
          </>
        )}
      </div>
    </Sidebar>
  );
}
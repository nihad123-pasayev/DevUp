import { useEffect, useState } from "react";
import Page from "../Page";
import { runRpc, useRpc, when } from "../useRpc";

const TYPES = ["book", "website", "video", "tool", "cheatsheet", "practice"];
const FIELDS = ["Web", "Backend", "Mobile", "Cybersecurity", "Data", "Artificial Intelligence", "DevOps & Cloud"];
const LANGUAGES = [["en", "English"], ["az", "Azərbaycanca"], ["tr", "Türkçe"], ["ru", "Русский"]];
const PRICES = ["Free", "Free plan", "Paid"];
const EMPTY = { id: null, type: "website", title: "", author: "", description: "", fields: [], language: "en", price: "Free", url: "" };

function Form({ start, onDone, onCancel }) {
  const [v, setV] = useState(start);
  const [busy, setBusy] = useState(false);
  const set = (name) => (e) => setV({ ...v, [name]: e.target.value });
  const toggle = (f) => setV({ ...v, fields: v.fields.includes(f) ? v.fields.filter((x) => x !== f) : [...v.fields, f] });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const r = await runRpc("admin_save_resource", {
      p_id: v.id, p_type: v.type, p_title: v.title, p_author: v.author ?? "", p_description: v.description ?? "",
      p_fields: v.fields, p_language: v.language, p_price: v.price, p_url: v.url, p_suggestion: v.suggestion ?? null,
    });
    setBusy(false);
    if (r.ok) onDone();
  }

  // a resource imported in another language keeps it
  const languages = LANGUAGES.some(([id]) => id === v.language) ? LANGUAGES : [...LANGUAGES, [v.language, v.language]];

  return (
    <form className="ad-card ad-form" onSubmit={save}>
      <h2>{v.id ? "Edit resource" : v.suggestion ? "Add the suggestion" : "New resource"}</h2>
      <label>
        Link
        <input type="url" required value={v.url} onChange={set("url")} />
      </label>
      <label>
        Title
        <input required minLength={2} maxLength={200} value={v.title} onChange={set("title")} />
      </label>
      <label>
        Author (optional)
        <input maxLength={200} value={v.author ?? ""} onChange={set("author")} />
      </label>
      <label>
        Description
        <textarea rows={3} maxLength={1000} value={v.description ?? ""} onChange={set("description")} />
      </label>
      <div className="ad-tools">
        <select aria-label="Type" value={v.type} onChange={set("type")}>
          {TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select aria-label="Language" value={v.language} onChange={set("language")}>
          {languages.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Price" value={v.price} onChange={set("price")}>
          {PRICES.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
      <div className="ad-chips" role="group" aria-label="Fields">
        {FIELDS.map((f) => (
          <button type="button" key={f} className={v.fields.includes(f) ? "on" : ""} aria-pressed={v.fields.includes(f)} onClick={() => toggle(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="ad-tools">
        <button type="submit" className="ad-primary" disabled={busy}>{busy ? "Saving..." : "Save"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function Resources() {
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(null);
  const state = useRpc("admin_resources", { p_q: q });

  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  async function run(name, args) {
    const r = await runRpc(name, args);
    if (r.ok) state.reload();
  }

  const open = (values) => {
    setForm({ ...EMPTY, ...values, key: values.id ?? values.suggestion ?? "new" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const done = () => {
    setForm(null);
    state.reload();
  };

  return (
    <Page title="Resources" text="Add, edit and hide what learners see on the Resources page." state={state}>
      {form ? (
        <Form key={form.key} start={form} onDone={done} onCancel={() => setForm(null)} />
      ) : (
        <div className="ad-tools">
          <button type="button" className="ad-primary" onClick={() => open({})}>Add resource</button>
        </div>
      )}

      {(state.data?.suggestions ?? []).map((s) => (
        <article className="ad-card" key={s.id}>
          <h2>Suggested {s.type}</h2>
          <p className="ad-pre">{s.description}</p>
          {/^https?:\/\//i.test(s.url) && <a href={s.url} target="_blank" rel="noreferrer">{s.url}</a>}
          <p className="ad-mute">{s.user_name || "User"} · {when(s.created_at)}</p>
          <div className="ad-tools">
            <button type="button" className="ad-primary" onClick={() => open({ suggestion: s.id, url: s.url, description: s.description, type: TYPES.includes(s.type) ? s.type : "website" })}>
              Add to site
            </button>
            <button type="button" onClick={() => window.confirm("Reject this suggestion?") && run("admin_reject_suggestion", { p_id: s.id })}>
              Reject
            </button>
          </div>
        </article>
      ))}

      <div className="ad-tools">
        <input className="ad-search" type="search" aria-label="Search resources" placeholder="Search by title or link" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <section className="ad-card">
        <h2>{q ? "Search results" : "Newest"} (up to 30)</h2>
        {(state.data?.rows ?? []).map((r) => (
          <div className="ad-row" key={r.id}>
            <span>
              <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
              <br />
              <small className="ad-mute">{r.type} · {r.language}{r.is_active ? "" : " · hidden"}</small>
            </span>
            <span className="ad-tools">
              <button type="button" onClick={() => open(r)}>Edit</button>
              <button type="button" onClick={() => run("admin_set_resource", { p_id: r.id, p_active: !r.is_active })}>
                {r.is_active ? "Hide" : "Show"}
              </button>
            </span>
          </div>
        ))}
        {!state.data?.rows?.length && <p className="ad-mute">Nothing found.</p>}
      </section>
    </Page>
  );
}

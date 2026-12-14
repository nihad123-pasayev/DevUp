import { useEffect, useState } from "react";
import Page from "../Page";
import { runRpc, useRpc } from "../useRpc";

const FIELDS = ["Web", "Backend", "Mobile", "Cybersecurity", "Data", "Artificial Intelligence", "DevOps & Cloud"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const EMPTY = { id: null, title: "", field: "Web", level: "Beginner", summary: "", features: [], bonus: [], source_url: "" };

const lines = (text) => text.split("\n").map((s) => s.trim()).filter(Boolean);

function Form({ start, onDone, onCancel }) {
  const [v, setV] = useState({ ...start, features: (start.features ?? []).join("\n"), bonus: (start.bonus ?? []).join("\n") });
  const [busy, setBusy] = useState(false);
  const set = (name) => (e) => setV({ ...v, [name]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const r = await runRpc("admin_save_idea", {
      p_id: v.id, p_title: v.title, p_field: v.field, p_level: v.level, p_summary: v.summary,
      p_features: lines(v.features), p_bonus: lines(v.bonus), p_url: v.source_url ?? "",
    });
    setBusy(false);
    if (r.ok) onDone();
  }

  return (
    <form className="ad-card ad-form" onSubmit={save}>
      <h2>{v.id ? "Edit idea" : "New idea"}</h2>
      <label>
        Title
        <input required minLength={2} maxLength={120} value={v.title} onChange={set("title")} />
      </label>
      <div className="ad-tools">
        <select aria-label="Field" value={v.field} onChange={set("field")}>
          {FIELDS.map((f) => <option key={f}>{f}</option>)}
        </select>
        <select aria-label="Level" value={v.level} onChange={set("level")}>
          {LEVELS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </div>
      <label>
        Description
        <textarea rows={4} required minLength={10} maxLength={2000} value={v.summary} onChange={set("summary")} />
      </label>
      <label>
        Features (one per line)
        <textarea rows={5} value={v.features} onChange={set("features")} />
      </label>
      <label>
        Bonus tasks (optional, one per line)
        <textarea rows={3} value={v.bonus} onChange={set("bonus")} />
      </label>
      <label>
        Source link (optional)
        <input type="url" value={v.source_url ?? ""} onChange={set("source_url")} />
      </label>
      <div className="ad-tools">
        <button type="submit" className="ad-primary" disabled={busy}>{busy ? "Saving..." : "Save"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function ProjectIdeas() {
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(null);
  const state = useRpc("admin_ideas", { p_q: q });

  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const open = (values) => {
    setForm({ ...EMPTY, ...values });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const done = () => {
    setForm(null);
    state.reload();
  };

  async function remove(row) {
    if (!window.confirm(`Delete "${row.title}"?`)) return;
    const r = await runRpc("admin_delete_idea", { p_id: row.id });
    if (r.ok) state.reload();
  }

  return (
    <Page title="Project ideas" text="The ideas learners see on the Projects page." state={state}>
      {form ? (
        <Form key={form.id ?? "new"} start={form} onDone={done} onCancel={() => setForm(null)} />
      ) : (
        <div className="ad-tools">
          <button type="button" className="ad-primary" onClick={() => open({})}>Add idea</button>
        </div>
      )}
      <div className="ad-tools">
        <input className="ad-search" type="search" aria-label="Search ideas" placeholder="Search by title" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <section className="ad-card">
        <h2>{q ? "Search results" : "Newest"} (up to 30)</h2>
        {(state.data ?? []).map((r) => (
          <div className="ad-row" key={r.id}>
            <span>
              {r.title}
              <br />
              <small className="ad-mute">{r.field} · {r.level}</small>
            </span>
            <span className="ad-tools">
              <button type="button" onClick={() => open(r)}>Edit</button>
              <button type="button" onClick={() => remove(r)}>Delete</button>
            </span>
          </div>
        ))}
        {!state.data?.length && <p className="ad-mute">Nothing found.</p>}
      </section>
    </Page>
  );
}

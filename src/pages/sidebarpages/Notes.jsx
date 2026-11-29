import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeHighlight from "rehype-highlight";
import Sidebar from "../Sidebar";
import { supabase } from "/src/supabaseclient.js";
import { Link, useSearchParams } from "react-router-dom";
import "./Notes.css";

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
const NOTE_FIELDS = FIELDS.slice(1);
const NOTE_COLUMNS =
  "id, title, content, field, pinned, lesson_id, updated_at, lesson:lessons(id, title)";
const DRAFT_KEY = "devup-note-draft";

const FIELD_COLORS = {
  Web: "#0b72f5",
  Backend: "#4f5bd5",
  Mobile: "#0f8b8d",
  Cybersecurity: "#c2410c",
  Data: "#15803d",
  "Artificial Intelligence": "#7c3aed",
  "DevOps & Cloud": "#475569",
};

const SORTS = [
  { value: "new", label: "Recently edited" },
  { value: "old", label: "Oldest first" },
  { value: "az", label: "A to Z" },
];

function fieldStyle(name) {
  return { "--field": FIELD_COLORS[name] ?? "#475569" };
}

function formatDate(date) {
  return new Date(date).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// "```js\ncode```" -> "code" (removes the language line and the last newline)
function stripLang(code) {
  return code.replace(/^[\w+#.-]*\n/, "").replace(/\n$/, "");
}

// Card preview: plain text, markdown marks removed
function previewText(content) {
  return content
    .split("```")
    .map((part, i) => (i % 2 === 1 ? stripLang(part) : part))
    .join(" ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function nodeText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  return nodeText(node.props?.children);
}

function readDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && (d.title || d.content) ? d : null;
  } catch {
    return null;
  }
}

function writeDraft(form) {
  try {
    if (form.title || form.content) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } else {
      localStorage.removeItem(DRAFT_KEY);
    }
  } catch {
    // storage unavailable: drafts are optional
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

function downloadNote(note) {
  const text = `# ${note.title}\n\n${note.content}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download =
    (note.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "note") + ".md";
  link.click();
  URL.revokeObjectURL(url);
}

// Code block with language label and a Copy button
function CodeBlock({ children }) {
  const [copied, setCopied] = useState(false);
  const className = children?.props?.className ?? "";
  const lang = (className.match(/language-([\w+#-]+)/) || [])[1];

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        nodeText(children).replace(/\n$/, ""),
      );
      setCopied(true);
    } catch {
      // clipboard blocked: nothing to do
    }
  }

  return (
    <div className="notes-codeblock">
      <div className="notes-code-bar">
        <span>{lang ?? "code"}</span>
        <button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="notes-code">{children}</pre>
    </div>
  );
}

const MD_COMPONENTS = { pre: CodeBlock };
const REMARK_PLUGINS = [remarkGfm, remarkBreaks];
const REHYPE_PLUGINS = [[rehypeHighlight, { ignoreMissing: true }]];

export default function Notes() {
  const [user, setUser] = useState(null);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [field, setField] = useState("All fields");
  const [sort, setSort] = useState("new");
  // ?lesson=<id> shows only the notes taken in that lesson
  const [params, setParams] = useSearchParams();
  const lessonFilter = params.get("lesson");

  // modal: null | { mode: "view" | "new" | "edit", note }
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({
    field: NOTE_FIELDS[0],
    title: "",
    content: "",
  });
  const [draftRestored, setDraftRestored] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const modalOpen = modal !== null;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data?.user ?? null));
  }, []);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("notes")
      .select(NOTE_COLUMNS)
      .order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        setNotes(!error && data ? data : []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  // Escape closes the modal
  useEffect(() => {
    if (!modalOpen) return;
    function onKey(e) {
      if (e.key === "Escape") {
        setModal(null);
        setConfirmDelete(false);
        setFormError("");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  function closeModal() {
    setModal(null);
    setConfirmDelete(false);
    setFormError("");
  }

  function openView(note) {
    setFormError("");
    setConfirmDelete(false);
    setModal({ mode: "view", note });
  }

  function openNew() {
    const draft = readDraft();
    setForm(
      draft
        ? {
            field: NOTE_FIELDS.includes(draft.field)
              ? draft.field
              : NOTE_FIELDS[0],
            title: draft.title ?? "",
            content: draft.content ?? "",
          }
        : {
            field: field === "All fields" ? NOTE_FIELDS[0] : field,
            title: "",
            content: "",
          },
    );
    setDraftRestored(Boolean(draft));
    setFormError("");
    setConfirmDelete(false);
    setModal({ mode: "new", note: null });
  }

  function openEdit(note) {
    setForm({
      // old notes with a field that no longer exists fall back to the first one
      field: NOTE_FIELDS.includes(note.field) ? note.field : NOTE_FIELDS[0],
      title: note.title,
      content: note.content,
    });
    setDraftRestored(false);
    setFormError("");
    setModal({ mode: "edit", note });
  }

  function updateForm(patch) {
    const next = { ...form, ...patch };
    setForm(next);
    setFormError("");
    if (modal?.mode === "new") writeDraft(next);
  }

  function discardDraft() {
    clearDraft();
    setForm({
      field: field === "All fields" ? NOTE_FIELDS[0] : field,
      title: "",
      content: "",
    });
    setDraftRestored(false);
  }

  async function submitNote(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      setFormError("Enter a title and your note.");
      return;
    }
    if (!user) {
      setFormError("Log in to add notes.");
      return;
    }
    const payload = {
      field: form.field,
      title: form.title.trim(),
      content: form.content.trim(),
    };

    setBusy(true);
    if (modal.mode === "edit") {
      const { data, error } = await supabase
        .from("notes")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", modal.note.id)
        .select(NOTE_COLUMNS);
      setBusy(false);
      if (error || !data?.length) {
        setFormError("Couldn't save the changes. Try again.");
        return;
      }
      setFormError("");
      setModal({ mode: "view", note: data[0] });
    } else {
      const { error } = await supabase
        .from("notes")
        .insert({ user_id: user.id, ...payload });
      setBusy(false);
      if (error) {
        setFormError("Couldn't save the note. Try again.");
        return;
      }
      clearDraft();
      closeModal();
    }
    setRefreshKey((k) => k + 1);
  }

  async function togglePin(note) {
    setBusy(true);
    const { data, error } = await supabase
      .from("notes")
      .update({ pinned: !note.pinned })
      .eq("id", note.id)
      .select(NOTE_COLUMNS);
    setBusy(false);
    if (error || !data?.length) {
      setFormError("Couldn't update the pin. Try again.");
      return;
    }
    setFormError("");
    setModal({ mode: "view", note: data[0] });
    setRefreshKey((k) => k + 1);
  }

  async function deleteNote() {
    setBusy(true);
    const { data, error } = await supabase
      .from("notes")
      .delete()
      .eq("id", modal.note.id)
      .select("id");
    setBusy(false);
    if (error || !data?.length) {
      setFormError("Couldn't delete the note. Try again.");
      return;
    }
    closeModal();
    setRefreshKey((k) => k + 1);
  }

  function clearFilters() {
    setQuery("");
    setField("All fields");
    setParams({});
  }

  const counts = { "All fields": notes.length };
  for (const n of notes) counts[n.field] = (counts[n.field] ?? 0) + 1;

  const q = query.trim().toLowerCase();
  const visible = notes
    .filter((n) => {
      const okField = field === "All fields" || n.field === field;
      const okLesson = !lessonFilter || n.lesson_id === lessonFilter;
      const okQuery =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q);
      return okField && okLesson && okQuery;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sort === "az") return a.title.localeCompare(b.title);
      const diff = a.updated_at.localeCompare(b.updated_at);
      return sort === "old" ? diff : -diff;
    });

  const isForm = modal && (modal.mode === "new" || modal.mode === "edit");
  const filterLesson = lessonFilter
    ? notes.find((n) => n.lesson_id === lessonFilter)?.lesson
    : null;

  return (
    <Sidebar>
      <div className="notes-page">
        <header className="notes-header">
          <div>
            <h1>Notes</h1>
            <p>Your private notes while you learn.</p>
          </div>
          <button className="notes-primary" onClick={openNew}>
            + Add note
          </button>
        </header>

        <div className="notes-toolbar">
          <div className="notes-search">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="notes-sort"
            aria-label="Sort notes"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        {lessonFilter && (
          <div className="notes-chip-row">
            <span className="notes-chip">
              Lesson: {filterLesson?.title ?? "this lesson"}
              <button
                type="button"
                aria-label="Clear lesson filter"
                onClick={() => setParams({})}
              >
                ×
              </button>
            </span>
          </div>
        )}
        <div className="notes-tabs" role="tablist">
          {FIELDS.map((f) => (
            <button
              key={f}
              role="tab"
              aria-selected={field === f}
              className={"notes-tab" + (field === f ? " is-active" : "")}
              onClick={() => setField(f)}
            >
              {f}
              {counts[f] > 0 && (
                <span className="notes-count">{counts[f]}</span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <div
            className="notes-grid"
            aria-busy="true"
            aria-label="Loading notes"
          >
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div className="notes-card notes-skel" key={i}>
                <span className="notes-skel-line is-short" />
                <span className="notes-skel-line is-title" />
                <span className="notes-skel-line" />
                <span className="notes-skel-line" />
                <span className="notes-skel-line is-short" />
              </div>
            ))}
          </div>
        ) : notes.length === 0 ? (
          <div className="notes-empty">
            <h2>No notes yet</h2>
            <p className="notes-empty-text">Write your first note.</p>
            <button className="notes-primary notes-empty-btn" onClick={openNew}>
              + Add note
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="notes-empty">
            <h2>No notes here</h2>
            <p className="notes-empty-text">Try a different search or field.</p>
            <button
              className="notes-secondary notes-empty-btn"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="notes-grid">
            {visible.map((n) => (
              <article
                className="notes-card"
                key={n.id}
                style={fieldStyle(n.field)}
                role="button"
                tabIndex={0}
                onClick={() => openView(n)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openView(n);
                  }
                }}
              >
                <div className="notes-card-top">
                  <span className="notes-field">{n.field}</span>
                  {n.pinned && (
                    <svg
                      className="notes-pin"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      role="img"
                      aria-label="Pinned"
                    >
                      <path d="M16 3a1 1 0 0 1 .7 1.7L15.4 6l1.3 5.2 2 2a1 1 0 0 1-.7 1.7h-5v5a1 1 0 0 1-2 0v-5H6a1 1 0 0 1-.7-1.7l2-2L8.6 6 7.3 4.7A1 1 0 0 1 8 3h8Z" />
                    </svg>
                  )}
                </div>
                <h3>{n.title}</h3>
                <p className="notes-preview">{previewText(n.content)}</p>
                {n.lesson && (
                  <span className="notes-lesson">Lesson: {n.lesson.title}</span>
                )}
                <span className="notes-date">
                  Edited {formatDate(n.updated_at)}
                </span>
                {modal.note.lesson && (
                  <Link
                    className="notes-lesson-link"
                    to={`/lessons/lesson/${modal.note.lesson.id}`}
                  >
                    Go to lesson: {modal.note.lesson.title}
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}

        {modal && (
          <div
            className="notes-overlay"
            onMouseDown={() => {
              if (modal.mode === "view") closeModal();
            }}
          >
            <div
              className="notes-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="notes-modal-title"
              style={modal.note ? fieldStyle(modal.note.field) : undefined}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {isForm ? (
                <form
                  onSubmit={submitNote}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.currentTarget.requestSubmit();
                    }
                  }}
                >
                  <div className="notes-modal-head">
                    <h2 id="notes-modal-title">
                      {modal.mode === "edit" ? "Edit note" : "New note"}
                    </h2>
                    <button
                      type="button"
                      className="notes-close"
                      aria-label="Close"
                      onClick={closeModal}
                    >
                      ×
                    </button>
                  </div>

                  {draftRestored && (
                    <p className="notes-hint">
                      Draft restored.{" "}
                      <button type="button" onClick={discardDraft}>
                        Discard draft
                      </button>
                    </p>
                  )}

                  <div className="notes-modal-fields">
                    <label htmlFor="note-field">Field</label>
                    <select
                      id="note-field"
                      value={form.field}
                      onChange={(e) => updateForm({ field: e.target.value })}
                    >
                      {NOTE_FIELDS.map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>

                    <label htmlFor="note-title">Title</label>
                    <input
                      id="note-title"
                      type="text"
                      autoFocus
                      value={form.title}
                      onChange={(e) => updateForm({ title: e.target.value })}
                      placeholder="Functions and scope"
                    />

                    <label htmlFor="note-content">Note</label>
                    <textarea
                      id="note-content"
                      rows={10}
                      value={form.content}
                      onChange={(e) => updateForm({ content: e.target.value })}
                      placeholder="Write in your own words. Markdown works: # heading, **bold**, - list. Wrap code in three backticks (```js) to format it."
                    />
                  </div>

                  {formError && <p className="notes-error">{formError}</p>}
                  <div className="notes-modal-actions">
                    <button
                      type="submit"
                      className="notes-primary"
                      disabled={busy}
                    >
                      {busy ? "Saving..." : "Save note"}
                    </button>
                    <button
                      type="button"
                      className="notes-secondary"
                      onClick={() =>
                        modal.mode === "edit"
                          ? openView(modal.note)
                          : closeModal()
                      }
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="notes-modal-head">
                    <div>
                      <span className="notes-field">{modal.note.field}</span>
                      <h2 id="notes-modal-title">{modal.note.title}</h2>
                      <span className="notes-date">
                        Edited {formatDate(modal.note.updated_at)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="notes-close"
                      aria-label="Close"
                      onClick={closeModal}
                    >
                      ×
                    </button>
                  </div>

                  <div className="notes-body">
                    <ReactMarkdown
                      remarkPlugins={REMARK_PLUGINS}
                      rehypePlugins={REHYPE_PLUGINS}
                      components={MD_COMPONENTS}
                    >
                      {modal.note.content}
                    </ReactMarkdown>
                  </div>

                  {formError && <p className="notes-error">{formError}</p>}
                  {confirmDelete ? (
                    <div className="notes-confirm">
                      <p>Delete this note? This can't be undone.</p>
                      <div className="notes-modal-actions">
                        <button
                          type="button"
                          className="notes-danger"
                          onClick={deleteNote}
                          disabled={busy}
                        >
                          {busy ? "Deleting..." : "Yes, delete"}
                        </button>
                        <button
                          type="button"
                          className="notes-secondary"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="notes-modal-actions">
                      <button
                        type="button"
                        className="notes-primary"
                        onClick={() => openEdit(modal.note)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="notes-secondary"
                        onClick={() => togglePin(modal.note)}
                        disabled={busy}
                      >
                        {modal.note.pinned ? "Unpin" : "Pin"}
                      </button>
                      <button
                        type="button"
                        className="notes-secondary"
                        onClick={() => downloadNote(modal.note)}
                      >
                        Download .md
                      </button>
                      <button
                        type="button"
                        className="notes-secondary notes-delete"
                        onClick={() => setConfirmDelete(true)}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Sidebar>
  );
}

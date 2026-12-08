import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeHighlight from "rehype-highlight";
import { Link, useSearchParams } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "/src/supabaseclient.js";
import "./Notes.css";
import { useT } from "../../i18n/useT";
import { autoFenceCode } from "../autoCode";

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
const VIEW_KEY = "devup-notes-view";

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
  const { t } = useT();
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
          {copied ? t("Copied") : t("Copy")}
        </button>
      </div>
      <pre className="notes-code">{children}</pre>
    </div>
  );
}

const MD_COMPONENTS = { pre: CodeBlock };
const REMARK_PLUGINS = [remarkGfm, remarkBreaks];
const REHYPE_PLUGINS = [[rehypeHighlight, { ignoreMissing: true }]];

function NoteMarkdown({ text }) {
  const { t } = useT();
  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      components={MD_COMPONENTS}
    >
      {autoFenceCode(t(text))}
    </ReactMarkdown>
  );
}

const ICON_PATHS = {
  pin: ["M12 17v5", "M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6Z"],
  download: ["M12 4v11", "m7 11 5 5 5-5", "M5 20h14"],
  edit: ["M4 20h4L19 9l-4-4L4 16v4Z", "m13.5 6.5 4 4"],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13"],
  x: ["M6 6l12 12", "M18 6 6 18"],
  grid: [
    "M4 4h6.5v6.5H4z",
    "M13.5 4H20v6.5h-6.5z",
    "M4 13.5h6.5V20H4z",
    "M13.5 13.5H20V20h-6.5z",
  ],
  list: ["M4 7h16", "M4 12h16", "M4 17h16"],
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export default function Notes() {
  const { t } = useT();
  const [user, setUser] = useState(null);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [field, setField] = useState("All fields");
  const [sort, setSort] = useState("new");
  const [view, setView] = useState(readView);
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
  const [editorTab, setEditorTab] = useState("write");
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
    setEditorTab("write");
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
    setEditorTab("write");
    setFormError("");
    setModal({ mode: "edit", note });
  }

  function changeView(next) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // storage unavailable: the choice just won't be remembered
    }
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
      setFormError(t("Enter a title and your note."));
      return;
    }
    if (!user) {
      setFormError(t("Log in to add notes."));
      return;
    }
    const payload = {
      field: form.field,
      title: form.title.trim(),
      content: autoFenceCode(form.content.trim()),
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
        setFormError(t("Couldn't save the changes. Try again."));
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
        setFormError(t("Couldn't save the note. Try again."));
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
      setFormError(t("Couldn't update the pin. Try again."));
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
      setFormError(t("Couldn't delete the note. Try again."));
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
            <h1>{t("notes.notes")}</h1>
            <p>{t("notes.your_private_notes_while_you")}</p>
          </div>
          <button className="notes-primary" onClick={openNew}>
            {t("notes.add_note")}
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
              aria-label={t("notes.search_notes")}
              placeholder={t("notes.search_notes")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="notes-sort"
            aria-label={t("notes.sort_notes")}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {t(s.label)}
              </option>
            ))}
          </select>
          <div className="notes-view" role="group" aria-label={t("notes.view")}>
            <button
              type="button"
              aria-label={t("notes.grid_view")}
              aria-pressed={view === "grid"}
              className={view === "grid" ? "is-active" : ""}
              onClick={() => changeView("grid")}
            >
              <Icon name="grid" />
            </button>
            <button
              type="button"
              aria-label={t("notes.list_view")}
              aria-pressed={view === "list"}
              className={view === "list" ? "is-active" : ""}
              onClick={() => changeView("list")}
            >
              <Icon name="list" />
            </button>
          </div>
        </div>

        {lessonFilter && (
          <div className="notes-chip-row">
            <span className="notes-chip">
              {t("common.lesson_ref", {
                ref: filterLesson?.title ?? t("notes.this_lesson"),
              })}
              <button
                type="button"
                aria-label={t("notes.clear_lesson_filter")}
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
              {t(f)}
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
            aria-label={t("notes.loading_notes")}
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
            <h2>{t("notes.no_notes_yet")}</h2>
            <p className="notes-empty-text">
              {t("notes.write_your_first_note")}
            </p>
            <button className="notes-primary notes-empty-btn" onClick={openNew}>
              {t("notes.add_note")}
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="notes-empty">
            <h2>{t("notes.no_notes_here")}</h2>
            <p className="notes-empty-text">
              {t("notes.try_a_different_search_or")}
            </p>
            <button
              className="notes-secondary notes-empty-btn"
              onClick={clearFilters}
            >
              {t("notes.clear_filters")}
            </button>
          </div>
        ) : (
          <div className={"notes-grid" + (view === "list" ? " is-list" : "")}>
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
                  <span className="notes-field">{t(n.field)}</span>
                  {n.pinned && (
                    <svg
                      className="notes-pin"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      role="img"
                      aria-label={t("notes.pinned")}
                    >
                      <path d="M16 3a1 1 0 0 1 .7 1.7L15.4 6l1.3 5.2 2 2a1 1 0 0 1-.7 1.7h-5v5a1 1 0 0 1-2 0v-5H6a1 1 0 0 1-.7-1.7l2-2L8.6 6 7.3 4.7A1 1 0 0 1 8 3h8Z" />
                    </svg>
                  )}
                </div>
                <h3>{t(n.title)}</h3>
                <p className="notes-preview">{previewText(n.content)}</p>
                <div className="notes-card-foot">
                  <span className="notes-lesson">
                    {n.lesson
                      ? t("common.lesson_ref", { ref: n.lesson.title })
                      : ""}
                  </span>
                  <span className="notes-date">{formatDate(n.updated_at)}</span>
                </div>
              </article>
            ))}
          </div>
        )}

        {modal && (
          <div
            className={"notes-overlay" + (isForm ? "" : " is-drawer")}
            onMouseDown={() => {
              if (modal.mode === "view") closeModal();
            }}
          >
            <div
              className={"notes-modal" + (isForm ? "" : " is-drawer")}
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
                      {modal.mode === "edit" ? t("Edit note") : t("New note")}
                    </h2>
                    <button
                      type="button"
                      className="notes-close"
                      aria-label={t("notes.close")}
                      onClick={closeModal}
                    >
                      {t("notes.text")}
                    </button>
                  </div>

                  {draftRestored && (
                    <p className="notes-hint">
                      {t("notes.draft_restored")}{" "}
                      <button type="button" onClick={discardDraft}>
                        {t("notes.discard_draft")}
                      </button>
                    </p>
                  )}

                  <div className="notes-modal-fields">
                    <label htmlFor="note-field">{t("notes.field")}</label>
                    <select
                      id="note-field"
                      value={form.field}
                      onChange={(e) => updateForm({ field: e.target.value })}
                    >
                      {NOTE_FIELDS.map((f) => (
                        <option key={f}>{t(f)}</option>
                      ))}
                    </select>

                    <label htmlFor="note-title">{t("notes.title")}</label>
                    <input
                      id="note-title"
                      type="text"
                      autoFocus
                      value={form.title}
                      onChange={(e) => updateForm({ title: e.target.value })}
                      placeholder={t("notes.functions_and_scope")}
                    />

                    <div
                      className="notes-etabs"
                      role="tablist"
                      aria-label={t("notes.note_editor")}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={editorTab === "write"}
                        className={editorTab === "write" ? "is-active" : ""}
                        onClick={() => setEditorTab("write")}
                      >
                        {t("notes.write")}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={editorTab === "preview"}
                        className={editorTab === "preview" ? "is-active" : ""}
                        onClick={() => setEditorTab("preview")}
                      >
                        {t("notes.preview")}
                      </button>
                    </div>
                    {editorTab === "write" ? (
                      <textarea
                        id="note-content"
                        aria-label={t("notes.note")}
                        rows={10}
                        value={form.content}
                        onChange={(e) =>
                          updateForm({ content: e.target.value })
                        }
                        placeholder={t("notes.write_in_your_own_words")}
                      />
                    ) : (
                      <div className="notes-preview-box notes-body">
                        {form.content.trim() ? (
                          <NoteMarkdown text={form.content} />
                        ) : (
                          <p className="notes-muted">
                            {t("notes.nothing_to_preview_yet")}
                          </p>
                        )}
                      </div>
                    )}
                    <details className="notes-help">
                      <summary>{t("notes.how_to_format")}</summary>
                      <ul>
                        <li>{t("notes.help_codeblock")}</li>
                        <li>
                          {t("notes.help_inline")} <code>`const x`</code>.
                        </li>
                        <li>
                          <code>## Heading</code>, <code>**bold**</code>,{" "}
                          <code>- list item</code>, <code>&gt; quote</code>.
                        </li>
                        <li>{t("notes.use_the_preview_tab_to")}</li>
                      </ul>
                    </details>
                    <p className="notes-tip">
                      {t("notes.markdown_works_ctrl_enter_saves")}
                    </p>
                  </div>

                  {formError && <p className="notes-error">{t(formError)}</p>}
                  <div className="notes-modal-actions">
                    <button
                      type="submit"
                      className="notes-primary"
                      disabled={busy}
                    >
                      {busy ? t("Saving...") : t("Save note")}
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
                      {t("notes.cancel")}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="notes-drawer-top">
                    <span className="notes-field">{t(modal.note.field)}</span>
                    <div className="notes-icons">
                      <button
                        type="button"
                        className={
                          "notes-icon-btn" + (modal.note.pinned ? " is-on" : "")
                        }
                        aria-label={modal.note.pinned ? t("Unpin") : t("Pin")}
                        title={modal.note.pinned ? t("Unpin") : t("Pin")}
                        onClick={() => togglePin(modal.note)}
                        disabled={busy}
                      >
                        <Icon name="pin" />
                      </button>
                      <button
                        type="button"
                        className="notes-icon-btn"
                        aria-label={t("notes.download")}
                        title={t("notes.download_as_md")}
                        onClick={() => downloadNote(modal.note)}
                      >
                        <Icon name="download" />
                      </button>
                      <button
                        type="button"
                        className="notes-icon-btn"
                        aria-label={t("notes.edit")}
                        title={t("notes.edit")}
                        onClick={() => openEdit(modal.note)}
                      >
                        <Icon name="edit" />
                      </button>
                      <button
                        type="button"
                        className="notes-icon-btn is-danger"
                        aria-label={t("notes.delete")}
                        title={t("notes.delete")}
                        onClick={() => setConfirmDelete(true)}
                      >
                        <Icon name="trash" />
                      </button>
                      <button
                        type="button"
                        className="notes-icon-btn is-plain"
                        aria-label={t("notes.close")}
                        title={t("notes.close")}
                        onClick={closeModal}
                      >
                        <Icon name="x" />
                      </button>
                    </div>
                  </div>

                  <h2 id="notes-modal-title" className="notes-drawer-title">
                    {t(modal.note.title)}
                  </h2>
                  <div className="notes-meta">
                    <span className="notes-date">
                      {t("notes.edited_on", {
                        date: formatDate(modal.note.updated_at),
                      })}
                    </span>
                    {modal.note.lesson && (
                      <Link
                        className="notes-lesson-link"
                        to={`/lessons/lesson/${modal.note.lesson.id}`}
                      >
                        {t("notes.go_to_lesson", {
                          title: modal.note.lesson.title,
                        })}
                      </Link>
                    )}
                  </div>

                  {confirmDelete && (
                    <div className="notes-confirm">
                      <p>{t("notes.delete_this_note_this_can")}</p>
                      <div className="notes-modal-actions">
                        <button
                          type="button"
                          className="notes-danger"
                          onClick={deleteNote}
                          disabled={busy}
                        >
                          {busy ? t("Deleting...") : t("Yes, delete")}
                        </button>
                        <button
                          type="button"
                          className="notes-secondary"
                          onClick={() => setConfirmDelete(false)}
                        >
                          {t("notes.cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                  {formError && <p className="notes-error">{t(formError)}</p>}

                  <div className="notes-body">
                    <NoteMarkdown text={modal.note.content} />
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Sidebar>
  );
}

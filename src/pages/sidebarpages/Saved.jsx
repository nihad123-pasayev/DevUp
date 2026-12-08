import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Sidebar from "../Sidebar";
import { supabase } from "/src/supabaseclient.js";
import "./Saved.css";
import { useT } from "../../i18n/useT";

const TYPES = [
  { id: "resource", label: "Resource" },
  { id: "lesson", label: "Lesson" },
  { id: "idea", label: "Project idea" },
  { id: "question", label: "Question" },
  { id: "link", label: "Link" },
  { id: "mistake", label: "Mistake" },
    { id: "job", label: "Job" },
];
const TYPE_LABELS = Object.fromEntries(TYPES.map((t) => [t.id, t.label]));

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
  { value: "new", label: "Recently saved" },
  { value: "old", label: "Oldest first" },
  { value: "az", label: "A to Z" },
];

const ITEM_COLUMNS =
  "id, item_type, item_id, title, description, field, link, status, collection_id, payload, created_at";

const ICON_PATHS = {
  resource: ["M7 3h8l4 4v14H7z", "M15 3v4h4"],
  lesson: [
    "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4z",
    "M20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z",
  ],
  idea: [
    "M9 18h6",
    "M10 21h4",
    "M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z",
  ],
  question: ["M4 5h16v11H9l-5 4V5Z"],
  link: [
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1",
    "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
  mistake: ["M12 4 3 20h18L12 4Z", "M12 10v4", "M12 17.5v.5"],
  plus: ["M12 5v14", "M5 12h14"],
  check: ["m5 12 5 5 9-10"],
  x: ["M6 6l12 12", "M18 6 6 18"],
  folder: ["M3 6h6l2 2h10v11H3V6Z"],
  search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z", "m20 20-3.5-3.5"],
    job: ["M3 7h18v13H3z", "M8 7V5h8v2", "M3 13h18"],
};

function Icon({ name, size = 16 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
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

// "react.dev/learn" -> https://react.dev/learn ; returns null when it isn't a web link
function normalizeUrl(raw) {
  const text = raw.trim();
  if (!text) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text)
    ? text
    : "https://" + text;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.href;
  } catch {
    return null;
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function Saved() {
  const { t } = useT();
  const [items, setItems] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);

  const [collection, setCollection] = useState("all");
  const [type, setType] = useState("all");
  const [field, setField] = useState("All fields");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("new");
  const [query, setQuery] = useState("");

  const [actionError, setActionError] = useState("");

  // collections rail
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteCol, setConfirmDeleteCol] = useState(false);
  const [colError, setColError] = useState("");

  // add link modal
  const [addOpen, setAddOpen] = useState(false);
  const [linkForm, setLinkForm] = useState({
    url: "",
    title: "",
    field: "",
    note: "",
    collection: "",
  });
  const [linkError, setLinkError] = useState("");
  const [busy, setBusy] = useState(false);

  // review mistakes: null | { queue, index, picked, correct }
  const [review, setReview] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("saved_items")
      .select(ITEM_COLUMNS)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        setItems(!error && data ? data : []);
        setLoading(false);
      });
    supabase
      .from("collections")
      .select("id, name, created_at")
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        setCollections(!error && data ? data : []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const modalOpen = addOpen || review !== null;
  useEffect(() => {
    if (!modalOpen) return;
    function onKey(e) {
      if (e.key === "Escape") {
        setAddOpen(false);
        setReview(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const activeCollection = collections.find((c) => c.id === collection) ?? null;

  // ---------- item actions ----------

  async function removeItem(id) {
    setActionError("");
    const { data, error } = await supabase
      .from("saved_items")
      .delete()
      .eq("id", id)
      .select("id");
    if (error || !data?.length) {
      setActionError(t("Couldn't remove the item. Try again."));
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function patchItem(id, patch, message) {
    setActionError("");
    const { data, error } = await supabase
      .from("saved_items")
      .update(patch)
      .eq("id", id)
      .select("id");
    if (error || !data?.length) {
      setActionError(message);
      return false;
    }
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    return true;
  }

  function toggleStatus(item) {
    return patchItem(
      item.id,
      { status: item.status === "done" ? "todo" : "done" },
      "Couldn't update the status. Try again.",
    );
  }

  function moveItem(item, value) {
    return patchItem(
      item.id,
      { collection_id: value || null },
      "Couldn't move the item. Try again.",
    );
  }

  // ---------- collections ----------

  async function createCollection(e) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (collections.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      setColError(t("You already have a collection with this name."));
      return;
    }
    const { data, error } = await supabase
      .from("collections")
      .insert({ name })
      .select("id, name, created_at");
    if (error || !data?.length) {
      setColError(t("Couldn't create the collection. Try again."));
      return;
    }
    setCollections((prev) => [...prev, data[0]]);
    setCollection(data[0].id);
    setNewName("");
    setNewOpen(false);
    setColError("");
  }

  async function renameCollection(e) {
    e.preventDefault();
    const name = renameValue.trim();
    if (!name || !activeCollection) return;
    if (
      collections.some(
        (c) =>
          c.id !== activeCollection.id &&
          c.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      setColError(t("You already have a collection with this name."));
      return;
    }
    const { data, error } = await supabase
      .from("collections")
      .update({ name })
      .eq("id", activeCollection.id)
      .select("id");
    if (error || !data?.length) {
      setColError(t("Couldn't rename the collection. Try again."));
      return;
    }
    setCollections((prev) =>
      prev.map((c) => (c.id === activeCollection.id ? { ...c, name } : c)),
    );
    setRenaming(false);
    setColError("");
  }

  async function deleteCollection() {
    if (!activeCollection) return;
    const id = activeCollection.id;
    const { data, error } = await supabase
      .from("collections")
      .delete()
      .eq("id", id)
      .select("id");
    if (error || !data?.length) {
      setColError(t("Couldn't delete the collection. Try again."));
      return;
    }
    setCollections((prev) => prev.filter((c) => c.id !== id));
    setItems((prev) =>
      prev.map((i) =>
        i.collection_id === id ? { ...i, collection_id: null } : i,
      ),
    );
    setCollection("all");
    setConfirmDeleteCol(false);
    setColError("");
  }

  function pickCollection(id) {
    setCollection(id);
    setRenaming(false);
    setConfirmDeleteCol(false);
    setColError("");
  }

  // ---------- add link ----------

  function openAdd() {
    setLinkForm({
      url: "",
      title: "",
      field: "",
      note: "",
      collection: collection !== "all" ? collection : "",
    });
    setLinkError("");
    setAddOpen(true);
  }

  async function submitLink(e) {
    e.preventDefault();
    const url = normalizeUrl(linkForm.url);
    if (!url) {
      setLinkError(t("Enter a valid web link, like https://react.dev."));
      return;
    }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) {
      setLinkError(t("Log in to save links."));
      return;
    }
    setBusy(true);
    const { data, error } = await supabase
      .from("saved_items")
      .insert({
        user_id: auth.user.id,
        item_type: "link",
        item_id: url,
        title: linkForm.title.trim() || hostOf(url),
        description: linkForm.note.trim() || null,
        field: linkForm.field || null,
        link: url,
        collection_id: linkForm.collection || null,
      })
      .select(ITEM_COLUMNS);
    setBusy(false);
    if (error?.code === "23505") {
      setLinkError(t("This link is already saved."));
      return;
    }
    if (error || !data?.length) {
      setLinkError(t("Couldn't save the link. Try again."));
      return;
    }
    setItems((prev) => [data[0], ...prev]);
    setAddOpen(false);
  }

  // ---------- review mistakes ----------

  const mistakesTodo = items.filter(
    (i) =>
      i.item_type === "mistake" && i.status === "todo" && i.payload?.options,
  );

  function startReview() {
    setReview({ queue: mistakesTodo, index: 0, picked: null, correct: 0 });
  }

  function pickAnswer(i) {
    if (!review || review.picked !== null) return;
    const current = review.queue[review.index];
    const right = i === current.payload.answer;
    if (right)
      patchItem(current.id, { status: "done" }, "Couldn't update the status.");
    setReview({
      ...review,
      picked: i,
      correct: review.correct + (right ? 1 : 0),
    });
  }

  function nextQuestion() {
    setReview({ ...review, index: review.index + 1, picked: null });
  }

  // ---------- derived ----------

  const counts = { all: items.length };
  for (const i of items) {
    if (i.collection_id)
      counts[i.collection_id] = (counts[i.collection_id] ?? 0) + 1;
  }

  const q = query.trim().toLowerCase();
  const visible = items
    .filter((i) => {
      const okCol = collection === "all" || i.collection_id === collection;
      const okType = type === "all" || i.item_type === type;
      const okField = field === "All fields" || i.field === field;
      const okStatus = status === "all" || i.status === status;
      const okQuery =
        !q ||
        i.title.toLowerCase().includes(q) ||
        (i.description ?? "").toLowerCase().includes(q);
      return okCol && okType && okField && okStatus && okQuery;
    })
    .sort((a, b) => {
      if (sort === "az") return a.title.localeCompare(b.title);
      const diff = a.created_at.localeCompare(b.created_at);
      return sort === "old" ? diff : -diff;
    });

  const filtersActive =
    Boolean(q) || type !== "all" || field !== "All fields" || status !== "all";

  function clearFilters() {
    setQuery("");
    setType("all");
    setField("All fields");
    setStatus("all");
  }

  const current =
    review && review.index < review.queue.length
      ? review.queue[review.index]
      : null;

  return (
    <Sidebar>
      <div className="saved-page">
        <header className="saved-header">
          <div>
            <h1>{t("saved.saved")}</h1>
            <p>{t("saved.everything_you_bookmarked_in_one")}</p>
          </div>
          <div className="saved-header-actions">
            {mistakesTodo.length > 0 && (
              <button
                type="button"
                className="saved-secondary"
                onClick={startReview}
              >
                {t("saved.review_mistakes_n", { n: mistakesTodo.length })}
              </button>
            )}
            <button type="button" className="saved-primary" onClick={openAdd}>{t("saved.add_link")}</button>
          </div>
        </header>

        <div className="saved-layout">
          <aside className="saved-rail" aria-label={t("saved.collections")}>
            <p className="saved-rail-title">{t("saved.collections")}</p>
            <ul className="saved-rail-list">
              <li>
                <button
                  type="button"
                  className={
                    "saved-rail-item" +
                    (collection === "all" ? " is-active" : "")
                  }
                  aria-current={collection === "all" ? "true" : undefined}
                  onClick={() => pickCollection("all")}
                >
                  <span>{t("saved.all_saved")}</span>
                  <span className="saved-rail-count">{t(counts.all)}</span>
                </button>
              </li>
              {collections.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={
                      "saved-rail-item" +
                      (collection === c.id ? " is-active" : "")
                    }
                    aria-current={collection === c.id ? "true" : undefined}
                    onClick={() => pickCollection(c.id)}
                  >
                    <span className="saved-rail-name">{t(c.name)}</span>
                    <span className="saved-rail-count">
                      {counts[c.id] ?? 0}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {newOpen ? (
              <form className="saved-new" onSubmit={createCollection}>
                <input
                  type="text"
                  aria-label={t("saved.collection_name")}
                  placeholder={t("saved.collection_name")}
                  maxLength={40}
                  autoFocus
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setColError("");
                  }}
                />
                <div className="saved-new-actions">
                  <button type="submit" className="saved-small-primary">{t("saved.create")}</button>
                  <button
                    type="button"
                    className="saved-small"
                    onClick={() => {
                      setNewOpen(false);
                      setNewName("");
                      setColError("");
                    }}
                  >{t("saved.cancel")}</button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                className="saved-rail-add"
                onClick={() => {
                  setNewOpen(true);
                  setColError("");
                }}
              >
                <Icon name="plus" />{t("saved.new_collection")}</button>
            )}
            {colError && (
              <p className="saved-error" role="alert">
                {t(colError)}
              </p>
            )}
          </aside>

          <section className="saved-main">
            {activeCollection && (
              <div className="saved-col-head">
                {renaming ? (
                  <form className="saved-rename" onSubmit={renameCollection}>
                    <input
                      type="text"
                      aria-label={t("saved.rename_collection")}
                      maxLength={40}
                      autoFocus
                      value={renameValue}
                      onChange={(e) => {
                        setRenameValue(e.target.value);
                        setColError("");
                      }}
                    />
                    <button type="submit" className="saved-small-primary">{t("saved.save")}</button>
                    <button
                      type="button"
                      className="saved-small"
                      onClick={() => setRenaming(false)}
                    >{t("saved.cancel")}</button>
                  </form>
                ) : (
                  <>
                    <h2>{t(activeCollection.name)}</h2>
                    <div className="saved-col-actions">
                      <button
                        type="button"
                        className="saved-small"
                        onClick={() => {
                          setRenameValue(activeCollection.name);
                          setRenaming(true);
                          setConfirmDeleteCol(false);
                        }}
                      >{t("saved.rename")}</button>
                      <button
                        type="button"
                        className="saved-small is-danger"
                        onClick={() => setConfirmDeleteCol(true)}
                      >{t("saved.delete")}</button>
                    </div>
                  </>
                )}
              </div>
            )}
            {activeCollection && confirmDeleteCol && (
              <div className="saved-confirm">
                <p>{t("saved.delete_this_collection_the_items")}</p>
                <div className="saved-confirm-actions">
                  <button
                    type="button"
                    className="saved-danger"
                    onClick={deleteCollection}
                  >{t("saved.yes_delete")}</button>
                  <button
                    type="button"
                    className="saved-small"
                    onClick={() => setConfirmDeleteCol(false)}
                  >{t("saved.cancel")}</button>
                </div>
              </div>
            )}

            <div className="saved-toolbar">
              <div className="saved-search">
                <Icon name="search" size={20} />
                <input
                  type="search"
                  aria-label={t("saved.search_saved_items")}
                  placeholder={t("saved.search_saved_items")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <select
                className="saved-select"
                aria-label={t("saved.type")}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                <option value="all">{t("saved.all_types")}</option>
                {TYPES.map((tx) => (
                  <option key={tx.id} value={tx.id}>
                    {t(tx.label)}
                  </option>
                ))}
              </select>
              <select
                className="saved-select"
                aria-label={t("saved.field")}
                value={field}
                onChange={(e) => setField(e.target.value)}
              >
                {FIELDS.map((f) => (
                  <option key={f}>{t(f)}</option>
                ))}
              </select>
              <select
                className="saved-select"
                aria-label={t("saved.status")}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="all">{t("saved.any_status")}</option>
                <option value="todo">{t("saved.to_do")}</option>
                <option value="done">{t("saved.done")}</option>
              </select>
              <select
                className="saved-select"
                aria-label={t("saved.sort")}
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {t(s.label)}
                  </option>
                ))}
              </select>
            </div>

            {actionError && (
              <p className="saved-error" role="alert">
                {t(actionError)}
              </p>
            )}

            {loading ? (
              <div
                className="saved-grid"
                aria-busy="true"
                aria-label={t("saved.loading_saved_items")}
              >
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div className="saved-card saved-skel" key={i}>
                    <span className="saved-skel-line is-short" />
                    <span className="saved-skel-line is-title" />
                    <span className="saved-skel-line" />
                    <span className="saved-skel-line is-short" />
                  </div>
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="saved-empty">
                <h2>{t("saved.nothing_saved_yet")}</h2>
                <p className="saved-empty-text">{t("saved.tap_the_bookmark_icon_on")}</p>
                <button
                  type="button"
                  className="saved-primary"
                  onClick={openAdd}
                >{t("saved.add_link")}</button>
              </div>
            ) : visible.length === 0 ? (
              <div className="saved-empty">
                <h2>
                  {filtersActive ? t("No results") : t("This collection is empty")}
                </h2>
                <p className="saved-empty-text">
                  {filtersActive
                    ? t("Try a different search or filter.")
                    : t("Use the Collection menu on a saved item to move it here.")}
                </p>
                {filtersActive && (
                  <button
                    type="button"
                    className="saved-secondary"
                    onClick={clearFilters}
                  >{t("saved.clear_filters")}</button>
                )}
              </div>
            ) : (
              <div className="saved-grid">
                {visible.map((i) => {
                  const external = i.link && /^https?:/i.test(i.link);
                  const openLabel =
                    i.item_type === "mistake" ? "Go to lesson" : "Open";
                  return (
                    <article
                      className={
                        "saved-card" + (i.status === "done" ? " is-done" : "")
                      }
                      key={i.id}
                      style={fieldStyle(i.field)}
                    >
                      <div className="saved-card-top">
                        <span className="saved-type">
                          <Icon name={i.item_type} />
                          {TYPE_LABELS[i.item_type] ?? i.item_type}
                        </span>
                        {i.field && (
                          <span className="saved-field">{t(i.field)}</span>
                        )}
                      </div>
                      <h3>
                        {i.link ? (
                          external ? (
                            <a
                              className="saved-title-link"
                              href={i.link}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {t(i.title)}
                            </a>
                          ) : (
                            <Link className="saved-title-link" to={i.link}>
                              {t(i.title)}
                            </Link>
                          )
                        ) : (
                          i.title
                        )}
                      </h3>
                      {i.description && (
                        <p className="saved-desc">{t(i.description)}</p>
                      )}
                      <div className="saved-card-meta">
                        <span>{formatDate(i.created_at)}</span>
                        {external && <span>{hostOf(i.link)}</span>}
                      </div>
                      <div className="saved-actions">
                        {i.link &&
                          (external ? (
                            <a
                              className="saved-open"
                              href={i.link}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {t(openLabel)}
                            </a>
                          ) : (
                            <Link className="saved-open" to={i.link}>
                              {t(openLabel)}
                            </Link>
                          ))}
                        <button
                          type="button"
                          className={
                            "saved-status" +
                            (i.status === "done" ? " is-on" : "")
                          }
                          aria-pressed={i.status === "done"}
                          onClick={() => toggleStatus(i)}
                        >
                          <Icon name="check" />
                          {i.status === "done" ? t("Done") : t("Mark done")}
                        </button>
                        <select
                          className="saved-move"
                          aria-label={t("saved.collection")}
                          value={i.collection_id ?? ""}
                          onChange={(e) => moveItem(i, e.target.value)}
                        >
                          <option value="">{t("saved.no_collection")}</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.id}>
                              {t(c.name)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="saved-remove"
                          onClick={() => removeItem(i.id)}
                        >{t("saved.remove")}</button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {addOpen && (
          <div className="saved-overlay" onMouseDown={() => setAddOpen(false)}>
            <form
              className="saved-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="saved-modal-title"
              onMouseDown={(e) => e.stopPropagation()}
              onSubmit={submitLink}
            >
              <div className="saved-modal-head">
                <h2 id="saved-modal-title">{t("saved.add_link_2")}</h2>
                <button
                  type="button"
                  className="saved-close"
                  aria-label={t("saved.close")}
                  onClick={() => setAddOpen(false)}
                >
                  <Icon name="x" size={18} />
                </button>
              </div>
              <div className="saved-fields">
                <label htmlFor="saved-url">{t("saved.link")}</label>
                <input
                  id="saved-url"
                  type="text"
                  inputMode="url"
                  autoFocus
                  placeholder={t("saved.https_react_dev_learn")}
                  value={linkForm.url}
                  onChange={(e) => {
                    setLinkForm({ ...linkForm, url: e.target.value });
                    setLinkError("");
                  }}
                />
                <label htmlFor="saved-title">{t("saved.title_optional")}</label>
                <input
                  id="saved-title"
                  type="text"
                  placeholder={t("saved.shown_on_the_card_defaults")}
                  value={linkForm.title}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, title: e.target.value })
                  }
                />
                <label htmlFor="saved-link-field">{t("saved.field_optional")}</label>
                <select
                  id="saved-link-field"
                  value={linkForm.field}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, field: e.target.value })
                  }
                >
                  <option value="">{t("saved.no_field")}</option>
                  {NOTE_FIELDS.map((f) => (
                    <option key={f}>{t(f)}</option>
                  ))}
                </select>
                <label htmlFor="saved-link-collection">{t("saved.collection_optional")}</label>
                <select
                  id="saved-link-collection"
                  value={linkForm.collection}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, collection: e.target.value })
                  }
                >
                  <option value="">{t("saved.no_collection")}</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {t(c.name)}
                    </option>
                  ))}
                </select>
                <label htmlFor="saved-note">{t("saved.note_optional")}</label>
                <input
                  id="saved-note"
                  type="text"
                  placeholder={t("saved.why_it_is_useful")}
                  value={linkForm.note}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, note: e.target.value })
                  }
                />
              </div>
              {linkError && (
                <p className="saved-error" role="alert">
                  {t(linkError)}
                </p>
              )}
              <div className="saved-modal-actions">
                <button type="submit" className="saved-primary" disabled={busy}>
                  {busy ? t("Saving...") : t("Save link")}
                </button>
                <button
                  type="button"
                  className="saved-secondary"
                  onClick={() => setAddOpen(false)}
                >{t("saved.cancel")}</button>
              </div>
            </form>
          </div>
        )}

        {review && (
          <div className="saved-overlay" onMouseDown={() => setReview(null)}>
            <div
              className="saved-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="saved-modal-title"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="saved-modal-head">
                <h2 id="saved-modal-title">{t("saved.review_mistakes")}</h2>
                <button
                  type="button"
                  className="saved-close"
                  aria-label={t("saved.close")}
                  onClick={() => setReview(null)}
                >
                  <Icon name="x" size={18} />
                </button>
              </div>

              {current ? (
                <>
                  <p className="saved-review-count">
                    {t("common.question_of", { n: review.index + 1, total: review.queue.length })}
                  </p>
                  <p className="saved-review-q">{t(current.payload.q)}</p>
                  <div className="saved-options">
                    {current.payload.options.map((o, i) => {
                      let cls = "saved-option";
                      if (review.picked !== null) {
                        if (i === current.payload.answer) cls += " is-correct";
                        else if (i === review.picked) cls += " is-wrong";
                      }
                      return (
                        <button
                          key={i}
                          type="button"
                          className={cls}
                          disabled={review.picked !== null}
                          onClick={() => pickAnswer(i)}
                        >
                          {t(o)}
                        </button>
                      );
                    })}
                  </div>
                  {review.picked !== null && (
                    <div className="saved-why">
                      <strong>
                        {review.picked === current.payload.answer
                          ? t("Correct.")
                          : t("Not quite.")}
                      </strong>{" "}
                      {t(current.payload.why)}
                    </div>
                  )}
                  <div className="saved-modal-actions">
                    {review.picked !== null ? (
                      <button
                        type="button"
                        className="saved-primary"
                        onClick={nextQuestion}
                      >
                        {review.index + 1 < review.queue.length
                          ? t("Next question")
                          : t("Finish")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="saved-secondary"
                        onClick={nextQuestion}
                      >{t("saved.skip")}</button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="saved-review-q">
                    {t("saved.review_score", { a: review.correct, total: review.queue.length })}
                  </p>
                  <p className="saved-empty-text">{t("saved.questions_you_got_right_are")}</p>
                  <div className="saved-modal-actions">
                    <button
                      type="button"
                      className="saved-primary"
                      onClick={() => setReview(null)}
                    >{t("saved.close")}</button>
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

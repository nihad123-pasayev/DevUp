import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "/src/supabaseclient.js";
import "./sidebarpages/Saved.css";
import { useT } from "../i18n/useT";

/*
  Bookmark button. Put it next to anything the user can save.

  <SaveButton
    itemType="lesson"            // resource | lesson | idea | question | link | mistake
    itemId={lesson.id}           // any stable id (string)
    title={lesson.title}
    description="optional"
    field="Web"                  // optional
    link={`/lessons/lesson/${lesson.id}`}   // where "Open" goes on the Saved page
    payload={null}               // optional json (used by mistakes)
    label                        // optional: show the text next to the icon
    saved={true|false}           // optional: parent owns the state (use with onChange)
    initialSaved={true|false}    // optional: only the starting value, skips the lookup
    onChange={(isSaved) => ...}  // optional: called after save / unsave
  />

  After a new save, if the user has collections, a small menu asks which one to put it in.
*/
export default function SaveButton({
  itemType,
  itemId,
  title,
  description = null,
  field = null,
  link = null,
  payload = null,
  label = false,
  saved: savedProp,
  initialSaved,
  onChange,
}) {
  const { t } = useT();
  const id = String(itemId);
  // saved (controlled): the parent owns the state and updates it in onChange
  // initialSaved: the parent only gives the starting value
  const controlled = savedProp !== undefined;
  const [innerSaved, setInnerSaved] = useState(initialSaved ?? null); // null = still checking
  const saved = controlled ? savedProp : innerSaved;
  function setSaved(next) {
    setInnerSaved(next);
    onChange?.(next);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // collection picker shown right after saving: null | { top, left, list, current }
  const [pick, setPick] = useState(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);

  useEffect(() => {
    if (controlled || initialSaved !== undefined) return undefined;
    let cancelled = false;
    supabase
      .from("saved_items")
      .select("id")
      .eq("item_type", itemType)
      .eq("item_id", id)
      .then(({ data, error: err }) => {
        if (!cancelled) setInnerSaved(!err && Boolean(data?.length));
      });
    return () => {
      cancelled = true;
    };
  }, [itemType, id, controlled, initialSaved]);

  useEffect(() => {
    if (!pick) return undefined;
    const close = () => setPick(null);
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    function onDown(e) {
      if (
        popRef.current?.contains(e.target) ||
        btnRef.current?.contains(e.target)
      )
        return;
      close();
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pick]);

  async function openPicker() {
    const { data } = await supabase
      .from("collections")
      .select("id, name")
      .order("created_at", { ascending: true });
    if (!data?.length) return;
    const rect = btnRef.current?.getBoundingClientRect();
    const width = 260;
    const left = rect
      ? Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
      : 8;
    const top = rect ? rect.bottom + 6 : 8;
    setPick({ top, left, list: data, current: null });
  }

  async function chooseCollection(collectionId) {
    const next = pick.current === collectionId ? null : collectionId;
    const { data, error: err } = await supabase
      .from("saved_items")
      .update({ collection_id: next })
      .eq("item_type", itemType)
      .eq("item_id", id)
      .select("id");
    if (err || !data?.length) {
      setError(t("Couldn't move it."));
      return;
    }
    setError("");
    setPick((p) => (p ? { ...p, current: next } : p));
  }

  async function toggle(e) {
    // the button often sits inside a clickable card or link
    e.preventDefault();
    e.stopPropagation();
    if (busy || saved === null) return;
    setError("");
    setBusy(true);

    if (saved) {
      const { data, error: err } = await supabase
        .from("saved_items")
        .delete()
        .eq("item_type", itemType)
        .eq("item_id", id)
        .select("id");
      setBusy(false);
      if (err || !data?.length) {
        setError(t("Couldn't remove it."));
        return;
      }
      setSaved(false);
      return;
    }

    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) {
      setBusy(false);
      setError(t("Log in to save."));
      return;
    }
    const { data, error: err } = await supabase
      .from("saved_items")
      .insert({
        user_id: auth.user.id,
        item_type: itemType,
        item_id: id,
        title,
        description,
        field,
        link,
        payload,
      })
      .select("id");
    setBusy(false);
    // 23505 = it was already saved (another tab): treat as saved
    if (err?.code !== "23505" && (err || !data?.length)) {
      setError(t("Couldn't save it."));
      return;
    }
    setSaved(true);
    openPicker();
  }

  return (
    <span className="save-wrap">
      <button
        type="button"
        className={
          "save-btn" + (saved ? " is-saved" : "") + (label ? " has-label" : "")
        }
        aria-pressed={Boolean(saved)}
        aria-label={saved ? t("Remove from saved") : t("Save")}
        title={saved ? t("Remove from saved") : t("Save")}
        disabled={busy || saved === null}
        ref={btnRef}
        onClick={toggle}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill={saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 4h12v17l-6-4-6 4V4Z" />
        </svg>
        {label && <span>{saved ? t("Saved") : t("Save")}</span>}
      </button>
      {error && (
        <span className="save-error" role="alert">
          {t(error)}
        </span>
      )}
      {pick &&
        createPortal(
          <div
            className="save-pop"
            ref={popRef}
            role="dialog"
            aria-label={t("savebutton.add_to_collection")}
            style={{ top: pick.top, left: pick.left }}
          >
            <p className="save-pop-title">{t("savebutton.saved_add_to_a_collection")}</p>
            <ul className="save-pop-list">
              {pick.list.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={
                      "save-pop-item" + (pick.current === c.id ? " is-on" : "")
                    }
                    aria-pressed={pick.current === c.id}
                    onClick={() => chooseCollection(c.id)}
                  >
                    <span>{t(c.name)}</span>
                    {pick.current === c.id && (
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="save-pop-done"
              onClick={() => setPick(null)}
            >{t("savebutton.done")}</button>
          </div>,
          document.body,
        )}
    </span>
  );
}
import { useEffect, useState } from "react";
import { supabase } from "/src/supabaseclient.js";
import "./sidebarpages/Saved.css";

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
    initialSaved={true|false}    // optional: skip the lookup when the parent already knows
    onChange={(isSaved) => ...}  // optional: called after save / unsave
  />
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
  initialSaved,
  onChange,
}) {
  const id = String(itemId);
  // initialSaved: pass true/false when the parent already knows (saves one query per button)
  const [saved, setSaved] = useState(initialSaved ?? null); // null = still checking
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialSaved !== undefined) return undefined;
    let cancelled = false;
    supabase
      .from("saved_items")
      .select("id")
      .eq("item_type", itemType)
      .eq("item_id", id)
      .then(({ data, error: err }) => {
        if (!cancelled) setSaved(!err && Boolean(data?.length));
      });
    return () => {
      cancelled = true;
    };
  }, [itemType, id, initialSaved]);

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
        setError("Couldn't remove it.");
        return;
      }
      setSaved(false);
      onChange?.(false);
      return;
    }

    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) {
      setBusy(false);
      setError("Log in to save.");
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
      setError("Couldn't save it.");
      return;
    }
    setSaved(true);
    onChange?.(true);
  }

  return (
    <span className="save-wrap">
      <button
        type="button"
        className={"save-btn" + (saved ? " is-saved" : "") + (label ? " has-label" : "")}
        aria-pressed={Boolean(saved)}
        aria-label={saved ? "Remove from saved" : "Save"}
        title={saved ? "Remove from saved" : "Save"}
        disabled={busy || saved === null}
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
        {label && <span>{saved ? "Saved" : "Save"}</span>}
      </button>
      {error && (
        <span className="save-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
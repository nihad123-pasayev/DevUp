import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import "./FilterSelect.css";

// Dropdown for page filters. options: [{ value, label }]
export default function FilterSelect({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const id = useId();
  const selected = Math.max(0, options.findIndex((o) => o.value === value));

  // open leftwards when the list would run past the right edge of the screen
  useLayoutEffect(() => {
    const root = rootRef.current;
    const list = listRef.current;
    if (!open || !list) return;
    const left = root.getBoundingClientRect().left;
    root.classList.toggle("is-right", left + list.offsetWidth > document.documentElement.clientWidth - 8);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function outside(e) {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.children[cursor]?.scrollIntoView({ block: "nearest" });
  }, [open, cursor]);

  function show() {
    setCursor(selected);
    setOpen(true);
  }

  function pick(index) {
    onChange(options[index].value);
    setOpen(false);
  }

  function onKeyDown(e) {
    if (e.key === "Tab") return setOpen(false);
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        show();
      }
      return;
    }
    const last = options.length - 1;
    const moves = {
      ArrowDown: Math.min(cursor + 1, last),
      ArrowUp: Math.max(cursor - 1, 0),
      Home: 0,
      End: last,
    };
    if (e.key in moves) {
      e.preventDefault();
      setCursor(moves[e.key]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(cursor);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className={"fsel" + (open ? " is-open" : "")} ref={rootRef}>
      <button
        type="button"
        className="fsel-button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        aria-activedescendant={open ? `${id}-${cursor}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        <span>{options[selected]?.label}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul className="fsel-list" role="listbox" id={id} aria-label={label} ref={listRef}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === selected}
              className={"fsel-option" + (i === cursor ? " is-cursor" : "")}
              onPointerMove={() => setCursor(i)}
              onClick={() => pick(i)}
            >
              <span>{o.label}</span>
              {i === selected && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

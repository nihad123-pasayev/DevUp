import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseclient";
import { useT } from "../i18n/useT";
import { COLORS, applyColor, locate } from "./highlightRanges.js";
import "./TheoryHighlighter.css";

// Text that changes while the lesson is open (editors, output, popups) is not counted
const SKIP = ".lc-play, .dict-pop, .lc-sr, textarea";
const SUPPORTED = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

function textNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const list = [];
  let base = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    list.push({ node, base });
    base += node.length;
  }
  return { list, text: list.map((e) => e.node.data).join("") };
}

function selectionToOffsets(root, range) {
  const { list, text } = textNodes(root);
  let start = -1;
  let end = -1;
  list.forEach(({ node, base }) => {
    if (!range.intersectsNode(node)) return;
    const from = base + (node === range.startContainer ? range.startOffset : 0);
    const to = base + (node === range.endContainer ? range.endOffset : node.length);
    if (to <= from) return;
    if (start === -1) start = from;
    end = to;
  });
  if (start === -1) return null;
  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;
  return end > start ? { start, end } : null;
}

function offsetsToRange(list, start, end) {
  const first = list.find((e) => start < e.base + e.node.length);
  const last = list.find((e) => end <= e.base + e.node.length);
  if (!first || !last) return null;
  const range = document.createRange();
  range.setStart(first.node, start - first.base);
  range.setEnd(last.node, end - last.base);
  return range;
}

function paint(root, items) {
  const { list, text } = textNodes(root);
  const byColor = Object.fromEntries(COLORS.map((c) => [c, []]));
  items.forEach((item) => {
    const found = locate(item, text);
    const range = found && offsetsToRange(list, found.start, found.end);
    if (range) byColor[item.color]?.push(range);
  });
  COLORS.forEach((c) => CSS.highlights.set("dh-" + c, new Highlight(...byColor[c])));
}

// The saved mark under a click or tap, if any
function markAt(root, items, x, y) {
  const { list, text } = textNodes(root);
  return items.find((item) => {
    const found = locate(item, text);
    const range = found && offsetsToRange(list, found.start, found.end);
    return (
      range &&
      Array.from(range.getClientRects()).some(
        (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
      )
    );
  });
}

function place(rect) {
  const touch = window.matchMedia("(pointer: coarse)").matches;
  // on phones the system menu sits above the selection, so ours goes below it
  const below = touch || rect.top < 64;
  return {
    left: Math.min(Math.max(8, rect.left + rect.width / 2 - 110), window.innerWidth - 228),
    top: below ? Math.min(rect.bottom + (touch ? 28 : 8), window.innerHeight - 56) : rect.top - 52,
  };
}

export default function TheoryHighlighter({ lessonId, children }) {
  const { t } = useT();
  const rootRef = useRef(null);
  const [items, setItems] = useState([]);
  const [bar, setBar] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!SUPPORTED) return undefined;
    let cancelled = false;
    supabase
      .from("lesson_highlights")
      .select("id, start_pos, end_pos, quote, color")
      .eq("lesson_id", lessonId)
      .then(({ data, error: failed }) => {
        if (cancelled || failed) return;
        setItems(
          data.map((r) => ({ id: r.id, start: r.start_pos, end: r.end_pos, quote: r.quote, color: r.color })),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  // paint, and paint again when the lesson re-renders its text
  useEffect(() => {
    const root = rootRef.current;
    if (!SUPPORTED || !root) return undefined;
    let frame = 0;
    paint(root, items);
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => paint(root, items));
    });
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      COLORS.forEach((c) => CSS.highlights.delete("dh-" + c));
    };
  }, [items]);

  // show the colour bar once the reader stops selecting
  useEffect(() => {
    if (!SUPPORTED) return undefined;
    let timer = 0;
    function check() {
      const root = rootRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setBar((b) => (b?.mark ? b : null));
        return;
      }
      const range = sel.getRangeAt(0);
      const offsets = root.contains(range.commonAncestorContainer) && selectionToOffsets(root, range);
      setBar(offsets ? { ...offsets, ...place(range.getBoundingClientRect()) } : null);
    }
    function onChange() {
      clearTimeout(timer);
      timer = setTimeout(check, 250);
    }
    const close = () => setBar(null);
    const onDown = (e) => {
      if (!e.target.closest?.(".th-bar")) setBar(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setBar(null);
    };
    document.addEventListener("selectionchange", onChange);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
    };
  }, []);

  function onClick(e) {
    if (!SUPPORTED || !window.getSelection().isCollapsed) return;
    if (e.target.closest("a, button, " + SKIP)) return;
    const mark = markAt(rootRef.current, items, e.clientX, e.clientY);
    if (!mark) return;
    const found = locate(mark, textNodes(rootRef.current).text);
    setBar({
      mark: true,
      start: found.start,
      end: found.end,
      ...place({ left: e.clientX, width: 0, top: e.clientY - 10, bottom: e.clientY + 10 }),
    });
  }

  async function choose(color) {
    const { text } = textNodes(rootRef.current);
    const current = items.map((h) => locate(h, text)).filter(Boolean);
    const { removed, added } = applyColor(current, bar.start, bar.end, color, text, () => crypto.randomUUID());
    const before = items;
    setItems([...items.filter((h) => !removed.some((r) => r.id === h.id)), ...added]);
    setBar(null);
    setError("");
    window.getSelection().removeAllRanges();

    // insert first, so a failed request never loses the old marks
    let result = { error: null };
    if (added.length) {
      result = await supabase.from("lesson_highlights").insert(
        added.map((h) => ({
          id: h.id,
          lesson_id: lessonId,
          start_pos: h.start,
          end_pos: h.end,
          quote: h.quote,
          color: h.color,
        })),
      );
    }
    if (!result.error && removed.length) {
      result = await supabase.from("lesson_highlights").delete().in("id", removed.map((h) => h.id));
    }
    if (result.error) {
      setItems(before);
      setError(t("Couldn't save the highlight. Try again."));
    }
  }

  return (
    <div ref={rootRef} onClick={onClick}>
      {children}
      {error && (
        <p className="th-error" role="alert">
          {error}
        </p>
      )}
      {bar && (
        <div
          className="th-bar"
          role="toolbar"
          aria-label={t("Highlight")}
          style={{ left: bar.left, top: bar.top }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
        >
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={"th-dot is-" + c}
              aria-label={t("Highlight " + c)}
              onClick={() => choose(c)}
            />
          ))}
          <button type="button" className="th-remove" aria-label={t("Remove highlight")} onClick={() => choose(null)}>
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

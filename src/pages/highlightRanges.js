// Highlights are stored as character positions in the lesson text, plus the quoted words.
export const COLORS = ["yellow", "green", "blue", "pink"];

// Painting [start, end) replaces whatever was there; older marks keep the parts outside it.
// color = null only erases.
export function applyColor(items, start, end, color, text, makeId) {
  const removed = items.filter((h) => h.start < end && h.end > start);
  const added = [];
  const push = (from, to, c) => {
    if (text.slice(from, to).trim()) {
      added.push({ id: makeId(), start: from, end: to, color: c, quote: text.slice(from, to) });
    }
  };
  removed.forEach((h) => {
    if (h.start < start) push(h.start, start, h.color);
    if (h.end > end) push(end, h.end, h.color);
  });
  if (color) push(start, end, color);
  return { removed, added };
}

// If the lesson text was edited, look for the quoted words closest to the old place.
export function locate(item, text) {
  if (text.slice(item.start, item.end) === item.quote) return item;
  let best = -1;
  for (let i = text.indexOf(item.quote); i !== -1; i = text.indexOf(item.quote, i + 1)) {
    if (best === -1 || Math.abs(i - item.start) < Math.abs(best - item.start)) best = i;
  }
  if (best === -1) return null;
  return { ...item, start: best, end: best + item.quote.length };
}

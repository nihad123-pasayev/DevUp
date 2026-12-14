/* The plain-text quiz format of the admin, and the check that AI kept the lesson's words. */

// "- wrong", "* right", "Why: ...", a new question starts with "Q:"
export function formatQuiz(quiz) {
  return (quiz ?? [])
    .map((x) =>
      [
        `Q: ${x.q}`,
        ...(x.options ?? []).map((o, i) => `${i === x.answer ? "*" : "-"} ${o}`),
        ...(x.why ? [`Why: ${x.why}`] : []),
      ].join("\n"),
    )
    .join("\n\n");
}

export function parseQuiz(text) {
  const items = [];
  let cur = null;
  let part = "";
  let fence = false;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!fence) {
      const start = /^Q:\s?(.*)$/.exec(line);
      if (start) {
        cur = { q: [start[1]], options: [], right: [], why: [] };
        items.push(cur);
        part = "q";
        continue;
      }
      const option = cur && part !== "why" && /^([-*])\s+(.*)$/.exec(line);
      if (option) {
        if (option[1] === "*") cur.right.push(cur.options.length);
        cur.options.push(option[2]);
        part = "options";
        continue;
      }
      const why = cur && /^Why:\s?(.*)$/.exec(line);
      if (why) {
        cur.why.push(why[1]);
        part = "why";
        continue;
      }
    }
    if (line.trim().startsWith("```")) fence = !fence;
    if (part === "q") cur.q.push(line);
    else if (part === "why") cur.why.push(line);
    else if (line.trim()) throw new Error(cur ? `Unexpected line after the options: "${line}"` : 'Start every question with "Q:"');
  }
  return items.map((x, n) => {
    const q = x.q.join("\n").trim();
    if (!q) throw new Error(`Question ${n + 1} is empty`);
    if (x.options.length < 2) throw new Error(`Question ${n + 1} needs at least 2 options (lines starting with - or *)`);
    if (x.right.length !== 1) throw new Error(`Question ${n + 1} needs exactly one right answer, marked with *`);
    return { q, why: x.why.join("\n").trim(), answer: x.right[0], options: x.options };
  });
}

// true when the text format can hold this quiz without losing anything
export function fitsText(quiz) {
  if (!Array.isArray(quiz)) return !quiz;
  try {
    const back = parseQuiz(formatQuiz(quiz));
    const flat = (list) => JSON.stringify(list.map((x) => [x.q, x.why ?? "", x.answer, x.options]));
    const known = quiz.every((x) => Object.keys(x).every((k) => ["q", "why", "answer", "options"].includes(k)));
    return known && flat(back) === flat(quiz);
  } catch {
    return false;
  }
}

const words = (text) =>
  text
    .split("\n")
    .filter((l) => !l.trim().startsWith("```") && l.trim() !== "[CODE_PLAYGROUND]")
    .map((l) => l.replace(/^\s*(#{1,6}|[-*•>]|\d+[.)])\s+/, ""))
    .join(" ")
    .replace(/`|\*\*/g, "")
    .split(/\s+/)
    .filter(Boolean);

// "" when both texts have the same words, else a short note about the first difference
export function wordDifference(before, after) {
  const a = words(before);
  const b = words(after);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) {
      const near = (w) => w.slice(Math.max(0, i - 3), i + 4).join(" ") || "(nothing)";
      return `You wrote: "${near(a)}". AI wrote: "${near(b)}".`;
    }
  }
  return "";
}

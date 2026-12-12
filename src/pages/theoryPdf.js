// Builds a PDF of the lesson theory from what is on screen (so the chosen
// language is kept). Loaded only when the Download button is pressed.
import pdfMake from "pdfmake/build/pdfmake";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-json";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-dart";
import robotoR from "pdfmake/build/fonts/Roboto/Roboto-Regular.ttf?url";
import robotoB from "pdfmake/build/fonts/Roboto/Roboto-Medium.ttf?url";
import robotoI from "pdfmake/build/fonts/Roboto/Roboto-Italic.ttf?url";
import robotoBI from "pdfmake/build/fonts/Roboto/Roboto-MediumItalic.ttf?url";
import symR from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import symB from "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url";
import monoR from "dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf?url";
import monoB from "dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold.ttf?url";
import logoUrl from "/photos/logo.png";

const NAVY = "#162136";
const BLUE = "#0b72f5";
const MUTED = "#64748b";
const LINE = "#dbe3f0";
const CODE_BG = "#f5f7fb";
const PAGE_WIDTH = 515; // A4 minus the side margins, in points

const COLORS = {
  keyword: "#8b2fc9",
  builtin: "#0b66c3",
  "class-name": "#9a5b00",
  function: "#0b66c3",
  string: "#17723b",
  "attr-value": "#17723b",
  char: "#17723b",
  number: "#b4530a",
  boolean: "#b4530a",
  constant: "#b4530a",
  comment: "#7b879b",
  prolog: "#7b879b",
  operator: "#475569",
  punctuation: "#475569",
  tag: "#c0264b",
  "attr-name": "#9a5b00",
  property: "#c0264b",
  selector: "#8b2fc9",
  variable: "#9a5b00",
};

/* ---------- text ---------- */

// Emoji have no glyph in the PDF fonts: keep the meaningful ones as plain
// symbols and drop the rest.
function clean(text) {
  return text
    .replace(/✅/g, "✓")
    .replace(/[❌🚫]/gu, "✗")
    .replace(/ ?(?:[\u{1F000}-\u{1FAFF}]|\u{FE0F}|\u{200D})+/gu, "");
}

// Arrows, box drawing and other symbols are taken from DejaVu.
function runs(text, style) {
  return clean(text)
    .split(/([←-⯿]+)/)
    .filter(Boolean)
    .map((part) =>
      /^[←-⯿]/.test(part) && style.font !== "Mono"
        ? { ...style, text: part, font: "Sym" }
        : { ...style, text: part },
    );
}

function inline(node, style = {}) {
  if (node.nodeType === 3) return runs(node.nodeValue.replace(/\s+/g, " "), style);
  if (node.nodeType !== 1) return [];
  const tag = node.tagName;
  if (tag === "BUTTON" || tag === "SVG" || tag === "IMG") return [];
  if (tag === "BR") return [{ text: "\n" }];
  let next = style;
  if (tag === "STRONG" || tag === "B") next = { ...style, bold: true };
  else if (tag === "EM" || tag === "I") next = { ...style, italics: true };
  else if (tag === "DEL") next = { ...style, decoration: "lineThrough" };
  else if (tag === "A" && /^https?:/.test(node.href)) next = { ...style, color: BLUE, link: node.href };
  else if (tag === "CODE") {
    return runs(node.textContent, { ...style, font: "Mono", fontSize: 9, background: "#e9eef8" });
  }
  return [...node.childNodes].flatMap((child) => inline(child, next));
}

/* ---------- code blocks ---------- */

function tokenRuns(token, color) {
  if (typeof token === "string") return runs(token, { font: "Mono", ...(color && { color }) });
  const own = COLORS[token.type] || COLORS[token.alias] || color;
  return [].concat(token.content).flatMap((part) => tokenRuns(part, own));
}

function codeBlock(code, lang) {
  const name = { html: "markup", xml: "markup", js: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript", scss: "css", shell: "bash" }[lang] || lang;
  const grammar = Prism.languages[name];
  const source = code.replace(/\s+$/, "").replace(/\t/g, "    ");
  const text = grammar ? Prism.tokenize(source, grammar).flatMap((tk) => tokenRuns(tk)) : runs(source, { font: "Mono" });
  const label = lang && lang !== "text" ? lang.toUpperCase() : "CODE";
  return {
    unbreakable: source.split("\n").length <= 22,
    margin: [0, 4, 0, 12],
    table: {
      widths: ["*"],
      body: [
        [{ text: label, fontSize: 7.5, bold: true, color: MUTED, characterSpacing: 0.8, fillColor: "#e9eef8", margin: [0, 1, 0, 0] }],
        [{ text, fontSize: 8.6, color: NAVY, fillColor: CODE_BG, preserveLeadingSpaces: true, lineHeight: 1.15, margin: [0, 4, 0, 4] }],
      ],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: (i) => (i === 0 ? 3 : 0),
      vLineColor: () => BLUE,
      paddingLeft: () => 10,
      paddingRight: () => 10,
      paddingTop: () => 4,
      paddingBottom: () => 4,
    },
  };
}

/* ---------- blocks ---------- */

const gridLayout = {
  hLineWidth: () => 0.7,
  vLineWidth: () => 0.7,
  hLineColor: () => LINE,
  vLineColor: () => LINE,
  paddingLeft: () => 7,
  paddingRight: () => 7,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

function table(el) {
  const rows = [...el.querySelectorAll("tr")].map((tr) => [...tr.children]);
  if (!rows.length) return [];
  const cols = Math.max(...rows.map((r) => r.length));
  // Wider columns for longer text.
  const weight = Array.from({ length: cols }, (_, i) =>
    Math.min(60, Math.max(8, ...rows.map((r) => (r[i]?.textContent || "").length))),
  );
  const sum = weight.reduce((a, b) => a + b, 0);
  const usable = PAGE_WIDTH - cols * 14 - (cols + 1) * 0.7;
  const body = rows.map((row, y) =>
    Array.from({ length: cols }, (_, x) => ({
      text: row[x] ? inline(row[x]) : "",
      fontSize: 9.2,
      ...(y === 0
        ? { bold: true, fillColor: "#e8f1ff" }
        : y % 2 === 0
          ? { fillColor: "#f9fafd" }
          : {}),
    })),
  );
  return [
    {
      margin: [0, 4, 0, 12],
      table: { headerRows: 1, dontBreakRows: true, widths: weight.map((w) => (w / sum) * usable), body },
      layout: gridLayout,
    },
  ];
}

const BLOCK = "p,ul,ol,pre,table,blockquote,div,h1,h2,h3,h4,h5,h6";

function listItem(li, images) {
  if (!li.querySelector(BLOCK)) return { text: inline(li) };
  const stack = [];
  let line = [];
  const flush = () => {
    if (line.some((r) => r.text.trim())) stack.push({ text: line });
    line = [];
  };
  li.childNodes.forEach((child) => {
    if (child.nodeType === 1 && child.matches(BLOCK)) {
      flush();
      stack.push(...block(child, images));
    } else line.push(...inline(child));
  });
  flush();
  return { stack };
}

function block(el, images) {
  if (el.nodeType === 3) {
    return el.nodeValue.trim() ? [{ text: runs(el.nodeValue.trim(), {}), margin: [0, 0, 0, 8] }] : [];
  }
  if (el.nodeType !== 1 || el.matches(".dict-pop, button, svg")) return [];
  if (el.matches(".lc-static")) return [codeBlock(el.textContent, el.dataset.lang || "")];
  if (el.matches(".lc-play")) {
    return [codeBlock(el.dataset.code || "", el.dataset.lang || "")];
  }
  const tag = el.tagName;
  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    const size = level <= 2 ? 15 : level === 3 ? 12.5 : 11;
    return [
      {
        text: inline(el),
        fontSize: size,
        bold: true,
        color: level <= 2 ? BLUE : NAVY,
        margin: [0, level <= 2 ? 14 : 10, 0, 6],
        headlineLevel: level,
      },
    ];
  }
  if (tag === "P") {
    const out = [];
    const text = inline(el);
    if (text.some((r) => r.text.trim())) out.push({ text, margin: [0, 0, 0, 8] });
    el.querySelectorAll("img").forEach((img) => {
      const data = images.get(img.src);
      if (data) out.push({ image: data, fit: [PAGE_WIDTH, 320], margin: [0, 4, 0, 10] });
    });
    return out;
  }
  if (tag === "UL" || tag === "OL") {
    const items = [...el.children].map((li) => listItem(li, images));
    return [{ [tag === "UL" ? "ul" : "ol"]: items, markerColor: BLUE, margin: [2, 0, 0, 10] }];
  }
  if (tag === "BLOCKQUOTE") {
    return [
      {
        margin: [0, 4, 0, 12],
        table: {
          widths: ["*"],
          body: [[{ stack: [...el.childNodes].flatMap((c) => block(c, images)), fillColor: "#eef5ff" }]],
        },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: (i) => (i === 0 ? 3 : 0),
          vLineColor: () => BLUE,
          paddingLeft: () => 12,
          paddingRight: () => 12,
          paddingTop: () => 8,
          paddingBottom: () => 2,
        },
      },
    ];
  }
  if (tag === "TABLE") return table(el);
  if (tag === "PRE") return [codeBlock(el.textContent, "")];
  if (tag === "HR") {
    return [{ canvas: [{ type: "line", x1: 0, y1: 0, x2: PAGE_WIDTH, y2: 0, lineWidth: 0.7, lineColor: LINE }], margin: [0, 6, 0, 12] }];
  }
  return [...el.childNodes].flatMap((child) => block(child, images));
}

/* ---------- files ---------- */

async function toBase64(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not load " + url);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return { data: btoa(binary), type: res.headers.get("content-type") || "" };
}

let fontsReady;
function loadFonts() {
  if (!fontsReady) {
    const files = { "r.ttf": robotoR, "rb.ttf": robotoB, "ri.ttf": robotoI, "rbi.ttf": robotoBI, "s.ttf": symR, "sb.ttf": symB, "m.ttf": monoR, "mb.ttf": monoB };
    fontsReady = Promise.all(
      Object.entries(files).map(async ([name, url]) => [name, (await toBase64(url)).data]),
    )
      .then((list) => {
        pdfMake.addVirtualFileSystem(Object.fromEntries(list));
        pdfMake.addFonts({
          Roboto: { normal: "r.ttf", bold: "rb.ttf", italics: "ri.ttf", bolditalics: "rbi.ttf" },
          Sym: { normal: "s.ttf", bold: "sb.ttf", italics: "s.ttf", bolditalics: "sb.ttf" },
          Mono: { normal: "m.ttf", bold: "mb.ttf", italics: "m.ttf", bolditalics: "mb.ttf" },
        });
      })
      .catch((error) => {
        fontsReady = null;
        throw error;
      });
  }
  return fontsReady;
}

async function imageData(url) {
  try {
    const { data, type } = await toBase64(url);
    return /png|jpe?g/.test(type) ? `data:${type};base64,${data}` : null;
  } catch {
    return null;
  }
}

export async function downloadTheoryPdf({ root, title, section, label }) {
  await loadFonts();
  const images = new Map();
  await Promise.all(
    [...root.querySelectorAll("img")].map(async (img) => images.set(img.src, await imageData(img.src))),
  );
  const logo = await imageData(logoUrl);
  const heading = clean(title).trim();

  const unit = clean(section || "").trim();

  const doc = {
    info: { title: heading, author: "DevUp" },
    pageSize: "A4",
    pageMargins: [40, 52, 40, 52],
    defaultStyle: { font: "Roboto", fontSize: 10.4, lineHeight: 1.3, color: NAVY },
    header: (page) =>
      page === 1
        ? null
        : { text: unit ? `${unit} · ${heading}` : heading, alignment: "right", fontSize: 8.5, color: MUTED, margin: [40, 24, 40, 0] },
    footer: (page, pages) => ({
      margin: [40, 18, 40, 0],
      columns: [
        { text: "DevUp", bold: true, fontSize: 9, color: BLUE },
        { text: `${page} / ${pages}`, alignment: "right", fontSize: 9, color: MUTED },
      ],
    }),
    pageBreakBefore: (node) => Boolean(node.headlineLevel) && node.startPosition.verticalRatio > 0.87,
    content: [
      {
        columns: [
          logo ? { image: logo, fit: [26, 26], width: 32 } : { text: "", width: 0 },
          { text: "DevUp", fontSize: 15, bold: true, margin: [0, 3, 0, 0] },
          { text: label.toUpperCase(), alignment: "right", fontSize: 9, bold: true, color: BLUE, characterSpacing: 1.2, margin: [0, 7, 0, 0] },
        ],
        margin: [0, -8, 0, 18],
      },
      ...(unit ? [{ text: runs(unit, {}), fontSize: 11.5, bold: true, color: BLUE, margin: [0, 0, 0, 4] }] : []),
      { text: runs(heading, {}), fontSize: 23, bold: true, lineHeight: 1.15, margin: [0, 0, 0, 10] },
      { canvas: [{ type: "rect", x: 0, y: 0, w: 56, h: 4, r: 2, color: BLUE }], margin: [0, 0, 0, 16] },
      ...[...root.childNodes].flatMap((child) => block(child, images)),
    ],
  };

  const name = heading.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  await pdfMake.createPdf(doc).download(`${name || "lesson"}.pdf`);
}

import "./LessonContent.css";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import EditorImport from "react-simple-code-editor";
import Prism from "prismjs";
import "prismjs/components/prism-python";
import LessonAIChat from "./LessonAIChat";
import LessonNotes from "./LessonNotes";
import TheoryHighlighter from "./TheoryHighlighter.jsx";
import { useT } from "../i18n/useT";
import { runPy, warmupPy } from "./sims/pyClient.js";
import { lookupTerm } from "./dictionaryApi.js";

// Bu paket köhnə (CommonJS) formatdadır; bəzi Vite versiyalarında komponent .default içində gəlir
const Editor = EditorImport.default ?? EditorImport;

// Kod bu qədər işləyəndən sonra donub-donmadığını yoxlayırıq
const CHECK_AFTER_MS = 3000;
const REPLY_WAIT_MS = 1000;
// Worker bu qədər vaxtdan sonra özü bağlanır
const MAX_LIFETIME_MS = 30000;

// Worker-in içində console.log-u tutub nəticəni səhifəyə göndərən kiçik başlanğıc kodu
const WORKER_BOOT = `(function () {
  function fmt(v) {
    if (typeof v === "string") return v;
    if (v instanceof Error) return v.name + ": " + v.message;
    if (typeof v === "undefined") return "undefined";
    if (typeof v === "function") return String(v);
    try {
      var s = JSON.stringify(v, null, 2);
      return s === undefined ? String(v) : s;
    } catch (e) {
      return String(v);
    }
  }
  function send(kind, args) {
    postMessage({ kind: kind, text: Array.prototype.map.call(args, fmt).join(" ") });
  }
  console.log = function () { send("log", arguments); };
  console.info = console.log;
  console.debug = console.log;
  console.warn = function () { send("warn", arguments); };
  console.error = function () { send("error", arguments); };
  self.addEventListener("message", function (e) {
    if (e.data === "ping") postMessage({ kind: "pong" });
  });
  self.addEventListener("unhandledrejection", function (e) {
    send("error", ["Uncaught (in promise)", e.reason]);
  });
})();
`;

// srcdoc içində "#bölmə" linkləri səhifənin özünü yükləyir; onları əllə həmin bölməyə sürüşdürürük
const FRAGMENT_FIX = `
<script>
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("a[href^='#']");
  if (!a) return;
  e.preventDefault();
  var id = decodeURIComponent(a.getAttribute("href").slice(1));
  var el = id ? document.getElementById(id) : document.body;
  if (el) el.scrollIntoView();
});
</script>`;

// Theory-dəki bütün python blokları (sıra ilə). Bir blok run olanda ondan əvvəlki bloklar
// səssizcə işə salınır ki, yuxarıda yaradılan dəyişənlər (df, pd və s.) mövcud olsun.
const PyBlocksContext = createContext([]);

function collectPyBlocks(text) {
  const out = [];
  const re = /```python[^\n]*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(text))) out.push(m[1].replace(/\n$/, ""));
  return out;
}

function withPrelude(code, before) {
  const user = "exec(compile(" + JSON.stringify(code) + ', "<code>", "exec"), globals())';
  if (!before.length) return user;
  return [
    "import contextlib as _c, io as _io, sys as _s",
    "for _src in [" + before.map((b) => JSON.stringify(b)).join(", ") + "]:",
    "    try:",
    "        with _c.redirect_stdout(_io.StringIO()), _c.redirect_stderr(_io.StringIO()):",
    "            exec(_src, globals())",
    "    except BaseException:",
    "        pass",
    "if 'matplotlib.pyplot' in _s.modules:",
    "    _s.modules['matplotlib.pyplot'].close('all')",
    "del _c, _io, _s, _src",
    user,
  ].join("\n");
}

const LANG_LABEL = { javascript: "JavaScript", html: "HTML", python: "Python" };

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function highlight(code, lang) {
  const name = lang === "html" ? "markup" : lang;
  const grammar = Prism.languages[name];
  if (!grammar) return escapeHtml(code);
  return Prism.highlight(code, grammar, name);
}

function StaticCode({ lang, code }) {
  return (
    <div className="lc-static" data-lang={lang}>
      <pre tabIndex={0}>
        <code dangerouslySetInnerHTML={{ __html: highlight(code, lang) }} />
      </pre>
    </div>
  );
}

function Playground({ lang, initial }) {
  const { t } = useT();
  const isHtml = lang === "html";
  const isPy = lang === "python";
  const [code, setCode] = useState(initial);
  const [figs, setFigs] = useState([]);
  const [busy, setBusy] = useState(false);
  const pyBlocks = useContext(PyBlocksContext);
  const [lines, setLines] = useState([]);
  const [preview, setPreview] = useState(initial);
  const id = useId();
  const workerRef = useRef(null);
  const urlRef = useRef(null);
  const timersRef = useRef([]);

  function stop() {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }

  useEffect(() => () => stop(), []);

  useEffect(() => {
    if (isPy) warmupPy();
  }, [isPy]);

  function addLine(line) {
    setLines((prev) => [...prev, line]);
  }

  function runJs() {
    stop();
    setLines([]);

    let worker;
    try {
      const blob = new Blob([WORKER_BOOT + "\n" + code], {
        type: "text/javascript",
      });
      urlRef.current = URL.createObjectURL(blob);
      worker = new Worker(urlRef.current);
    } catch {
      addLine({
        kind: "error",
        text: t("This browser cannot run the code here."),
      });
      return;
    }
    workerRef.current = worker;

    let watchdog = 0;
    worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.kind === "pong") {
        clearTimeout(watchdog);
        return;
      }
      addLine(msg);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      addLine({ kind: "error", text: e.message || t("Something went wrong.") });
      stop();
    };

    timersRef.current.push(
      setTimeout(() => {
        worker.postMessage("ping");
        watchdog = setTimeout(() => {
          addLine({
            kind: "error",
            text: t("Stopped: the code ran for too long. Check for a loop that never ends."),
          });
          stop();
        }, REPLY_WAIT_MS);
        timersRef.current.push(watchdog);
      }, CHECK_AFTER_MS),
    );
    timersRef.current.push(setTimeout(stop, MAX_LIFETIME_MS));
  }

  async function runPython() {
    if (busy) return;
    setBusy(true);
    setLines([{ kind: "log", text: t("Running...") }]);
    setFigs([]);
    const at = pyBlocks.indexOf(initial);
    const before = at > 0 ? pyBlocks.slice(0, at) : [];
    const r = await runPy({ code: withPrelude(code, before), files: {}, checks: [] });
    const next = [];
    if (r.stdout) next.push({ kind: "log", text: r.stdout });
    if (r.error) next.push({ kind: "error", text: r.error });
    setLines(next);
    setFigs(r.images || []);
    setBusy(false);
  }

  function run() {
    if (isHtml) setPreview(code);
    else if (isPy) runPython();
    else runJs();
  }

  function reset() {
    stop();
    setCode(initial);
    setPreview("");
    setLines([]);
    setFigs([]);
  }

  return (
    <div className="lc-play" data-lang={lang} data-code={initial}>
      <div className="lc-play-bar">
        <span className="lc-play-lang">{LANG_LABEL[lang] || lang}</span>
        <div className="lc-play-actions">
          <button type="button" className="lc-btn" onClick={reset}>{t("lessoncontent.reset")}</button>
          <button type="button" className="lc-btn is-run" onClick={run} disabled={busy}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M8 5v14l11-7z" fill="currentColor" />
            </svg>{t("lessoncontent.run")}</button>
        </div>
      </div>

      <label className="lc-sr" htmlFor={id}>{t("lessoncontent.code_editor_press_escape_and")}</label>
      <div className="lc-play-editor">
        <Editor
          textareaId={id}
          value={code}
          onValueChange={setCode}
          highlight={(c) => highlight(c, lang)}
          padding={16}
          tabSize={isPy ? 4 : 2}
          textareaClassName="lc-textarea"
          style={{
            fontFamily:
              '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
            fontSize: 14,
            lineHeight: 1.7,
          }}
        />
      </div>

      {isHtml ? (
        <iframe
          className="lc-preview"
          title={t("lessoncontent.result")}
          sandbox="allow-scripts allow-forms"
          srcDoc={preview + FRAGMENT_FIX}
        />
      ) : (
        <div className="lc-out" tabIndex={0} role="log" aria-label={t("lessoncontent.output")}>
          <span className="lc-out-label">{t("lessoncontent.output")}</span>
          {lines.length === 0 && figs.length === 0 ? (
            <p className="lc-out-empty">{t("lessoncontent.press_run_to_see_the")}</p>
          ) : (
            lines.map((l, i) => (
              <pre key={i} className={"lc-line is-" + l.kind}>
                {l.text}
              </pre>
            ))
          )}
          {figs.map((b64, i) => (
            <img
              key={"fig" + i}
              className="lc-fig"
              src={"data:image/png;base64," + b64}
              alt={t("Chart output")}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const components = {
  // Kənar linklər yeni tabda açılır ki, dərs səhifəsi bağlanmasın
  a: ({ href, title, children }) => (
    <a href={href} title={title} target={href?.startsWith("#") ? undefined : "_blank"} rel="noopener noreferrer">
      {children}
    </a>
  ),
  pre: ({ children }) => <>{children}</>,
  code({ node, className, children }) {
    const text = String(children);
    const match = /language-(\w+)/.exec(className || "");

    if (!match && !text.includes("\n")) {
      return <code className="lc-inline">{children}</code>;
    }

    const lang = match ? match[1] : "text";
    const code = text.replace(/\n$/, "");
    const playable =
      node?.data?.meta === "playground" &&
      (lang === "javascript" || lang === "html" || lang === "python");

    if (playable) return <Playground lang={lang} initial={code} />;
    return <StaticCode lang={lang} code={code} />;
  },
  table: ({ children }) => (
    <div className="lc-table">
      <table>{children}</table>
    </div>
  ),
};

// "[CODE_PLAYGROUND]" + kod bloku -> interaktiv blok
function prepare(text) {
  return text.replace(/\[CODE_PLAYGROUND\]\s*\n```(\w+)/g, "```$1 playground");
}

// lessonId verilsə (yalnız theory hissəsində), sağda AI chat paneli göstərilir
export default function LessonContent({
  text,
  content,
  lessonId,
  lessonTitle,
}) {
  const { t } = useT();
  const raw = text ?? content ?? "";
  const pyBlocks = useMemo(() => collectPyBlocks(raw), [raw]);
  const [pop, setPop] = useState(null);
  const popSeq = useRef(0);

  // Select a word in the lesson and, if it is an IT term, a small card explains it.
  function onSelectEnd() {
    setTimeout(async () => {
      const sel = window.getSelection();
      const word = sel ? sel.toString().trim() : "";
      const my = ++popSeq.current;
      if (!word || word.length > 40 || word.includes("\n") || sel.rangeCount === 0) {
        setPop(null);
        return;
      }
      const node = sel.anchorNode?.parentElement;
      if (node?.closest(".lc-play, pre, textarea")) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const row = await lookupTerm(word);
      if (my !== popSeq.current) return;
      if (!row) {
        setPop(null);
        return;
      }
      const left = Math.min(Math.max(12, rect.left), window.innerWidth - 312);
      const below = rect.bottom + 10;
      const top = below + 150 > window.innerHeight ? Math.max(12, rect.top - 160) : below;
      setPop({ row, left, top });
    }, 0);
  }

  useEffect(() => {
    if (!pop) return undefined;
    const close = () => setPop(null);
    const onDown = (e) => {
      if (!e.target.closest?.(".dict-pop")) close();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", close);
    };
  }, [pop]);

  const body = (
    <div className="lc" onMouseUp={onSelectEnd} onTouchEnd={onSelectEnd}>
      {pop && (
        <div className="dict-pop" style={{ left: pop.left, top: pop.top }} role="note">
          <h4>
            {pop.row.term}
            <span className="dict-cat">{pop.row.category}</span>
          </h4>
          <p>{pop.row.short}</p>
        </div>
      )}
      <PyBlocksContext.Provider value={pyBlocks}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {prepare(raw)}
        </ReactMarkdown>
      </PyBlocksContext.Provider>
    </div>
  );

  if (!lessonId) return body;

  return (
    <div className="theory-with-ai">
      <div className="theory-main">
        <LessonNotes
          key={lessonId}
          lessonId={lessonId}
          lessonTitle={lessonTitle}
        />
        <TheoryHighlighter key={lessonId} lessonId={lessonId}>
          {t(body)}
        </TheoryHighlighter>
      </div>
      <LessonAIChat
        key={lessonId}
        lessonId={lessonId}
        lessonTitle={lessonTitle}
      />
    </div>
  );
}
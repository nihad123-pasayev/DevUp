import "./LessonLab.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import EditorImport from "react-simple-code-editor";
import Prism from "prismjs";
import LessonContent from "./LessonContent.jsx";
import PhonePreview from "./PhonePreview.jsx";
import SimView from "./sims/SimView.jsx";
import { evaluateSim } from "./sims/registry.js";
import { useT } from "../i18n/useT";
import { unknownCommandMessage } from "./commandInfo";
import { cssTools } from "./cssTools";

const Editor = EditorImport.default ?? EditorImport;

const RUN_LIMIT_MS = 3000;
const OK_MS = 4000;
const SOLUTION_AFTER = 2;

const BOOT = `(function () {
  self.__out = [];
  function fmt(v) {
    if (typeof v === "string") return v;
    if (v instanceof Error) return v.name + ": " + v.message;
    if (typeof v === "undefined") return "undefined";
    try {
      var s = JSON.stringify(v, null, 2);
      return s === undefined ? String(v) : s;
    } catch (e) {
      return String(v);
    }
  }
  function send(kind, args) {
    var t = Array.prototype.map.call(args, fmt).join(" ");
    self.__out.push(t);
    postMessage({ kind: kind, text: t });
  }
  console.log = function () { send("log", arguments); };
  console.info = console.log;
  console.debug = console.log;
  console.warn = function () { send("warn", arguments); };
  console.error = function () { send("error", arguments); };
})();
`;
const STATIC_LANGS = ["json", "module"];

const HTML_BOOT = (runId) => `<script>(function(){
  var RID = ${JSON.stringify(runId)};
  function fmt(v){
    if (typeof v === "string") return v;
    if (v instanceof Error) return v.name + ": " + v.message;
    if (typeof v === "undefined") return "undefined";
    try { var s = JSON.stringify(v, null, 2); return s === undefined ? String(v) : s; } catch (e) { return String(v); }
  }
  function send(kind, args){
    var t = Array.prototype.map.call(args, fmt).join(" ");
    parent.postMessage({ __ll: true, rid: RID, kind: kind, text: t }, "*");
  }
  console.log = function(){ send("log", arguments); };
  console.info = console.log; console.debug = console.log;
  console.warn = function(){ send("warn", arguments); };
  console.error = function(){ send("error", arguments); };
  window.addEventListener("error", function(e){ send("error", [e.message]); });
  window.addEventListener("unhandledrejection", function(e){ send("error", ["Unhandled promise: " + fmt(e.reason)]); });
})();</script>`;

function buildPreview(code, runId) {
  const boot = HTML_BOOT(runId);
  if (/<head[^>]*>/i.test(code))
    return code.replace(/<head[^>]*>/i, (m) => m + boot);
  return boot + code;
}

function hasVisibleContent(code) {
  const doc = new DOMParser().parseFromString(code, "text/html");
  doc.body
    .querySelectorAll("script,style,template,noscript")
    .forEach((n) => n.remove());
  return doc.body.children.length > 0 || doc.body.textContent.trim() !== "";
}
const SQL_GRAMMAR = {
  comment: /--.*|\/\*[\s\S]*?\*\//,
  string: /'(?:[^']|'')*'/,
  keyword:
    /\b(?:select|from|where|and|or|not|in|is|null|as|join|inner|left|right|full|outer|cross|on|using|group|by|order|having|limit|offset|distinct|union|all|insert|into|values|update|set|delete|create|alter|drop|table|index|unique|view|materialized|primary|key|foreign|references|default|check|constraint|add|column|rename|to|if|exists|begin|commit|rollback|savepoint|transaction|with|recursive|case|when|then|else|end|like|ilike|between|returning|conflict|do|nothing|cascade|restrict|explain|analyze|extension|function|returns|language|trigger|for|each|row|asc|desc|true|false|over|partition|window|cast|grant|revoke|to_tsvector|to_tsquery|using|gin|gist|btree|hash|generated|always|stored|serial|uuid|text|integer|int|bigint|boolean|numeric|varchar|timestamptz|timestamp|date|jsonb|json)\b/i,
  function: /\b[a-z_][a-z0-9_]*(?=\()/i,
  number: /\b\d+(?:\.\d+)?\b/,
  operator: /<=|>=|<>|!=|::|\|\||[=<>+\-*/%]/,
  punctuation: /[;(),.]/,
};

const GRAPHQL_GRAMMAR = {
  comment: /#.*/,
  string: /"(?:\\.|[^\\"\r\n])*"/,
  keyword:
    /\b(?:query|mutation|subscription|fragment|on|type|input|enum|interface|union|scalar|schema|extend|implements|directive)\b/,
  boolean: /\b(?:true|false|null)\b/,
  number: /-?\b\d+(?:\.\d+)?\b/,
  "class-name": /\b[A-Z][A-Za-z0-9_]*\b/,
  variable: /\$[A-Za-z_]\w*/,
  punctuation: /[!(){}[\]:=,|&@.]/,
};

const TS_KEYWORDS =
  /\b(?:abstract|as|async|await|break|case|catch|class|const|continue|declare|default|delete|do|else|enum|export|extends|finally|for|from|function|get|if|implements|import|in|infer|instanceof|interface|is|keyof|let|module|namespace|new|of|private|protected|public|readonly|return|satisfies|set|static|switch|throw|try|type|typeof|var|void|while|with|yield)\b/;
const TS_GRAMMAR = Prism.languages.extend("javascript", {
  keyword: TS_KEYWORDS,
  builtin: /\b(?:string|number|boolean|any|unknown|never|object|symbol|bigint)\b/,
});

const LANG_LABELS = {
  html: "HTML",
  css: "CSS",
  json: "JSON",
  sql: "SQL",
  typescript: "TypeScript",
  graphql: "GraphQL",
  javascript: "JavaScript",
  dart: "Dart",
  tsx: "TSX",
};

function highlightCode(code, lang, label) {
  const key = String(label || lang || "javascript").toLowerCase();
  if (key === "html") {
    const g = Prism.languages.markup || Prism.languages.html || Prism.languages.javascript;
    return Prism.highlight(code, g, "markup");
  }
  if (key === "css" && Prism.languages.css) return Prism.highlight(code, Prism.languages.css, "css");
  if (key === "sql") return Prism.highlight(code, SQL_GRAMMAR, "sql");
  if (key === "graphql") return Prism.highlight(code, GRAPHQL_GRAMMAR, "graphql");
  if (key === "typescript" || key === "tsx")
    return Prism.highlight(code, TS_GRAMMAR, "typescript");
  if (key === "dart" && Prism.languages.clike)
    return Prism.highlight(code, Prism.languages.clike, "clike");
  return Prism.highlight(code, Prism.languages.javascript, "javascript");
}

function runHtmlChecks(code, tests) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(code, "text/html");
  const { css, prop, has } = cssTools(doc);
  const results = tests.map((t) => {
    try {
      const fn = new Function("doc", "code", "css", "prop", "has", "return !!(" + t + ");");
      return fn(doc, code, css, prop, has);
    } catch {
      return false;
    }
  });
  return { lines: [], results };
}

function runInWorker(code, tests) {
  return new Promise((resolve) => {
    const lines = [];
    let worker = null;
    let url = null;
    let timer = 0;
    let finished = false;

    function finish(extra) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (worker) worker.terminate();
      if (url) URL.revokeObjectURL(url);
      resolve({ lines, ...extra });
    }

    const probes = tests
      .map((t) => "try{__r.push(!!(" + t + "))}catch(__e){__r.push(false)}")
      .join("");
    const tail =
      "\n;(function(){var __r=[];" +
      probes +
      'postMessage({kind:"checks",results:__r});})();';

    try {
      url = URL.createObjectURL(
        new Blob([BOOT + "\n" + code + tail], { type: "text/javascript" }),
      );
      worker = new Worker(url);
    } catch {
      finish({ error: "This browser cannot run the code here." });
      return;
    }

    worker.onmessage = (e) => {
      const m = e.data;
      if (m.kind === "checks") finish({ results: m.results });
      else lines.push(m);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      finish({ error: e.message || "Something went wrong." });
    };
    timer = setTimeout(
      () => finish({ error: "Your code ran for too long." }),
      RUN_LIMIT_MS,
    );
  });
}

function Tick() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

function readSaved(key) {
  if (!key) return null;
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export default function LessonLab({ data, done, onComplete, saveKey: saveKeyProp, noSolution }) {
  const { t } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const steps = data?.steps || [];
  // Every lab gets its own save slot automatically (page address + its step titles)
  const saveKey = saveKeyProp || "dp-lab:" + location.pathname + ":" + hashStr(steps.map((x) => x.title || "").join("|"));
  const editorId = useId();
  const [saved0] = useState(() => readSaved(saveKey));
  const [index, setIndex] = useState(() => (saved0 && saved0.index < steps.length ? saved0.index : 0));
  const [codes, setCodes] = useState(() => (saved0?.codes?.length === steps.length ? saved0.codes : steps.map((s) => s.starter || "")));
  const [answers, setAnswers] = useState(() => saved0?.answers || {});
  const [passed, setPassed] = useState(() => (saved0?.passed?.length === steps.length ? saved0.passed : steps.map(() => !!done)));
  const [fails, setFails] = useState(() => steps.map(() => 0));
  const [out, setOut] = useState({ lines: [], error: "" });
  const [htmlPreview, setHtmlPreview] = useState("");
  const [msg, setMsg] = useState(null);
  const [hint, setHint] = useState(false);
  const [sims, setSims] = useState(() => saved0?.sims || {});
  const [simAns, setSimAns] = useState(() => saved0?.simAns || {});
  const [busy, setBusy] = useState(false);
  const [htmlLogs, setHtmlLogs] = useState([]);
  const [htmlVisual, setHtmlVisual] = useState(true);
  const runIdRef = useRef("");

  // === TERMINAL STATE ===
  const [termHistory, setTermHistory] = useState([]);
  const [termInput, setTermInput] = useState("");
  const [termTaskIdx, setTermTaskIdx] = useState(0);
  // ======================

  const timerRef = useRef(0);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      clearTimeout(timerRef.current);
    };
  }, []);
  useEffect(() => {
    function onMsg(e) {
      const m = e.data;
      if (!m || !m.__ll || m.rid !== runIdRef.current) return;
      setHtmlLogs((prev) => [...prev, { kind: m.kind, text: m.text }]);
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  // === SAVE / LEAVE GUARD ===
  const snapshot = useMemo(() => {
    try {
      return JSON.stringify({ index, codes, answers, passed, sims, simAns });
    } catch {
      return "";
    }
  }, [index, codes, answers, passed, sims, simAns]);
  const [savedSnap, setSavedSnap] = useState(() => (saved0 ? JSON.stringify(saved0) : null));
  const [baseSnap] = useState(snapshot);
  // Switching steps only changes `index`; that alone is not unsaved work
  const noIndex = (x) => {
    try {
      const o = JSON.parse(x);
      delete o.index;
      return JSON.stringify(o);
    } catch {
      return x;
    }
  };
  const dirty = !!saveKey && noIndex(snapshot) !== noIndex(savedSnap ?? baseSnap);
  const [leave, setLeave] = useState(null); // {to: string|number}
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  function saveNow() {
    if (!saveKey) return;
    try {
      localStorage.setItem(saveKey, snapshot);
      setSavedSnap(snapshot);
    } catch {
      /* storage full or blocked */
    }
  }

  useEffect(() => {
    if (!dirty) return undefined;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    function onClick(e) {
      if (!dirtyRef.current) return;
      const a = e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || e.defaultPrevented) return;
      const href = a.getAttribute("href") || "";
      if (!href || href.startsWith("#") || /^(https?:)?\/\//.test(href)) return;
      e.preventDefault();
      e.stopPropagation();
      setLeave({ to: href });
    }
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  // Browser "back" button: one guard entry is pushed when the lab opens
  useEffect(() => {
    if (!saveKey) return undefined;
    window.history.pushState({ labGuard: true }, "");
    const onPop = () => {
      if (dirtyRef.current) {
        window.history.pushState({ labGuard: true }, "");
        setLeave({ to: -1 });
      } else {
        window.removeEventListener("popstate", onPop);
        navigate(-1);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [saveKey, navigate]);

  function doLeave(save) {
    if (save) saveNow();
    const to = leave.to;
    dirtyRef.current = false;
    setLeave(null);
    // let the guard listeners go before navigating
    setTimeout(() => navigate(to === -1 ? -2 : to), 0);
  }
  // ==========================

  if (steps.length === 0) return null;

  const step = steps[index];
  const isForm = step.type === "form";
  const isTerminal = step.type === "terminal";
  const isSim = step.type === "sim";
  const stepLang = (step.language || "javascript").toLowerCase();
  const isHtml = stepLang === "html";
  const isStatic = STATIC_LANGS.includes(stepLang) || !!step.preview;
  const labelKey = String(step.label || (isHtml ? "html" : stepLang)).toLowerCase();
  const langLabel = LANG_LABELS[labelKey] || "JavaScript";

  function go(i) {
    clearTimeout(timerRef.current);
    setIndex(i);
    setMsg(null);
    setHint(false);
    setOut({ lines: [], error: "" });
    setHtmlPreview("");

    setTermHistory([]);
    setTermInput("");
    setTermTaskIdx(0);
    setHtmlLogs([]);
    runIdRef.current = "";
  }

  function setCode(value) {
    setCodes((prev) => prev.map((c, i) => (i === index ? value : c)));
  }

  function previewHtml(code) {
    const rid = Math.random().toString(36).slice(2);
    runIdRef.current = rid;
    setHtmlLogs([]);
    setHtmlVisual(hasVisibleContent(code));
    setHtmlPreview(buildPreview(code, rid));
  }

  async function run() {
    if (step.preview) return;
    if (isHtml) {
      previewHtml(codes[index]);
      return;
    }
    if (isStatic) {
      setOut({
        lines: [
          {
            kind: "log",
            text: t("This step is not run. Press Check my answer to test it."),
          },
        ],
        error: "",
      });
      return;
    }
    const r = await runInWorker(codes[index], []);
    if (aliveRef.current) setOut({ lines: r.lines, error: r.error || "" });
  }

  // ==== TERMINAL MƏNTİQİ ====
  function finishTerminalTask(task, cmdTyped, output = "") {
    const newHistory = [
      ...termHistory,
      { in: cmdTyped, out: output || task.success_message },
    ];
    setTermHistory(newHistory);
    setTermInput("");

    const nextTaskIdx = termTaskIdx + 1;
    setTermTaskIdx(nextTaskIdx);

    if (nextTaskIdx >= step.tasks.length) {
      const nextPassed = passed.map((p, i) => (i === index ? true : p));
      setPassed(nextPassed);
      const finished = nextPassed.every(Boolean);
      setMsg({
        type: "ok",
        items: [
          finished
            ? "Lab complete! Great job."
            : "Terminal tasks complete! You can go to the next step.",
        ],
      });
      timerRef.current = setTimeout(() => setMsg(null), OK_MS);
      if (finished && onComplete) onComplete();
    }
  }

  function handleTermKey(e) {
    const currentTask = step.tasks[termTaskIdx];

    if (e.key === "Tab") {
      e.preventDefault();
      if (currentTask && currentTask.action === "tab_completion") {
        finishTerminalTask(currentTask, termInput + " [Tab]");
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (currentTask && currentTask.action === "command_history") {
        finishTerminalTask(currentTask, "[Arrow Up]");
      } else if (termHistory.length > 0) {
        setTermInput(termHistory[termHistory.length - 1].in);
      }
      return;
    }

    if (e.key === "c" && e.ctrlKey) {
      if (currentTask && currentTask.action === "interrupt_command") {
        e.preventDefault();
        finishTerminalTask(currentTask, "[Ctrl+C]");
      }
      return;
    }

    if (e.key === "Enter") {
      const cmd = termInput.trim();
      if (!cmd) return;

      if (cmd === "clear") {
        setTermHistory([]);
        setTermInput("");
        return;
      }

      if (
        currentTask &&
        currentTask.expected_commands &&
        currentTask.expected_commands.includes(cmd)
      ) {
        finishTerminalTask(currentTask, cmd);
      } else {
                const baseCmd = cmd.split(/\s+/)[0];
        const knownCommands = { ...(data?.known_commands || {}), ...(step?.known_commands || {}) };
        const expectedBase = (currentTask?.expected_commands || []).map((c) => c.split(/\s+/)[0]);
        let errorOutput = "";

        if (expectedBase.includes(baseCmd)) {
          errorOutput = `Almost: '${baseCmd}' is the right command, but the options or arguments are not what this task asks for. Read the task again and try again.`;
        } else {
          errorOutput = unknownCommandMessage(baseCmd, { extra: knownCommands, available: expectedBase });
        }

        setTermHistory((prev) => [
          ...prev,
          { in: cmd, out: errorOutput, err: true },
        ]);
        setTermInput("");
      }
    }
  }
  // ==========================

  async function check() {
    if (busy || isTerminal) return;
    setBusy(true);
    clearTimeout(timerRef.current);
    const problems = [];

    if (isSim) {
      problems.push(...evaluateSim(step, sims[index], simAns[index]));
    } else if (isForm) {
      for (const f of step.fields || []) {
        const v = String(answers[index + ":" + f.id] ?? "").trim();
        let ok;
        if (f.kind === "select") {
          ok = v === f.answer;
        } else {
          const n = Number(v);
          ok = v !== "" && (f.ok ? f.ok.includes(n) : n >= (f.min ?? 0));
        }
        if (!ok) problems.push(f.fail);
      }
    } else if (isHtml || isStatic) {
      const checks = step.checks || [];
      if (isHtml) previewHtml(codes[index]);
      const r = runHtmlChecks(
        codes[index],
        checks.map((c) => c.test),
      );
      checks.forEach((c, i) => {
        if (!r.results[i]) problems.push(c.fail);
      });
    } else {
      const checks = step.checks || [];
      const r = await runInWorker(
        codes[index],
        checks.map((c) => c.test),
      );
      if (!aliveRef.current) return;
      setOut({ lines: r.lines, error: r.error || "" });
      if (r.error) {
        problems.push("There is a problem in your code: " + r.error);
      } else {
        checks.forEach((c, i) => {
          if (!r.results[i]) problems.push(c.fail);
        });
      }
    }

    setBusy(false);

    if (problems.length === 0) {
      const nextPassed = passed.map((p, i) => (i === index ? true : p));
      setPassed(nextPassed);
      const finished = nextPassed.every(Boolean);
      setMsg({
        type: "ok",
        items: [
          finished
            ? "Lab complete! Great job."
            : "Correct! You can go to the next step.",
        ],
      });
      timerRef.current = setTimeout(() => setMsg(null), OK_MS);
      if (finished && onComplete) onComplete();
    } else {
      setFails((prev) => prev.map((n, i) => (i === index ? n + 1 : n)));
      setMsg({ type: "error", items: problems });
    }
  }

  function showSolution() {
    setCode(step.solution || "");
    setMsg({
      type: "info",
      items: [
        "The solution is in the editor. Read it, then press Check my answer.",
      ],
    });
  }

  function setAnswer(key, value) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="ll">
      <div className="ll-left">
        {isSim ? (
          <SimView
            step={noSolution ? { ...step, solution: undefined } : step}
            simKey={"sim-" + index}
            value={sims[index]}
            onChange={(v) => setSims((p) => ({ ...p, [index]: v }))}
            answers={simAns[index]}
            onAnswers={(v) => setSimAns((p) => ({ ...p, [index]: v }))}
          />
        ) : isForm ? (
          <div className="ll-form">
            <h3>{t("lessonlab.your_answers")}</h3>
            {(step.fields || []).map((f) => {
              const key = index + ":" + f.id;
              return (
                <label key={key} className="ll-field">
                  <span>{t(f.label)}</span>
                  {f.kind === "select" ? (
                    <select
                      value={answers[key] ?? ""}
                      onChange={(e) => setAnswer(key, e.target.value)}
                    >
                      <option value="">{t("lessonlab.choose")}</option>
                      {f.options.map((o) => (
                        <option key={o} value={o}>
                          {t(o)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      inputMode="numeric"
                      value={answers[key] ?? ""}
                      onChange={(e) => setAnswer(key, e.target.value)}
                    />
                  )}
                </label>
              );
            })}
          </div>
        ) : isTerminal ? (
          <div
            className="ll-terminal"
            style={{
              backgroundColor: "#1e1e1e",
              color: "#d4d4d4",
              padding: "16px",
              borderRadius: "8px",
              fontFamily: "monospace",
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: "450px",
            }}
          >
            <div
              className="ll-bar"
              style={{
                marginBottom: "12px",
                borderBottom: "1px solid #333",
                paddingBottom: "8px",
              }}
            >
              <span className="ll-lang">{t("lessonlab.terminal")}</span>
              <div className="ll-bar-actions">
                <button
                  type="button"
                  className="ll-tool"
                  onClick={() => {
                    setTermHistory([]);
                    setTermInput("");
                    setTermTaskIdx(0);
                  }}
                >{t("lessonlab.reset")}</button>
              </div>
            </div>

            <div
              style={{
                flexGrow: 1,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
              }}
            >
              <div>
                {termHistory.map((h, i) => (
                  <div key={i} style={{ marginBottom: "6px" }}>
                    <div style={{ color: "#4af626" }}>
                      student@linux:~$ {t(h.in)}
                    </div>
                    {h.out && (
                      <div
                        style={{
                          color: h.err ? "#f44336" : "#d4d4d4",
                          whiteSpace: "pre-wrap",
                          marginTop: "4px",
                        }}
                      >
                        {t(h.out)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                marginTop: "12px",
              }}
            >
              <span style={{ color: "#4af626", marginRight: "8px" }}>{t("lessonlab.student_linux")}</span>
              <input
                type="text"
                value={termInput}
                onChange={(e) => setTermInput(e.target.value)}
                onKeyDown={handleTermKey}
                style={{
                  backgroundColor: "transparent",
                  border: "none",
                  color: "#d4d4d4",
                  outline: "none",
                  flexGrow: 1,
                  fontFamily: "monospace",
                  fontSize: "14px",
                }}
                autoFocus
                autoComplete="off"
                spellCheck="false"
              />
            </div>
          </div>
        ) : (
          <div className="ll-code">
            <div className="ll-bar">
              <span className="ll-lang">{t(langLabel)}</span>
              <div className="ll-bar-actions">
                <button
                  type="button"
                  className="ll-tool"
                  onClick={() => setCode(step.starter || "")}
                >{t("lessonlab.reset")}</button>
                <button type="button" className="ll-tool is-run" onClick={run}>
                  <svg
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    aria-hidden="true"
                  >
                    <path d="M8 5v14l11-7z" fill="currentColor" />
                  </svg>{t("lessonlab.run")}</button>
              </div>
            </div>

            <label className="ll-sr" htmlFor={editorId}>{t("lessonlab.code_editor_press_escape_and")}</label>
            <div className="ll-editor">
              <Editor
                textareaId={editorId}
                value={codes[index]}
                onValueChange={setCode}
                highlight={(code) => highlightCode(code, stepLang, step.label)}
                padding={16}
                tabSize={2}
                textareaClassName="ll-textarea"
                style={{
                  fontFamily:
                    '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
                  fontSize: 14,
                  lineHeight: 1.7,
                }}
              />
            </div>

            {step.preview && (
              <PhonePreview kind={step.preview} code={codes[index]} />
            )}
            <div
              className="ll-out"
              style={step.preview ? { display: "none" } : undefined}
              tabIndex={0}
              role="log"
              aria-label={t("lessonlab.output")}
            >
              <span className="ll-out-label">
                {isHtml ? (htmlVisual ? t("Preview") : t("Console")) : t("Output")}
              </span>
              {isHtml ? (
                htmlPreview ? (
                  <>
                    <iframe
                      title={t("lessonlab.html_preview")}
                      srcDoc={htmlPreview}
                      sandbox="allow-scripts"
                      style={
                        htmlVisual
                          ? {
                              width: "100%",
                              minHeight: "150px",
                              border: "none",
                              background: "#fff",
                              borderRadius: "4px",
                            }
                          : { display: "none" }
                      }
                    />
                    {htmlLogs.length > 0 && (
                      <div
                        style={{
                          marginTop: htmlVisual ? "10px" : 0,
                          padding: "12px 14px",
                          background: "#1e1e1e",
                          color: "#d4d4d4",
                          borderRadius: "8px",
                          fontFamily: "monospace",
                          fontSize: "13px",
                        }}
                      >
                        {htmlVisual && (
                          <div style={{ color: "#888", marginBottom: "6px" }}>{t("lessonlab.console")}</div>
                        )}
                        {htmlLogs.map((l, i) => (
                          <pre
                            key={i}
                            style={{
                              margin: "0 0 4px",
                              whiteSpace: "pre-wrap",
                              color:
                                l.kind === "error"
                                  ? "#f44336"
                                  : l.kind === "warn"
                                    ? "#ffb300"
                                    : "#d4d4d4",
                            }}
                          >
                            {l.text}
                          </pre>
                        ))}
                      </div>
                    )}
                    {!htmlVisual && htmlLogs.length === 0 && (
                      <p className="ll-out-empty">{t("lessonlab.the_code_ran_nothing_was")}</p>
                    )}
                  </>
                ) : (
                  <p className="ll-out-empty">{t("lessonlab.press_run_to_preview_your")}</p>
                )
              ) : (
                <>
                  {out.lines.length === 0 && !out.error ? (
                    <p className="ll-out-empty">{t("lessonlab.press_run_to_see_the")}</p>
                  ) : (
                    out.lines.map((l, i) => (
                      <pre key={i} className={"ll-line is-" + l.kind}>
                        {l.text}
                      </pre>
                    ))
                  )}
                  {out.error && (
                    <pre className="ll-line is-error">{out.error}</pre>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="ll-right">
        <ol className="ll-steps" aria-label={t("lessonlab.lab_steps")}>
          {steps.map((s, i) => {
            const open = true;
            return (
              <li key={i}>
                <button
                  type="button"
                  className={
                    "ll-dot" +
                    (i === index ? " is-current" : "") +
                    (passed[i] ? " is-done" : "")
                  }
                  disabled={!open}
                  onClick={() => go(i)}
                  aria-label={"Step " + (i + 1) + (passed[i] ? " (done)" : "")}
                  aria-current={i === index ? "step" : undefined}
                >
                  {passed[i] ? <Tick /> : i + 1}
                </button>
              </li>
            );
          })}
        </ol>

        <p className="ll-count">
          {t("lessonlab.step_of", { n: index + 1, total: steps.length })}
        </p>
        <h2>{t(step.title)}</h2>
        <LessonContent key={"ll-text-" + index} text={step.text} />

        {isTerminal && step.tasks && (
          <div
            style={{
              marginTop: "24px",
              padding: "16px",
              backgroundColor: "rgba(0,0,0,0.03)",
              border: "1px solid rgba(0,0,0,0.1)",
              borderRadius: "8px",
            }}
          >
            <h3 style={{ margin: "0 0 12px 0", fontSize: "16px" }}>{t("lessonlab.tasks")}</h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {step.tasks.map((tx, i) => {
                const isDone = i < termTaskIdx;
                const isCurrent = i === termTaskIdx;
                return (
                  <li
                    key={i}
                    style={{
                      padding: "8px 0",
                      color: isDone
                        ? "var(--color-success, #059669)"
                        : isCurrent
                          ? "inherit"
                          : "#888",
                      fontWeight: isCurrent ? "600" : "normal",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "8px",
                    }}
                  >
                    <span style={{ flexShrink: 0 }}>
                      {isDone ? "✓" : isCurrent ? "👉" : "○"}
                    </span>
                    <span>{t(tx.instruction)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {hint && step.hint && (
          <div className="ll-hint">
            <strong>{t("lessonlab.hint")}</strong> {t(step.hint)}
          </div>
        )}

        <div className="ll-actions">
          {step.hint && !hint && (
            <button
              type="button"
              className="ll-act"
              onClick={() => setHint(true)}
            >{t("lessonlab.show_hint")}</button>
          )}
          {!isForm &&
            !isTerminal &&
            !isSim &&
            !noSolution &&
            step.solution &&
            fails[index] >= SOLUTION_AFTER && (
              <button type="button" className="ll-act" onClick={showSolution}>{t("lessonlab.show_solution")}</button>
            )}

          {saveKey && (
            <button type="button" className="ll-act" onClick={saveNow} disabled={!dirty}>
              {dirty ? "Save progress" : "Saved ✓"}
            </button>
          )}

          {!isTerminal && (
            <button
              type="button"
              className="ll-act is-primary"
              onClick={check}
              disabled={busy}
            >{t("lessonlab.check_my_answer")}</button>
          )}

          {passed[index] && index < steps.length - 1 && (
            <button
              type="button"
              className="ll-act"
              onClick={() => go(index + 1)}
            >{t("lessonlab.next_step")}</button>
          )}
        </div>

        {msg && (
          <div
            className={"ll-msg is-" + msg.type}
            role="status"
            aria-live="polite"
          >
            {msg.type === "ok" && <strong>{t("lessonlab.success")}</strong>}
            {msg.type === "error" && <strong>{t("lessonlab.not_quite_yet")}</strong>}
            <ul>
              {msg.items.map((tx, i) => (
                <li key={i}>{t(tx)}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {leave && (
        <div className="ll-leave" role="dialog" aria-modal="true" aria-label="Unsaved progress">
          <div className="ll-leave-card">
            <h3>You have unsaved progress</h3>
            <p>If you leave now, what you did in this lab since the last save will be lost.</p>
            <div className="ll-leave-actions">
              <button type="button" className="ll-act is-primary" onClick={() => doLeave(true)}>Save and leave</button>
              <button type="button" className="ll-act" onClick={() => doLeave(false)}>Leave without saving</button>
              <button type="button" className="ll-act" onClick={() => setLeave(null)}>Stay</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
import "./CapstonePage.css";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  SandpackProvider,
  SandpackCodeEditor,
  SandpackFileExplorer,
  SandpackPreview,
  SandpackConsole,
  useSandpack,
} from "@codesandbox/sandpack-react";
import { supabase } from "../supabaseclient.js";
import { markLessonComplete } from "../progress.js";
import { playCelebration } from "./UnitCelebration.js";
import PhonePreview from "./PhonePreview.jsx";
import { useT } from "../i18n/useT";

import { THEMES } from "../shop/catalog.js";
import { useCosmetics } from "../shop/cosmetics.js";

const THEME = {
  colors: {
    surface1: "#0f1a2e",
    surface2: "#22345a",
    surface3: "#18294a",
    clickable: "#8da2c0",
    base: "#c5d0e2",
    disabled: "#4b5d7d",
    hover: "#ffffff",
    accent: "#6cb2ff",
    error: "#ff9b9b",
    errorSurface: "#3a1c24",
  },
  syntax: {
    plain: "#c5d0e2",
    comment: { color: "#8da2c0", fontStyle: "italic" },
    keyword: "#6cb2ff",
    tag: "#5fe0cf",
    punctuation: "#c5d0e2",
    definition: "#e8dc9b",
    property: "#9ddcff",
    static: "#b5e0a0",
    string: "#f0a77e",
  },
  font: {
    body: "Inter, system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
    size: "13.5px",
    lineHeight: "22px",
  },
};

function editorTheme(id) {
  const c = THEMES[id];
  if (!c) return THEME;
  return {
    ...THEME,
    colors: { ...THEME.colors, surface1: c.bg, base: c.text },
    syntax: {
      plain: c.text,
      comment: { color: c.comment, fontStyle: "italic" },
      keyword: c.keyword,
      tag: c.keyword,
      punctuation: c.text,
      definition: c.func,
      property: c.func,
      static: c.number,
      string: c.string,
    },
  };
}

const storeKey = (id) => "capstone:" + id;
function readStore(id) {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(id)));
    if (v && typeof v === "object")
      return { part: 0, done: [], code: {}, manual: {}, fields: {}, ...v };
  } catch {
    /* ignore */
  }
  return { part: 0, done: [], code: {}, manual: {}, fields: {} };
}
function writeStore(id, data) {
  try {
    localStorage.setItem(storeKey(id), JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

// `kod` yazılışını <code> elementinə çevirir
function rich(text) {
  return String(text || "")
    .split(/(`[^`]+`)/g)
    .map((s, i) =>
      s.startsWith("`") && s.endsWith("`") ? (
        <code key={i}>{s.slice(1, -1)}</code>
      ) : (
        s
      ),
    );
}

function Tick({ size = 12 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#fff"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

function matches(pattern, text) {
  try {
    return new RegExp(pattern, "i").test(text);
  } catch {
    return false;
  }
}

// Yoxlama: test = regex mənbəsi (böyük/kiçik hərf fərqi yoxdur), "!" ilə başlasa olmamalıdır
function runChecks(part, files, extra = {}) {
  // Şərhlərdəki (TODO) mətn yoxlamaya düşməsin
  const strip = (t, path) => {
    let out = String(t)
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    if (/\.(js|jsx|ts|tsx)$/.test(path))
      out = out.replace(/(^|\s)\/\/.*$/gm, "$1");
    return out;
  };
  const entries = Object.entries(files).map(([p, f]) => [
    p,
    { code: strip(f.code, p) },
  ]);
  const result = {};
  for (const task of part.tasks) {
    let fail = null;
    if (task.manual) {
      result[task.id] = extra.manual?.[task.id]
        ? { ok: true }
        : {
            ok: false,
            fail: task.manualFail || "Tick the box when you have done this.",
          };
      continue;
    }
    for (const c of task.checks || []) {
      const src = c.field
        ? String(extra.fields?.[c.field] || "")
        : c.file
          ? entries
              .filter(([p]) => p.endsWith(c.file))
              .map(([, f]) => f.code)
              .join("\n")
          : entries.map(([, f]) => f.code).join("\n");
      const neg = c.test.startsWith("!");
      const hit = matches(neg ? c.test.slice(1) : c.test, src);
      if (neg ? hit : !hit) {
        fail = c.fail;
        break;
      }
    }
    result[task.id] = fail ? { ok: false, fail } : { ok: true };
  }
  return result;
}

const GH_KEY = "devup-github-oauth";
const GITHUB_CLIENT_ID = "Ov23lisVxvptOscjDD40";

// GitHub istifadəçini ?code=&state= ilə qaytarıbsa, kodu qaytarır
function readGithubCallback(lessonId) {
  try {
    const p = new URLSearchParams(window.location.search);
    const code = p.get("code");
    const state = p.get("state");
    const saved = JSON.parse(sessionStorage.getItem(GH_KEY) || "null");
    if (
      code &&
      state &&
      saved &&
      saved.state === state &&
      String(saved.lessonId) === String(lessonId)
    )
      return code;
  } catch {
    /* ignore */
  }
  return null;
}

async function githubError(error) {
  try {
    const body = await error.context.json();
    if (body?.error) return body.error;
  } catch {
    /* ignore */
  }
  return "Could not upload to GitHub. Try again.";
}

function Workspace({ lessonId, title, data, store, setStore, onReset }) {
  const { t } = useT();
  const navigate = useNavigate();
  const { sandpack } = useSandpack();
  const parts = data.parts;
  const partIdx = Math.min(store.part, parts.length - 1);
  const part = parts[partIdx];
  const [results, setResults] = useState(null);
  const [tab, setTab] = useState("preview");
  const [big, setBig] = useState(false);

  // React Native hissələri telefon preview-unda göstərilir
  const isPhone = !!part.deps?.["react-native-web"];
  // Flutter hissələri DartPad-da göstərilir
  const isDart = data.preview === "dartpad";
  const dartCode = useMemo(() => {
    const f =
      sandpack.files["/main.dart"] ||
      Object.entries(sandpack.files).find(([p]) => p.endsWith(".dart"))?.[1];
    return f ? (typeof f === "string" ? f : f.code) : "";
  }, [sandpack.files]);
  const phoneFiles = useMemo(() => {
    const out = {};
    Object.entries(sandpack.files).forEach(([p, f]) => {
      if (/\.(tsx?|jsx?)$/.test(p)) out[p] = typeof f === "string" ? f : f.code;
    });
    return out;
  }, [sandpack.files]);

  useEffect(() => {
    if (!big) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setBig(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);
  const [saving, setSaving] = useState(false);
  const timer = useRef(null);

  const allDone =
    parts.length >= (data.total || parts.length) &&
    parts.every((_, i) => store.done.includes(i));
  const partDone = store.done.includes(partIdx);
  const passedCount = results
    ? part.tasks.filter((t) => results[t.id]?.ok).length
    : partDone
      ? part.tasks.length
      : 0;
  const firstFail = results
    ? part.tasks.map((t) => results[t.id]).find((r) => r && !r.ok)
    : null;

  // Kod dəyişəndə 600ms sonra yadda saxla
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setStore((s) => {
        const next = { ...s, code: { ...s.code, [partIdx]: sandpack.files } };
        writeStore(lessonId, next);
        return next;
      });
    }, 600);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sandpack.files]);

  function check() {
    const r = runChecks(part, sandpack.files, {
      manual: store.manual,
      fields: store.fields,
    });
    setResults(r);
    if (part.tasks.every((t) => r[t.id].ok) && !store.done.includes(partIdx)) {
      setStore((s) => {
        const next = { ...s, done: [...s.done, partIdx] };
        writeStore(lessonId, next);
        return next;
      });
    }
  }

  function goTo(i) {
    setStore((s) => {
      const next = { ...s, part: i };
      writeStore(lessonId, next);
      return next;
    });
  }

  function toggleManual(taskId) {
    setStore((s) => {
      const next = {
        ...s,
        manual: { ...s.manual, [taskId]: !s.manual?.[taskId] },
      };
      writeStore(lessonId, next);
      return next;
    });
  }

  function setField(key, value) {
    setStore((s) => {
      const next = { ...s, fields: { ...s.fields, [key]: value } };
      writeStore(lessonId, next);
      return next;
    });
  }

  // Kodu Vite layihəsi kimi fayllara yığır (zip və GitHub üçün eyni)
  function buildFiles() {
    const out = {};
    const skip = /^\/(package\.json|tsconfig\.json|public\/index\.html)$/;
    Object.entries(sandpack.files).forEach(([path, f]) => {
      if (skip.test(path)) return;
      const code = typeof f === "string" ? f : f.code;
      if (path === "/README.md") out["README.md"] = code;
      else if (path === "/.gitignore") out[".gitignore"] = code;
      else if (path === "/index.tsx") out["src/main.tsx"] = code;
      else out["src" + path] = code;
    });
    const pub = sandpack.files["/public/index.html"];
    const pubCode = pub
      ? typeof pub === "string"
        ? pub
        : pub.code
      : '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<title>DevFolio</title>\n</head>\n<body>\n<div id="root"></div>\n</body>\n</html>\n';
    out["index.html"] = pubCode.replace(
      "</body>",
      '  <script type="module" src="/src/main.tsx"></script>\n</body>',
    );
    out["src/vite-env.d.ts"] = '/// <reference types="vite/client" />\n';
    out["package.json"] =
      JSON.stringify(
        {
          name: "devfolio",
          private: true,
          version: "1.0.0",
          type: "module",
          scripts: {
            dev: "vite",
            build: "tsc && vite build",
            preview: "vite preview",
          },
          dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" },
          devDependencies: {
            "@types/react": "^18.3.3",
            "@types/react-dom": "^18.3.0",
            "@vitejs/plugin-react": "^4.3.1",
            typescript: "^5.5.3",
            vite: "^5.4.0",
          },
        },
        null,
        2,
      ) + "\n";
    out["vite.config.ts"] =
      'import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({ plugins: [react()] });\n';
    out["tsconfig.json"] =
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2020",
            useDefineForClassFields: true,
            lib: ["ES2020", "DOM", "DOM.Iterable"],
            module: "ESNext",
            skipLibCheck: true,
            moduleResolution: "bundler",
            allowImportingTsExtensions: true,
            resolveJsonModule: true,
            isolatedModules: true,
            noEmit: true,
            jsx: "react-jsx",
            strict: true,
          },
          include: ["src"],
        },
        null,
        2,
      ) + "\n";
    if (!out[".gitignore"]) out[".gitignore"] = "node_modules\ndist\n";
    return out;
  }

  async function download() {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    Object.entries(buildFiles()).forEach(([path, code]) =>
      zip.file(path, code),
    );
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "devfolio.zip";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ---- Add to GitHub ----
  const ghClientId = GITHUB_CLIENT_ID;
  const [ghCode] = useState(() => readGithubCallback(lessonId));
  const [gh, setGh] = useState({
    status: ghCode ? "pushing" : "idle",
    url: "",
    message: "",
  });
  const ghStarted = useRef(false);
  const buildFilesRef = useRef(buildFiles);
  useEffect(() => {
    buildFilesRef.current = buildFiles;
  });

  // Əvvəl göndərilibsə "View on GitHub" linki göstər
  useEffect(() => {
    let off = false;
    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) return;
      const { data } = await supabase
        .from("project_submissions")
        .select("repo_url")
        .eq("user_id", auth.user.id)
        .eq("lesson_id", lessonId)
        .maybeSingle();
      if (!off && data?.repo_url) {
        setGh((g) =>
          g.status === "idle"
            ? { status: "done", url: data.repo_url, message: "" }
            : { ...g, url: data.repo_url },
        );
      }
    }
    load();
    return () => {
      off = true;
    };
  }, [lessonId]);

  // GitHub-dan qayıdanda kodu və fayllari funksiyaya göndər
  useEffect(() => {
    if (!ghCode || ghStarted.current) return;
    ghStarted.current = true;
    sessionStorage.removeItem(GH_KEY);
    window.history.replaceState({}, "", window.location.pathname);
    async function push() {
      const { data, error } = await supabase.functions.invoke("github-push", {
        body: {
          code: ghCode,
          clientId: ghClientId,
          lessonId,
          repoName: "devfolio",
          description: t("DevFolio, built on DevUp"),
          files: buildFilesRef.current(),
        },
      });
      if (error || !data?.url) {
        const message = error
          ? await githubError(error)
          : data?.error || "Could not upload to GitHub.";
        setGh((g) => ({ ...g, status: "error", message }));
        return;
      }
      setGh({
        status: "done",
        url: data.url,
        message: data.created
          ? t("Repository created!")
          : t("Repository updated!"),
      });
    }
    push();
  }, [ghCode, ghClientId, lessonId, t]);

  function startGithub() {
    if (!ghClientId) {
      setGh((g) => ({
        ...g,
        status: "error",
        message: t("GitHub is not set up yet."),
      }));
      return;
    }
    const state = crypto.randomUUID();
    sessionStorage.setItem(GH_KEY, JSON.stringify({ state, lessonId }));
    window.location.href =
      "https://github.com/login/oauth/authorize" +
      "?client_id=" +
      encodeURIComponent(ghClientId) +
      "&scope=public_repo" +
      "&state=" +
      state +
      "&redirect_uri=" +
      encodeURIComponent(window.location.origin + window.location.pathname);
  }

  const [finished, setFinished] = useState(false);

  async function submit() {
    setSaving(true);
    const ok = await markLessonComplete(lessonId);
    setSaving(false);
    if (ok) {
      setFinished(true);
      playCelebration();
    }
  }

  const canOpen = (i) =>
    i <= partIdx || store.done.includes(i - 1) || store.done.includes(i);

  return (
    <div className="cp-shell">
      {finished && (
        <div className="cp-done" role="status" aria-live="polite">
          <div className="cp-done-card">
            <span className="cp-done-icon" aria-hidden="true">
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
            </span>
            <h2>{t("capstone.congratulations")}</h2>
            <p>{t("capstone.you_finished_the_devfolio_project")}</p>
            <button
              type="button"
              className="cp-btn is-primary"
              onClick={() => navigate("/lessons")}
            >
              {t("capstone.back_to_lessons")}
            </button>
          </div>
        </div>
      )}
      <header className="cp-top">
        <Link to="/lessons" className="cp-logo">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#6cb2ff"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
          </svg>
          DevUp
        </Link>
        <nav className="cp-crumb" aria-label={t("capstone.breadcrumb")}>
          <Link to="/lessons">{t("capstone.lessons")}</Link>
          <span aria-hidden="true">/</span>
          <span className="cp-crumb-now">{t(title)}</span>
        </nav>
        <div className="cp-actions">
          {part.download && (
            <button type="button" className="cp-btn is-dark" onClick={download}>
              {t("capstone.download_code")}
            </button>
          )}
          {part.download && gh.status === "pushing" && (
            <button type="button" className="cp-btn is-dark" disabled>
              {t("capstone.pushing_to_github")}
            </button>
          )}
          {part.download && gh.status !== "pushing" && (
            <>
              {gh.status === "done" && gh.url && (
                <a
                  className="cp-btn is-dark"
                  href={gh.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("capstone.view_on_github")}
                </a>
              )}
              <button
                type="button"
                className="cp-btn is-dark"
                onClick={startGithub}
              >
                {gh.status === "done" ? t("Update GitHub") : t("Add to GitHub")}
              </button>
            </>
          )}
          {part.download && gh.message && (
            <span
              role={gh.status === "error" ? "alert" : "status"}
              style={{
                color: gh.status === "error" ? "#ff9b9b" : "#7be0a3",
                fontSize: 13,
                alignSelf: "center",
              }}
            >
              {t(gh.message)}
            </span>
          )}
          <button
            type="button"
            className="cp-btn is-dark"
            onClick={() => {
              if (
                window.confirm(
                  t("Reset the code of this part to its starting version?"),
                )
              ) {
                setResults(null);
                onReset(partIdx);
              }
            }}
          >
            {t("capstone.reset")}
          </button>
          <button
            type="button"
            className="cp-btn is-primary"
            onClick={() => {
              sandpack.runSandpack();
              setTab("preview");
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M6 4l14 8-14 8z" />
            </svg>
            {t("capstone.run")}
          </button>
          <button
            type="button"
            className="cp-btn"
            disabled={!allDone || saving}
            onClick={submit}
          >
            {t("capstone.submit_project")}
          </button>
        </div>
      </header>

      <main className="cp-main">
        <section className="cp-left" aria-label={t("capstone.code_editor")}>
          <div className="cp-editor">
            <div className="cp-files">
              <div className="cp-files-h">{t("capstone.files")}</div>
              <SandpackFileExplorer />
            </div>
            <div className="cp-code">
              <SandpackCodeEditor
                showTabs
                showLineNumbers
                showInlineErrors
                closableTabs={false}
                style={{ height: "100%" }}
              />
            </div>
          </div>
          <div className={"cp-out" + (big ? " is-big" : "")}>
            <div className="cp-out-tabs" role="tablist">
              {["preview", "console"].map((tx) => (
                <button
                  key={tx}
                  type="button"
                  role="tab"
                  aria-selected={tab === tx}
                  className={"cp-out-tab" + (tab === tx ? " is-on" : "")}
                  onClick={() => setTab(tx)}
                >
                  {tx === "preview" ? t("Preview") : t("Console")}
                </button>
              ))}
              <button
                type="button"
                className="cp-out-expand"
                onClick={() => setBig((v) => !v)}
                aria-pressed={big}
              >
                {big ? t("Close (Esc)") : t("Expand")}
              </button>
            </div>
            <div
              className="cp-out-body"
              style={{ display: tab === "preview" ? "block" : "none" }}
            >
              {isDart ? (
                <div style={{ height: "100%", overflow: "auto" }}>
                  <PhonePreview kind="dartpad" code={dartCode} />
                </div>
              ) : isPhone ? (
                <div style={{ height: "100%", overflow: "auto" }}>
                  <PhonePreview kind="snack" files={phoneFiles} />
                </div>
              ) : (
                <SandpackPreview
                  showNavigator
                  showOpenInCodeSandbox={false}
                  showRefreshButton
                  style={{ height: "100%" }}
                />
              )}
            </div>
            <div
              className="cp-out-body"
              style={{ display: tab === "console" ? "block" : "none" }}
            >
              <SandpackConsole style={{ height: "100%" }} />
            </div>
          </div>
        </section>

        <aside className="cp-right" aria-label={t("capstone.instructions")}>
          <div className="cp-card">
            <div className="cp-card-h">
              <span className="cp-label">{t("capstone.project_parts")}</span>
              <span className="cp-muted">
                {t("capstone.parts_done", {
                  done: store.done.length,
                  total: parts.length,
                })}
              </span>
            </div>
            <div className="cp-steps">
              {parts.map((p, i) => {
                const d = store.done.includes(i);
                const cur = i === partIdx;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!canOpen(i)}
                    onClick={() => {
                      setResults(null);
                      goTo(i);
                    }}
                    aria-current={cur ? "step" : undefined}
                    className={
                      "cp-step" + (d ? " is-done" : "") + (cur ? " is-cur" : "")
                    }
                  >
                    <span className="cp-dot">{d ? <Tick /> : i + 1}</span>
                    {t(p.short)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cp-card cp-part">
            <div>
              <span className="cp-chip">
                {t("capstone.part_unit", { n: partIdx + 1, unit: part.unit })}
              </span>
              <h2>{t(part.title)}</h2>
              <p>{rich(part.intro)}</p>
            </div>

            {part.review && (
              <div className="cp-review">
                <strong>{t("capstone.need_a_refresher")}</strong>{" "}
                {rich(part.review)}
              </div>
            )}

            <div>
              <div className="cp-label">{t("capstone.your_tasks")}</div>
              <ul className="cp-tasks">
                {part.tasks.map((task, i) => {
                  const r = results ? results[task.id] : null;
                  const ok = results ? r?.ok : partDone;
                  // a ticked box clears its own red state without waiting for another check
                  const bad =
                    !!r && !r.ok && !(task.manual && store.manual?.[task.id]);
                  return (
                    <Fragment key={task.id}>
                      {task.group &&
                        task.group !== part.tasks[i - 1]?.group && (
                          <li className="cp-group">{t(task.group)}</li>
                        )}
                      <li className={"cp-task" + (bad ? " is-bad" : "")}>
                        {task.manual ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={!!store.manual?.[task.id]}
                            aria-label={"Done: " + task.text.replace(/`/g, "")}
                            className={
                              "cp-box cp-box-btn" +
                              (store.manual?.[task.id] ? " is-ok" : "") +
                              (bad ? " is-bad" : "")
                            }
                            onClick={() => toggleManual(task.id)}
                          >
                            {store.manual?.[task.id] && <Tick />}
                          </button>
                        ) : (
                          <span
                            className={
                              "cp-box" +
                              (ok ? " is-ok" : "") +
                              (bad ? " is-bad" : "")
                            }
                          >
                            {ok && <Tick />}
                          </span>
                        )}
                        <div className="cp-task-body">
                          <span>{rich(task.text)}</span>
                          {bad && (
                            <span className="cp-task-err" role="alert">
                              {rich(r.fail)}
                            </span>
                          )}
                          {(task.hint || task.example) && (
                            <details className="cp-th">
                              <summary>{t("capstone.hint")}</summary>
                              <div>
                                {task.hint && <p>{rich(task.hint)}</p>}
                                {task.example && (
                                  <pre>
                                    <code>{task.example}</code>
                                  </pre>
                                )}
                                {task.ref && (
                                  <p className="cp-ref">
                                    {t("common.lesson_ref", { ref: task.ref })}
                                  </p>
                                )}
                              </div>
                            </details>
                          )}
                        </div>
                      </li>
                    </Fragment>
                  );
                })}
              </ul>
            </div>

            {part.fields && (
              <div className="cp-fields">
                {part.fields.map((f) => (
                  <label key={f.id} className="cp-field">
                    <span>{t(f.label)}</span>
                    <input
                      type="url"
                      value={store.fields?.[f.id] || ""}
                      placeholder={t(f.placeholder)}
                      onChange={(e) => setField(f.id, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            )}

            {part.hint && (
              <details className="cp-hint">
                <summary>{t("capstone.need_a_hint")}</summary>
                <div>{rich(part.hint)}</div>
              </details>
            )}

            {results && (
              <div
                className={"cp-result" + (firstFail ? " is-bad" : " is-good")}
                role="status"
              >
                <strong>
                  {t("capstone.tasks_done", {
                    done: passedCount,
                    total: part.tasks.length,
                  })}
                </strong>
                <br />
                {firstFail ? t("capstone.fix_red") : t("capstone.move_next")}
              </div>
            )}

            <div className="cp-nav">
              <button
                type="button"
                className="cp-btn is-primary is-block"
                onClick={check}
              >
                <Tick size={16} />
                {t("capstone.check_my_work")}
              </button>
              <div className="cp-nav-row">
                <button
                  type="button"
                  className="cp-btn is-block"
                  disabled={partIdx === 0}
                  onClick={() => {
                    setResults(null);
                    goTo(partIdx - 1);
                  }}
                >
                  {t("capstone.previous_part")}
                </button>
                <button
                  type="button"
                  className="cp-btn is-block"
                  disabled={!partDone || partIdx === parts.length - 1}
                  onClick={() => {
                    setResults(null);
                    goTo(partIdx + 1);
                  }}
                >
                  {t("capstone.next_part")}
                </button>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

function CapstoneInner({ id }) {
  const { t } = useT();
  const [state, setState] = useState({
    loading: true,
    lesson: null,
    data: null,
  });
  const [store, setStore] = useState(() => readStore(id));
  const [resetKey, setResetKey] = useState(0);
  const [doneReady, setDoneReady] = useState(false);

  function onReset(i) {
    setStore((s) => {
      const code = { ...s.code };
      delete code[i];
      const next = { ...s, code };
      writeStore(id, next);
      return next;
    });
    setResetKey((k) => k + 1);
  }

  useEffect(() => {
    let off = false;
    Promise.all([
      supabase.from("lessons").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("lesson_content")
        .select("lab_data")
        .eq("lesson_id", id)
        .maybeSingle(),
    ]).then(([l, c]) => {
      if (off) return;
      setState({
        loading: false,
        lesson: l.data,
        data: c.data?.lab_data || null,
      });
    });
    return () => {
      off = true;
    };
  }, [id]);

  // Tamamlanan hissələri Supabase-dən oxu (baza əsas mənbədir)
  useEffect(() => {
    let off = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) {
        if (!off) setDoneReady(true);
        return;
      }
      const { data } = await supabase
        .from("capstone_progress")
        .select("done")
        .eq("user_id", auth.user.id)
        .eq("lesson_id", id)
        .maybeSingle();
      if (off) return;
      if (data) {
        setStore((s) => {
          const next = { ...s, done: data.done || [] };
          writeStore(id, next);
          return next;
        });
      }
      setDoneReady(true);
    })();
    return () => {
      off = true;
    };
  }, [id]);

  // Hissə tamamlananda bazaya yaz
  useEffect(() => {
    if (!doneReady) return;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) return;
      await supabase.from("capstone_progress").upsert({
        user_id: auth.user.id,
        lesson_id: id,
        done: store.done,
        updated_at: new Date().toISOString(),
      });
    })();
  }, [doneReady, store.done, id]);

  const parts = state.data?.parts;
  const partIdx = parts ? Math.min(store.part, parts.length - 1) : 0;
  const part = parts ? parts[partIdx] : null;

  const files = useMemo(() => {
    if (!part) return null;
    if (store.code[partIdx]) return store.code[partIdx];
    // Əvvəlki hissədəki öz faylların (məs. index.html) davam edir
    const base = { ...part.files };
    const inh = part.inherit;
    const map = Array.isArray(inh)
      ? Object.fromEntries(inh.map((p) => [p, p]))
      : inh || {};
    Object.entries(map).forEach(([target, source]) => {
      const prev = store.code[partIdx - 1]?.[source];
      if (prev) base[target] = typeof prev === "string" ? prev : prev.code;
    });
    return base;
    // faylları yalnız hissə dəyişəndə götür (yazarkən təkrar başlatma olmasın)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [part, partIdx, resetKey]);

  const current = useMemo(() => {
    if (!files) return null;
    const out = {};
    Object.entries(files).forEach(([p, f]) => {
      out[p] = { code: typeof f === "string" ? f : f.code };
    });
    return out;
  }, [files]);

  const options = useMemo(
    () =>
      part
        ? {
            visibleFiles: part.visible || Object.keys(part.files),
            activeFile: part.active || Object.keys(part.files)[0],
            recompileMode: "delayed",
            recompileDelay: 600,
          }
        : null,
    [part],
  );

  const worn = useCosmetics();

  // Sabit obyekt: hər renderdə yeni olsa, Sandpack faylları sıfırlayır
  const setup = useMemo(
    () => (part && part.deps ? { dependencies: part.deps } : undefined),
    [part],
  );

  if (state.loading)
    return <div className="cp-center">{t("capstone.loading")}</div>;
  if (!state.lesson || !parts || !parts.length || !part)
    return (
      <div className="cp-center">
        <p>{t("capstone.this_project_is_not_ready")}</p>
        <Link to="/lessons" className="cp-btn is-primary">
          {t("capstone.back_to_lessons")}
        </Link>
      </div>
    );

  return (
    <SandpackProvider
      key={id + "-" + partIdx + "-" + resetKey}
      template={part.template || "static"}
      theme={editorTheme(worn.editor)}
      files={current}
      options={options}
      customSetup={setup}
    >
      <Workspace
        lessonId={id}
        title={nameOf(state.lesson)}
        data={state.data}
        store={store}
        setStore={setStore}
        onReset={onReset}
      />
    </SandpackProvider>
  );
}

function nameOf(row) {
  return row?.title || row?.name || "Building the Project";
}

export default function CapstonePage() {
  const { id } = useParams();
  return <CapstoneInner key={id} id={id} />;
}

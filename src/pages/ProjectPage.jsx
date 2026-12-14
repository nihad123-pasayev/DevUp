import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { supabase } from "../supabaseclient.js";
import SimView from "./sims/SimView.jsx";
import { evaluateSim } from "./sims/registry.js";
import { getProgress, markLessonComplete } from "../progress.js";
import "./ProjectPage.css";
import PhonePreview from "../pages/PhonePreview.jsx";
import { useT } from "../i18n/useT";
import { cssTools } from "./cssTools";

/* ---------- helpers ---------- */
const QUIET = { log() {}, info() {}, warn() {}, error() {} };

/* GitHub OAuth App "DevUp Repos" Client ID (public, not the secret) */
const GITHUB_CLIENT_ID = "Ov23lisVxvptOscjDD40";
const GH_KEY = "devup-github-oauth";

function readGithubCallback(lessonId) {
  try {
    const p = new URLSearchParams(window.location.search);
    const c = p.get("code");
    const st = p.get("state");
    const saved = JSON.parse(sessionStorage.getItem(GH_KEY) || "null");
    if (
      c &&
      st &&
      saved &&
      saved.state === st &&
      String(saved.lessonId) === String(lessonId)
    )
      return c;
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

function repoSlug(text) {
  return (
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "devup-project"
  );
}

/* runtime = true: the learner's code is executed and each test runs next to it.
   runtime = false: the test only reads the code text (regex checks). */
// A test written as a bare /pattern/ (or !/pattern/) is matched against the code.
// Run as JavaScript it would always pass (or, with "!", always fail).
const BARE_REGEX = /^\s*(!?)\s*\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[\n])+)\/([a-z]*)\s*$/;

function matchBare([, not, pattern, flags], code) {
  return new RegExp(pattern, flags).test(code) !== Boolean(not);
}

function runChecks(checks, code, runtime) {
  if (runtime) {
    try {
      new Function("doc", "code", "console", code);
    } catch (e) {
      return [
        { ok: false, fail: `Your code has a syntax error: ${e.message}` },
      ];
    }
    return checks.map((c) => {
      try {
        const bare = c.test.match(BARE_REGEX);
        if (bare) return { ok: matchBare(bare, code), fail: c.fail };
        const ok = !!new Function(
          "doc",
          "code",
          "console",
          `${code}\n;return (${c.test});`,
        )(null, code, QUIET);
        return { ok, fail: c.fail };
      } catch {
        return { ok: false, fail: c.fail };
      }
    });
  }
  const doc = new DOMParser().parseFromString(code, "text/html");
  const { css, prop, has } = cssTools(doc);
  return checks.map((c) => {
    try {
      const bare = c.test.match(BARE_REGEX);
      if (bare) return { ok: matchBare(bare, code), fail: c.fail };
      const ok = !!new Function(
        "doc",
        "code",
        "css",
        "prop",
        "has",
        `return (${c.test});`,
      )(doc, code, css, prop, has);
      return { ok, fail: c.fail };
    } catch {
      return { ok: false, fail: c.fail };
    }
  });
}

function readJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

const CLOSE = "</" + "script>";

function hashOf(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++)
    h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
}

function buildRunner(code, runId) {
  const safe = code.split("</script").join("<\\/script");
  const bridge =
    "(function(){" +
    "function send(type,args){" +
    "var t=args.map(function(a){" +
    "if(typeof a==='string')return a;" +
    "try{return JSON.stringify(a,null,2)}catch(e){return String(a)}" +
    "}).join(' ');" +
    "parent.postMessage({__pp:1,run:'" +
    runId +
    "',type:type,text:t},'*');}" +
    "['log','info','warn','error'].forEach(function(k){" +
    "console[k]=function(){send(k,[].slice.call(arguments))};});" +
    "window.addEventListener('error',function(e){send('error',[e.message])});" +
    "window.addEventListener('unhandledrejection',function(e){" +
    "send('error',['Unhandled: '+(e.reason&&e.reason.message||e.reason)])});" +
    "})();";
  return (
    "<!doctype html><html><body><script>" +
    bridge +
    CLOSE +
    '<script type="module">\n' +
    safe +
    "\n" +
    CLOSE +
    "</body></html>"
  );
}

function Guide({ text }) {
  const { t } = useT();
  return (
    <div className="pp-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{t(text)}</ReactMarkdown>
    </div>
  );
}

/* ---------- page ---------- */
export default function ProjectPage() {
  const { t } = useT();
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const codeKey = `dp-code-${lessonId}`;
  const passKey = `dp-passed-${lessonId}`;
  const doneKey = `dp-done-${lessonId}`;
  const simKey = `dp-sim-${lessonId}`;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [code, setCode] = useState("");
  const [preview, setPreview] = useState("");
  const [tab, setTab] = useState("start"); // "start" | number | "finish"
  const [view, setView] = useState("guide"); // mobile: guide | code | preview
  const [passed, setPassed] = useState({});
  const [results, setResults] = useState(null); // { title, items }
  const [finishing, setFinishing] = useState(false);
  const [finished, setFinished] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [ghCode] = useState(() => readGithubCallback(lessonId));
  const [gh, setGh] = useState({
    status: ghCode ? "pushing" : "idle",
    url: "",
    message: "",
  });
  const ghStarted = useRef(false);
  const guideRef = useRef(null);
  const frameRef = useRef(null);
  const [logState, setLogState] = useState({ key: "", items: [] });
  const [simStates, setSimStates] = useState({});
  const [simAnswers, setSimAnswers] = useState({});

  /* load project */
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      const { data: row, error: err } = await supabase
        .from("lesson_content")
        .select("lab_data")
        .eq("lesson_id", lessonId)
        .maybeSingle();
      if (!alive) return;
      if (err || !row?.lab_data || row.lab_data.type !== "project") {
        setError(t("This project could not be loaded."));
      } else {
        setData(row.lab_data);
        setCode(localStorage.getItem(codeKey) ?? row.lab_data.starter);
        setPassed(readJson(passKey, {}));
        setFinished(localStorage.getItem(doneKey) === "1");
        setSimStates(readJson(simKey, {}));
        setSimAnswers(readJson(simKey + ":a", {}));
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [lessonId]); // eslint-disable-line

  /* finished on another device: read it from the database */
  useEffect(() => {
    let alive = true;
    getProgress().then((progress) => {
      if (!alive || progress[lessonId] !== "completed") return;
      // stored too, so the project loading later does not reset it
      localStorage.setItem(doneKey, "1");
      setFinished(true);
    });
    return () => {
      alive = false;
    };
  }, [lessonId]); // eslint-disable-line

  /* save code + debounced preview */
  useEffect(() => {
    if (!data) return;
    localStorage.setItem(codeKey, code);
    const t = setTimeout(() => setPreview(code), 600);
    return () => clearTimeout(t);
  }, [code, data]); // eslint-disable-line

  /* console messages coming from the sandboxed runner */
  useEffect(() => {
    function onMsg(e) {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow)
        return;
      const d = e.data;
      if (d && d.__pp) {
        const key = String(d.run);
        setLogState((st) => {
          const prev = st.key === key ? st.items : [];
          return {
            key,
            items: [...prev, { type: d.type, text: d.text }].slice(-200),
          };
        });
      }
    }
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  const runId = hashOf(preview);
  const runner = useMemo(
    () =>
      data?.run === true && data?.language && data.language !== "html"
        ? buildRunner(preview, runId)
        : "",
    [preview, runId, data],
  );
  const logs = logState.key === runId ? logState.items : [];

  const milestones = useMemo(() => data?.milestones ?? [], [data]);
  const language = data?.language || "html";
  const isHtml = language === "html";
  const canRun = !isHtml && data?.run === true;
  const fileName = data?.filename || "index.html";
  const phoneKind =
    data?.preview === "snack" || data?.preview === "dartpad"
      ? data.preview
      : "";
  const passedCount = useMemo(
    () => milestones.filter((m) => passed[m.id]).length,
    [milestones, passed],
  );
  const current =
    typeof tab === "number" ? milestones.find((m) => m.id === tab) : null;

  function selectTab(t) {
    setTab(t);
    setResults(null);
    if (guideRef.current) guideRef.current.scrollTop = 0;
  }

  function onKeyDown(e) {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.target;
      const { selectionStart: s, selectionEnd: en } = el;
      const next = code.slice(0, s) + "  " + code.slice(en);
      setCode(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = s + 2;
      });
    }
  }

  const isSim = data?.mode === "sim";
  const envOf = (m) => m.env || "m" + m.id;
  function saveSim(env, v) {
    setSimStates((p) => {
      const next = { ...p, [env]: v };
      try {
        localStorage.setItem(simKey, JSON.stringify(next));
      } catch {
        /* storage full: keep in memory */
      }
      return next;
    });
  }
  function saveAnswers(id, v) {
    setSimAnswers((p) => {
      const next = { ...p, [id]: v };
      localStorage.setItem(simKey + ":a", JSON.stringify(next));
      return next;
    });
  }
  function milestoneItems(m) {
    if (isSim) return evaluateSim(m.step, simStates[envOf(m)], simAnswers[m.id]).map((fail) => ({ ok: false, fail }));
    return runChecks(m.checks, code, canRun);
  }

  function checkMilestone() {
    if (!current) return;
    const items = milestoneItems(current);
    const ok = items.every((i) => i.ok);
    setResults({ title: t("project.milestone_n", { n: current.id }), items, ok });
    if (ok) {
      const next = { ...passed, [current.id]: true };
      setPassed(next);
      localStorage.setItem(passKey, JSON.stringify(next));
    }
  }

  async function finishProject() {
    setFinishing(true);
    const items = [];
    const nextPassed = {};
    milestones.forEach((m) => {
      const r = milestoneItems(m);
      nextPassed[m.id] = r.every((i) => i.ok);
      r.filter((i) => !i.ok).forEach((i) =>
        items.push({ ok: false, fail: `${t("project.milestone_n", { n: m.id })}: ${i.fail}` }),
      );
    });
    runChecks(isSim ? [] : data.final_checks, code, canRun)
      .filter((i) => !i.ok)
      .forEach((i) =>
        items.push({ ok: false, fail: `Final check: ${i.fail}` }),
      );

    setPassed(nextPassed);
    localStorage.setItem(passKey, JSON.stringify(nextPassed));

    if (items.length) {
      setResults({ title: t("Not finished yet"), items, ok: false });
      setFinishing(false);
      return;
    }
    try {
      const list = readJson("lp-quiz-passed", []);
      const id = `lab:${lessonId}`;
      if (Array.isArray(list) && !list.includes(id)) {
        localStorage.setItem("lp-quiz-passed", JSON.stringify([...list, id]));
      }
      await markLessonComplete(lessonId);
    } catch (e) {
      console.error(t("finishProject error:"), e);
    }
    localStorage.setItem(doneKey, "1");
    setFinished(true);
    setResults(null);
    setFinishing(false);
  }

  function resetCode() {
    if (
      window.confirm(
        t("Reset the editor to the starter code? Your code will be lost."),
      )
    ) {
      setCode(data.starter);
    }
  }

  // Kodu fayl kimi endirir
  function downloadCode() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // GitHub-a göndəriləcək fayllar
  function buildFiles() {
    const name = String(fileName).replace(/[^\w.@-]+/g, "-") || "index.html";
    return {
      [name]: code,
      "README.md": `# ${data.title}\n\nBuilt on DevUp.\n`,
    };
  }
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
      const { data: sub } = await supabase
        .from("project_submissions")
        .select("repo_url")
        .eq("user_id", auth.user.id)
        .eq("lesson_id", lessonId)
        .maybeSingle();
      if (!off && sub?.repo_url) {
        setGh((g) =>
          g.status === "idle"
            ? { status: "done", url: sub.repo_url, message: "" }
            : { ...g, url: sub.repo_url },
        );
      }
    }
    load();
    return () => {
      off = true;
    };
  }, [lessonId]);

  // GitHub-dan qayıdanda kodu göndər (layihə yüklənəndən sonra)
  useEffect(() => {
    if (!ghCode || !data || ghStarted.current) return;
    ghStarted.current = true;
    sessionStorage.removeItem(GH_KEY);
    window.history.replaceState({}, "", window.location.pathname);
    async function push() {
      const { data: res, error: err } = await supabase.functions.invoke(
        "github-push",
        {
          body: {
            code: ghCode,
            clientId: GITHUB_CLIENT_ID,
            lessonId,
            repoName: repoSlug(data.title),
            description: data.title + " (built on DevUp)",
            files: buildFilesRef.current(),
          },
        },
      );
      if (err || !res?.url) {
        const message = err
          ? await githubError(err)
          : res?.error || "Could not upload to GitHub.";
        setGh((g) => ({ ...g, status: "error", message }));
        return;
      }
      setGh({
        status: "done",
        url: res.url,
        message: res.created ? t("Repository created!") : t("Repository updated!"),
      });
    }
    push();
  }, [ghCode, data, lessonId, t]);

  function startGithub() {
    const state = crypto.randomUUID();
    sessionStorage.setItem(GH_KEY, JSON.stringify({ state, lessonId }));
    window.location.href =
      "https://github.com/login/oauth/authorize" +
      "?client_id=" +
      encodeURIComponent(GITHUB_CLIENT_ID) +
      "&scope=public_repo" +
      "&state=" +
      state +
      "&redirect_uri=" +
      encodeURIComponent(window.location.origin + window.location.pathname);
  }

  if (loading) return <div className="pp-state">{t("project.loading_project")}</div>;
  if (error) return <div className="pp-state">{t(error)}</div>;

  return (
    <div className="pp">
      {/* top bar */}
      <header className="pp-top">
        <button type="button" className="pp-back" onClick={() => navigate(-1)}>{t("project.back")}</button>
        <div className="pp-title">
          <span className="pp-tag">{t("project.unit_project")}</span>
          <h1>{t(data.title)}</h1>
        </div>
        <div className="pp-prog" aria-label={t("project.progress")}>
          <div className="pp-bar">
            <div
              style={{ width: `${(passedCount / milestones.length) * 100}%` }}
            />
          </div>
          <span>
            {t(passedCount)}/{milestones.length}
          </span>
        </div>
      </header>

      {/* mobile switch */}
      <nav className="pp-switch" aria-label={t("project.panels")}>
        {[
          ["guide", "Guide"],
          ["code", "Code"],
          ["preview", "Preview"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={view === k ? "on" : ""}
            onClick={() => setView(k)}
          >
            {t(l)}
          </button>
        ))}
      </nav>

      <div className={`pp-body view-${view}`}>
        {/* LEFT: code + preview */}
        {isSim ? (
          <section className="pp-left pp-sim">
            {current?.step ? (
              <SimView
                step={current.step}
                simKey={envOf(current)}
                value={simStates[envOf(current)]}
                onChange={(v) => saveSim(envOf(current), v)}
                answers={simAnswers[current.id]}
                onAnswers={(v) => saveAnswers(current.id, v)}
              />
            ) : (
              <div className="pp-console pp-note">{t("Open a milestone on the right to start working.")}</div>
            )}
          </section>
        ) : (
        <section className="pp-left">
          <div className="pp-pane pp-editor">
            <div className="pp-bar-top">
              <span>{t(fileName)}</span>
              <div className="pp-actions">
                <button type="button" onClick={resetCode}>{t("project.reset")}</button>
                {finished && data.solution && (
                  <button type="button" onClick={() => setSolutionOpen(true)}>{t("project.show_solution")}</button>
                )}
                {finished && (
                  <button type="button" onClick={downloadCode}>{t("project.download")}</button>
                )}
                {finished && gh.status === "pushing" && (
                  <button type="button" disabled>{t("project.pushing")}</button>
                )}
                {finished && gh.status !== "pushing" && (
                  <>
                    {gh.status === "done" && gh.url && (
                      <button
                        type="button"
                        onClick={() =>
                          window.open(gh.url, "_blank", "noopener")
                        }
                      >{t("project.view_on_github")}</button>
                    )}
                    <button type="button" onClick={startGithub}>
                      {gh.status === "done" ? t("Update GitHub") : t("Add to GitHub")}
                    </button>
                  </>
                )}
              </div>
            </div>
            {finished && gh.message && (
              <div
                role={gh.status === "error" ? "alert" : "status"}
                style={{
                  padding: "6px 12px",
                  fontSize: 13,
                  color: gh.status === "error" ? "#ff9b9b" : "#7be0a3",
                }}
              >
                {t(gh.message)}
              </div>
            )}
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={onKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={t("project.code_editor")}
            />
          </div>
          <div className={"pp-pane pp-preview" + (phoneKind ? " pp-phone" : "")}>
            <div className="pp-bar-top">
              <span>
                {isHtml
                  ? t("Preview")
                  : phoneKind
                    ? t("Phone preview")
                    : canRun
                      ? t("Console")
                      : t("Output")}
              </span>
            </div>
            {isHtml && (
              <iframe
                title={t("project.page_preview")}
                srcDoc={preview}
                sandbox="allow-scripts allow-forms allow-modals"
              />
            )}
            {canRun && (
              <>
                <iframe
                  ref={frameRef}
                  title={t("project.code_runner")}
                  srcDoc={runner}
                  sandbox="allow-scripts"
                  style={{ display: "none" }}
                />
                <pre className="pp-console">
                  {logs.length === 0
                    ? "Your console.log output appears here."
                    : logs.map((l, i) => (
                        <div key={i} className={`pp-log ${l.type}`}>
                          {l.text}
                        </div>
                      ))}
                </pre>
              </>
            )}
            {phoneKind && <PhonePreview kind={phoneKind} code={preview} />}
            {!isHtml && !canRun && !phoneKind && (
              <div className="pp-console pp-note">
                {t("project.no_preview")}
              </div>
            )}
          </div>
        </section>
        )}

        {/* RIGHT: guide */}
        <aside className="pp-right">
          <div className="pp-tabs" role="tablist">
            <button
              role="tab"
              type="button"
              className={tab === "start" ? "on" : ""}
              onClick={() => selectTab("start")}
            >{t("project.start")}</button>
            {milestones.map((m) => (
              <button
                key={m.id}
                role="tab"
                type="button"
                className={`${tab === m.id ? "on" : ""} ${passed[m.id] ? "ok" : ""}`}
                onClick={() => selectTab(m.id)}
                title={t(m.title)}
              >
                {m.id}
              </button>
            ))}
            <button
              role="tab"
              type="button"
              className={tab === "finish" ? "on" : ""}
              onClick={() => selectTab("finish")}
            >{t("project.finish")}</button>
          </div>

          <div className="pp-guide" ref={guideRef}>
            {tab === "start" && <Guide text={data.overview} />}

            {current && (
              <>
                <p className="pp-ms-name">
                  {t("project.milestone_n", { n: current.id })}: {t(current.title)}
                </p>
                <Guide text={current.text} />
              </>
            )}

            {tab === "finish" && (
              <>
                <Guide text={data.finish_text} />
                <ul className="pp-status">
                  {milestones.map((m) => (
                    <li key={m.id} className={passed[m.id] ? "ok" : ""}>
                      <span>{passed[m.id] ? t("project.passed") : t("project.not_passed")}</span>
                      {t("project.milestone_n", { n: m.id })}: {t(m.title)}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {results && (
              <div className={`pp-results ${results.ok ? "good" : "bad"}`}>
                <strong>
                  {results.ok
                    ? `${results.title} passed`
                    : `${results.title}: ${results.items.filter((i) => !i.ok).length} to fix`}
                </strong>
                <ul>
                  {results.items
                    .filter((i) => !i.ok)
                    .map((i, idx) => (
                      <li key={idx}>{t(i.fail)}</li>
                    ))}
                </ul>
              </div>
            )}

            {finished && tab === "finish" && (
              <div className="pp-results good">
                <strong>{t("project.project_complete")}</strong>
                <p>
                  {t("project.great_work")}{" "}
                  {data.done_text || t("project.built_page")}{" "}
                  {t("project.marked_completed")}
                </p>
              </div>
            )}
          </div>

          <div className="pp-foot">
            {current && (
              <button
                type="button"
                className="pp-primary"
                onClick={checkMilestone}
              >
                {t("project.check_milestone", { n: current.id })}
              </button>
            )}
            {tab === "finish" && (
              <button
                type="button"
                className="pp-primary"
                onClick={finishProject}
                disabled={finishing || finished}
              >
                {finished
                  ? t("project.completed")
                  : finishing
                    ? t("project.checking")
                    : t("Finish project")}
              </button>
            )}
            {tab === "start" && (
              <button
                type="button"
                className="pp-primary"
                onClick={() => selectTab(1)}
              >{t("project.start_milestone_1")}</button>
            )}
          </div>
        </aside>
      </div>

      {solutionOpen && (
        <div className="pp-sol" role="dialog" aria-modal="true" onClick={() => setSolutionOpen(false)}>
          <div className="pp-sol-box" onClick={(e) => e.stopPropagation()}>
            <div className="pp-sol-top">
              <strong>{t("project.show_solution")}</strong>
              <button type="button" onClick={() => setSolutionOpen(false)}>{t("Close")}</button>
            </div>
            <pre>{data.solution}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

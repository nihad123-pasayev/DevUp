import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "../supabaseclient.js";
import "./LessonAIChat.css";
import { getState, setChatOpen, setLessonChat, subscribe } from "./devbot/bus.js";
import { useT } from "../i18n/useT";

const FUNCTION_NAME = "dynamic-endpoint";
const BOT_AVATAR = "/photos/ai-bot.png";

// Small Markdown renderer: code blocks, `inline code`, **bold**, headings
function renderInline(line, keyPrefix) {
  const pieces = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return pieces.map((piece, i) => {
    const key = `${keyPrefix}-${i}`;
    if (piece.startsWith("**") && piece.endsWith("**") && piece.length > 4) {
      return <strong key={key}>{piece.slice(2, -2)}</strong>;
    }
    if (piece.startsWith("`") && piece.endsWith("`") && piece.length > 2) {
      return (
        <code key={key} className="ai-inline-code">
          {piece.slice(1, -1)}
        </code>
      );
    }
    return piece;
  });
}

function renderAnswer(text) {
  // While the answer is still being typed, a code block may not be closed yet
  const unclosed = (text.match(/```/g) || []).length % 2 === 1;
  const source = unclosed ? text + "\n```" : text;
  const blocks = source.split(/```[\w-]*\n?([\s\S]*?)```/g);
  return blocks.map((block, i) => {
    if (i % 2 === 1) {
      return (
        <pre key={i} className="ai-code-block">
          <code>{block.replace(/\n$/, "")}</code>
        </pre>
      );
    }
    return (
      <div key={i} className="ai-text">
        {block.split("\n").map((line, j) => {
          const heading = line.match(/^#{1,6}\s+(.*)$/);
          if (heading) {
            return (
              <p key={j} className="ai-heading">
                {renderInline(heading[1], `${i}-${j}`)}
              </p>
            );
          }
          return (
            <p key={j} className={line.trim() ? "" : "ai-gap"}>
              {renderInline(line, `${i}-${j}`)}
            </p>
          );
        })}
      </div>
    );
  });
}

function Avatar() {
  const { t } = useT();
  return <img className="ai-avatar" src={BOT_AVATAR} alt={t("lessonaichat.ai")} />;
}

export default function LessonAIChat({ lessonId, lessonTitle }) {
  const { t } = useT();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false); // phones, or when DevBot opens it
  const { enabled: bot } = useSyncExternalStore(subscribe, getState);

  // with DevBot on, the robot opens this chat
  useEffect(() => {
    if (!bot) return undefined;
    setLessonChat({ open: () => setOpen(true) });
    return () => setLessonChat(null);
  }, [bot]);

  // the robot steps aside while its chat is open
  useEffect(() => {
    if (!bot || !open) return undefined;
    setChatOpen(true);
    panelRef.current?.scrollIntoView({ block: "nearest" });
    return () => setChatOpen(false);
  }, [bot, open]);
  const listRef = useRef(null);
  const panelRef = useRef(null);
  const abortRef = useRef(null);
  const timerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const [copiedIndex, setCopiedIndex] = useState(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // Stop everything if the student leaves the lesson
  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      if (timerRef.current) clearInterval(timerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function ask(mode, text) {
    if (loading) return;
    const question =
      mode === "summary" ? "Make a summary of this lesson" : text.trim();
    if (!question) return;

    const next = [...messages, { role: "user", text: question }];
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let full = ""; // everything received so far
    let shown = 0; // how many characters are visible
    let streamEnded = false;
    let failure = "";

    // Types the received text on screen a little at a time
    const typing = new Promise((resolve) => {
      timerRef.current = setInterval(() => {
        if (shown < full.length) {
          const gap = full.length - shown;
          shown = Math.min(
            full.length,
            shown + Math.max(2, Math.ceil(gap / 20)),
          );
          setMessages([...next, { role: "model", text: full.slice(0, shown) }]);
        } else if (streamEnded) {
          clearInterval(timerRef.current);
          resolve();
        }
      }, 30);
    });

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token ?? "";
      const baseUrl = supabase.supabaseUrl || import.meta.env.VITE_SUPABASE_URL;
      const anonKey =
        supabase.supabaseKey || import.meta.env.VITE_SUPABASE_ANON_KEY;

      const res = await fetch(`${baseUrl}/functions/v1/${FUNCTION_NAME}`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          ...(anonKey ? { apikey: anonKey } : {}),
        },
        body: JSON.stringify({ lessonId, mode, messages: next }),
      });

      if (!res.ok || !res.body) {
        let msg = "Something went wrong. Try again.";
        try {
          const body = await res.json();
          if (body?.error) msg = body.error;
        } catch {
          // keep the default message
        }
        throw new Error(msg);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let event;
          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }
          if (event.t) full += event.t;
          if (event.error) failure = event.error;
        }
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      failure = err?.message || "Something went wrong. Try again.";
    }

    streamEnded = true;
    await typing;

    if (failure) {
      setError(failure);
      if (!full) {
        // nothing was answered: remove the question and give the text back
        setMessages(messages);
        setInput(mode === "summary" ? "" : question);
      }
    }
    setLoading(false);
  }

  function handleSubmit(e) {
    e.preventDefault();
    ask("chat", input);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask("chat", input);
    }
  }

  async function copyAnswer(text, index) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      // clipboard not available
    }
  }

  const waiting = loading && messages[messages.length - 1]?.role === "user";

  return (
    <>
      {!bot && (
        <button
          type="button"
          className="ai-fab"
          onClick={() => setOpen(true)}
          aria-label={t("lessonaichat.open_ai_assistant")}
        >{t("lessonaichat.ask_ai")}</button>
      )}

      <aside ref={panelRef} className={`ai-panel ${bot ? "ai-floating" : ""} ${open ? "ai-panel-open" : ""}`}>
        <div className="ai-header">
          <Avatar />
          <div className="ai-header-text">
            <p className="ai-title">{t("lessonaichat.ai_assistant")}</p>
            <p className="ai-subtitle">{t(lessonTitle)}</p>
          </div>
          <button
            type="button"
            className="ai-close"
            onClick={() => setOpen(false)}
            aria-label={t("lessonaichat.close_assistant")}
          >{t("lessonaichat.text")}</button>
        </div>

        <div className="ai-messages" ref={listRef}>
          {messages.length === 0 && (
            <div className="ai-empty">
              <p>{t("lessonaichat.didn_t_understand_something_in")}</p>
              <p className="ai-empty-example">{t("lessonaichat.for_example_explain_this_with")}</p>
            </div>
          )}

          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="ai-row ai-row-user">
                <div className="ai-msg ai-msg-user">{t(m.text)}</div>
              </div>
            ) : (
              <div key={i} className="ai-row ai-row-bot">
                <Avatar />
                <div className="ai-msg ai-msg-bot">
                  {renderAnswer(m.text)}
                  {!loading && (
                    <button
                      type="button"
                      className={
                        "ai-copy" + (copiedIndex === i ? " is-copied" : "")
                      }
                      onClick={() => copyAnswer(m.text, i)}
                    >
                      {copiedIndex === i ? t("Copied") : t("Copy")}
                    </button>
                  )}
                </div>
              </div>
            ),
          )}

          {waiting && (
            <div className="ai-row ai-row-bot">
              <Avatar />
              <span className="ai-thinking">{t("lessonaichat.thinking")}</span>
            </div>
          )}
        </div>

        {error && <p className="ai-error">{t(error)}</p>}

        <button
          type="button"
          className="ai-summary-btn"
          onClick={() => ask("summary", "")}
          disabled={loading}
        >{t("lessonaichat.make_a_lesson_summary")}</button>

        <form className="ai-form" onSubmit={handleSubmit}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("lessonaichat.message")}
            rows={1}
            maxLength={2000}
            disabled={loading}
          />
          <button
            type="submit"
            className="ai-send"
            disabled={loading || !input.trim()}
            aria-label={t("lessonaichat.send")}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 19V5" />
              <path d="M5 12l7-7 7 7" />
            </svg>
          </button>
        </form>
      </aside>
    </>
  );
}

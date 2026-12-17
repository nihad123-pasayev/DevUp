import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Sidebar from "../Sidebar";
import "./Help.css";
import { FAQ, botReply } from "../faq.js";
import { requestTour } from "../tour.js";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n/useT";
import { getState, subscribe } from "../devbot/bus.js";
import BotSvg from "../devbot/BotSvg.jsx";
import { supabase } from "../../supabaseclient";

const TABS = [
  { id: "faq", label: "FAQ" },
  { id: "assistant", label: "DevBot" },
  { id: "contact", label: "Contact us" },
  { id: "feedback", label: "Feedback" },
];


const PROMPTS = ["How do I earn a certificate?", "Why is the next unit locked?", "How does the Final Exam work?"];

const CONTACTS = [
  {
    id: "ideas",
    title: "Ideas & suggestions",
    text: "Have an idea for DevUp or a suggestion to make it better? Write to the team.",
    email: "devup.team.az@gmail.com",
    subject: "Idea for DevUp",
    reply: "Usually replies within 2–3 days",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18h6" />
        <path d="M10 21h4" />
        <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z" />
      </svg>
    ),
  },
  {
    id: "support",
    title: "Problems & support",
    text: "Found a bug, can't sign in, or something isn't working? Write to support.",
    email: "devup.support.az@gmail.com",
    subject: "Problem on DevUp",
    reply: "Usually replies within 1–2 days",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5" />
        <path d="M12 16.5h.01" />
      </svg>
    ),
  },
];

const WELCOME = [{ id: 0, from: "bot", text: "Hi, I'm {name}. Ask me anything about using DevUp." }];

const RATINGS = [
  { label: "Poor", face: "😞" },
  { label: "Fair", face: "😐" },
  { label: "Good", face: "🙂" },
  { label: "Very good", face: "😊" },
  { label: "Great", face: "😍" },
];

const STATUS_LABELS = {
  pending: "Waiting for review",
  open: "Open",
  planned: "Planned",
  in_progress: "In progress",
  done: "Done",
};

// feature ideas come only from the "Suggest a feature" box next to the vote list
const IDEA_ANSWERS = {
  ok: "Thank you! Your idea appears for everyone after our team reviews it.",
  invalid: "Write your idea in a few clear words.",
  limit: "You can suggest up to 3 ideas a day. Come back tomorrow.",
  error: "Something went wrong. Please try again.",
};
function fetchFeatures() {
  return supabase.rpc("get_feature_requests").then(({ data }) => data || []);
}

const DAY_MS = 24 * 60 * 60 * 1000;

function formatWhen(value) {
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// wraps every match of the search text in <mark>
function highlight(text, query) {
  const q = query.trim();
  if (!q) return text;
  const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp("(" + safe + ")", "gi"));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark className="help-mark" key={i}>
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export default function Help() {
  const { t } = useT();
  const navigate = useNavigate();
  // the tour runs on the Dashboard
  const openTour = () => {
    requestTour();
    navigate("/dashboard");
  };
  const botName = useSyncExternalStore(subscribe, getState).name || "DevBot";

  // FAQ search
  const [query, setQuery] = useState("");
  const shownFaq = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQ;
    return FAQ.filter((f) => (f.q + " " + f.a + " " + (f.k || "")).toLowerCase().includes(q));
  }, [query]);

  // Assistant
  const [messages, setMessages] = useState(WELCOME);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const nextId = useRef(1);
  const timer = useRef(null);
  const bodyRef = useRef(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  useEffect(() => {
    return () => clearTimeout(timer.current);
  }, []);

  function ask(text) {
    const clean = text.trim();
    if (!clean || typing) return;
    const userMsg = { id: nextId.current++, from: "user", text: clean };
    setMessages((m) => [...m, userMsg]);
    setDraft("");
    setTyping(true);
    timer.current = setTimeout(() => {
      const reply = { id: nextId.current++, from: "bot", ...botReply(clean, botName) };
      setMessages((m) => [...m, reply]);
      setTyping(false);
    }, 600);
  }

  function clearChat() {
    clearTimeout(timer.current);
    setTyping(false);
    setDraft("");
    setMessages(WELCOME);
  }

  // /help?tab=contact (used by DevBot) opens that tab
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("tab");
    const tab = id && document.getElementById("help-tab-" + id);
    if (tab) tab.checked = true;
  }, []);

  function openTab(id) {
    const tab = document.getElementById("help-tab-" + id);
    if (tab) {
      tab.checked = true;
      tab.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Feature voting
  const [features, setFeatures] = useState([]);
  const [featuresLoading, setFeaturesLoading] = useState(true);
  const [votingId, setVotingId] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchFeatures().then((list) => {
      if (!alive) return;
      setFeatures(list);
      setFeaturesLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  function applyVote(id, voted) {
    setFeatures((list) =>
      list.map((x) => (x.id === id ? { ...x, voted, votes: Number(x.votes) + (voted ? 1 : -1) } : x)),
    );
  }

  async function toggleVote(f) {
    if (votingId || f.status === "done" || f.status === "pending") return;
    const voted = !f.voted;
    setVotingId(f.id);
    applyVote(f.id, voted); // update the screen first, undo if the request fails
    const { data } = await supabase.auth.getUser();
    const uid = data?.user?.id;
    const { error } = !uid
      ? { error: true }
      : voted
        ? await supabase.from("feature_votes").insert({ feature_id: f.id, user_id: uid })
        : await supabase.from("feature_votes").delete().eq("feature_id", f.id).eq("user_id", uid);
    if (error) applyVote(f.id, !voted);
    setVotingId(null);
  }

  // Suggest a feature
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [idea, setIdea] = useState("");
  const [ideaStatus, setIdeaStatus] = useState(""); // "" | sending | a key of IDEA_ANSWERS

  async function sendIdea(e) {
    e.preventDefault();
    if (idea.trim().length < 3) {
      setIdeaStatus("invalid");
      return;
    }
    setIdeaStatus("sending");
    const { data, error } = await supabase.rpc("suggest_feature", { p_text: idea });
    const answer = error ? "error" : data;
    setIdeaStatus(answer);
    if (answer === "ok") {
      setIdea("");
      fetchFeatures().then(setFeatures); // show the user's own idea (waiting for review)
    }
  }

  // Contact
  const [copied, setCopied] = useState("");
  function copyEmail(email) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(email).then(() => {
      setCopied(email);
      setTimeout(() => setCopied(""), 1800);
    });
  }

  // Feedback
  const [rating, setRating] = useState(0);
  const [liked, setLiked] = useState("");
  const [improve, setImprove] = useState("");
  const [fbStatus, setFbStatus] = useState("idle"); // idle | sending | sent | error
  const [fbError, setFbError] = useState("");
  const [nextAllowed, setNextAllowed] = useState(null); // date when the user can send again

  useEffect(() => {
    let alive = true;
    supabase.rpc("feedback_next_allowed").then(({ data }) => {
      if (alive && data) setNextAllowed(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function sendFeedback(e) {
    e.preventDefault();
    if (!rating) {
      setFbError("Please choose a rating from 1 to 5.");
      return;
    }
    setFbStatus("sending");
    setFbError("");
    const { data } = await supabase.auth.getUser();
    const user = data?.user;
    if (!user) {
      setFbStatus("error");
      setFbError("Please sign in again to send feedback.");
      return;
    }
    const { error } = await supabase.from("feedback").insert({
      user_id: user.id,
      rating,
      liked: liked.trim() || null,
      improve: improve.trim() || null,
    });
    if (error) {
      if (error.code === "42501") {
        // blocked by the once-a-day rule in the database
        const { data: next } = await supabase.rpc("feedback_next_allowed");
        setNextAllowed(next || new Date(Date.now() + DAY_MS).toISOString());
        setFbStatus("idle");
        return;
      }
      setFbStatus("error");
      setFbError("Something went wrong. Please try again.");
      return;
    }
    setNextAllowed(new Date(Date.now() + DAY_MS).toISOString());
    setFbStatus("sent");
    setRating(0);
    setLiked("");
    setImprove("");
  }

  return (
    <Sidebar>
      <div className="help-page">
        <header className="help-header">
          <h1>{t("help.help")}</h1>
          <p>{t("help.find_answers_chat_with_the")}</p>
        </header>

        <div className="help-layout-grid">
          <div className="help-tabset">
            {TABS.map((tab) => (
              <input
                key={tab.id}
                className="help-tab-input"
                type="radio"
                name="help-tab"
                id={"help-tab-" + tab.id}
                defaultChecked={tab.id === "faq"}
              />
            ))}

            <div className="help-tabs">
              {TABS.map((tab) => (
                <label key={tab.id} className="help-tab" htmlFor={"help-tab-" + tab.id}>
                  {t(tab.label)}
                </label>
              ))}
            </div>

            <div className="help-panels">
              {/* ---------- FAQ ---------- */}
              <section id="help-panel-faq" className="help-panel">
                <div className="help-search">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    type="search"
                    aria-label={t("help.search_for_help")}
                    placeholder={t("help.search_for_help")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>

                <div className="help-faq">
                  {shownFaq.map((f) => (
                    <details className="help-faq-item" key={f.q}>
                      <summary>
                        <span className="help-faq-q">{highlight(t(f.q), query)}</span>
                      </summary>
                      <p>{highlight(t(f.a), query)}</p>
                      {f.tour && (
                        <button type="button" className="help-contact-link help-tour-link" onClick={openTour}>
                          {t("Start guided tour")}
                        </button>
                      )}
                    </details>
                  ))}
                  {shownFaq.length === 0 && (
                    <p className="help-empty">{t("No results. Try other words or ask DevBot.")}</p>
                  )}
                </div>
              </section>

              {/* ---------- Assistant ---------- */}
              <section id="help-panel-assistant" className="help-panel">
                <div className="help-chat">
                  <div className="help-chat-head">
                    <span className="help-bot" aria-hidden="true">
                      <BotSvg head size={38} />
                    </span>
                    <div className="help-chat-title">
                      <h2>{botName}</h2>
                      <p>{t("help.ask_anything_about_using_devup")}</p>
                    </div>
                    <button
                      type="button"
                      className="help-clear"
                      onClick={clearChat}
                      disabled={messages.length <= 1 && !typing}
                    >
                      {t("Clear chat")}
                    </button>
                  </div>

                  <div className="help-chat-body" ref={bodyRef} aria-live="polite">
                    {messages.map((m) => (
                      <div key={m.id} className={"help-msg" + (m.from === "user" ? " is-user" : "")}>
                        {m.from === "bot" && (
                          <span className="help-bot is-small" aria-hidden="true"><BotSvg head size={28} /></span>
                        )}
                        <div className="help-bubble">
                          {t(m.text, { name: botName, ...m.vars })}
                          {m.related && m.related.length > 0 && (
                            <div className="help-related">
                              <span>{t("Related:")}</span>
                              {m.related.map((r) => (
                                <button key={r} type="button" onClick={() => ask(r)}>
                                  {t(r)}
                                </button>
                              ))}
                            </div>
                          )}
                          {m.tour && (
                            <button type="button" className="help-contact-link" onClick={openTour}>
                              {t("Start guided tour")}
                            </button>
                          )}
                          {m.contact && (
                            <button type="button" className="help-contact-link" onClick={() => openTab("contact")}>
                              {t("Contact support")}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {typing && (
                      <div className="help-msg">
                        <span className="help-bot is-small" aria-hidden="true"><BotSvg head size={28} /></span>
                        <div className="help-bubble help-typing" aria-label={t("{name} is typing", { name: botName })}>
                          <i />
                          <i />
                          <i />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="help-prompts">
                    {PROMPTS.map((p) => (
                      <button key={p} type="button" className="help-prompt" onClick={() => ask(p)} disabled={typing}>
                        {t(p)}
                      </button>
                    ))}
                  </div>

                  <form
                    className="help-chat-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      ask(draft);
                    }}
                  >
                    <input
                      type="text"
                      aria-label={t("Message {name}", { name: botName })}
                      placeholder={t("help.type_your_question")}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={300}
                    />
                    <button type="submit" className="help-primary" disabled={typing || !draft.trim()}>
                      {t("help.send")}
                    </button>
                  </form>
                </div>
              </section>

              {/* ---------- Contact ---------- */}
              <section id="help-panel-contact" className="help-panel">
                <div className="help-card">
                  <h2>{t("help.contact_us")}</h2>
                  <p className="help-card-text">
                    {t("Choose the right address and your mail app will open with a new message.")}
                  </p>

                  <div className="help-contacts">
                    {CONTACTS.map((c) => (
                      <div className="help-contact" key={c.id}>
                        <span className="help-contact-icon">{c.icon}</span>
                        <h3>{t(c.title)}</h3>
                        <p>{t(c.text)}</p>
                        <span className="help-contact-email">{c.email}</span>
                        <span className="help-contact-reply">{t(c.reply)}</span>
                        <div className="help-contact-actions">
                          <a
                            className="help-primary"
                            href={
                              "https://mail.google.com/mail/?" +
                              new URLSearchParams({ view: "cm", fs: "1", to: c.email, su: c.subject }).toString()
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t("Write an email")}
                          </a>
                          <button type="button" className="help-secondary" onClick={() => copyEmail(c.email)}>
                            {copied === c.email ? t("Copied") : t("Copy")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* ---------- Feedback ---------- */}
              <section id="help-panel-feedback" className="help-panel">
                <form className="help-card" onSubmit={sendFeedback}>
                  <h2>{t("help.feedback")}</h2>
                  <p className="help-card-text">{t("help.tell_us_what_s_working")}</p>

                  {fbStatus === "sent" ? (
                    <div className="help-success" role="status">
                      <strong>{t("Thank you for your feedback!")}</strong>
                      <span>{t("It helps us make DevUp better.")}</span>
                    </div>
                  ) : nextAllowed ? (
                    <div className="help-notice" role="status">
                      <strong>{t("You've already sent feedback today.")}</strong>
                      <span>
                        {t("You can send new feedback on")} {formatWhen(nextAllowed)}.{" "}
                        {t("Found a problem? Write to support in the Contact us tab.")}
                      </span>
                    </div>
                  ) : (
                    <>
                      <fieldset className="help-rating">
                        <legend>{t("help.how_s_your_experience_with")}</legend>
                        <div className="help-rating-row">
                          {RATINGS.map((r, i) => (
                            <label className="help-rate" key={r.label}>
                              <input
                                type="radio"
                                name="rating"
                                value={i + 1}
                                checked={rating === i + 1}
                                onChange={() => {
                                  setRating(i + 1);
                                  setFbError("");
                                }}
                              />
                              <span className="help-rate-box" aria-hidden="true">{r.face}</span>
                              <span className="help-rate-label">{t(r.label)}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>

                      <div className="help-field">
                        <label htmlFor="feedback-like">{t("help.what_do_you_like")}</label>
                        <textarea
                          id="feedback-like"
                          rows={3}
                          maxLength={2000}
                          value={liked}
                          onChange={(e) => setLiked(e.target.value)}
                          placeholder={t("help.tell_us_what_works_well")}
                        />
                      </div>
                      <div className="help-field">
                        <label htmlFor="feedback-improve">{t("help.what_should_we_improve")}</label>
                        <textarea
                          id="feedback-improve"
                          rows={3}
                          maxLength={2000}
                          value={improve}
                          onChange={(e) => setImprove(e.target.value)}
                          placeholder={t("help.tell_us_what_to_fix")}
                        />
                      </div>

                      {fbError && (
                        <p className="help-error" role="alert">
                          {t(fbError)}
                        </p>
                      )}

                      <div className="help-footer">
                        <button type="submit" className="help-primary" disabled={fbStatus === "sending"}>
                          {fbStatus === "sending" ? t("Sending...") : t("help.send_feedback")}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </section>
            </div>
          </div>

          {/* ---------- right column: feature voting ---------- */}
          <aside className="help-aside">
            <div className="help-side-card">
              <h3>{t("Vote on new features")}</h3>
              <p>{t("Help us choose what to build next. Vote for as many as you like.")}</p>

              {featuresLoading ? (
                <p className="help-vote-empty">{t("Loading...")}</p>
              ) : features.length === 0 ? (
                <p className="help-vote-empty">{t("No ideas yet. Be the first to suggest one!")}</p>
              ) : (
                <ul className="help-votes">
                  {features.map((f) => (
                    <li key={f.id} className="help-vote">
                      <button
                        type="button"
                        className={"help-vote-btn" + (f.voted ? " is-voted" : "")}
                        onClick={() => toggleVote(f)}
                        disabled={f.status === "done" || f.status === "pending" || votingId === f.id}
                        aria-pressed={f.voted}
                        aria-label={(f.voted ? "Remove vote for " : "Vote for ") + f.title}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m6 15 6-6 6 6" />
                        </svg>
                        <span>{Number(f.votes)}</span>
                      </button>
                      <div className="help-vote-text">
                        <strong>{t(f.title)}</strong>
                        {f.description && <span>{t(f.description)}</span>}
                        {f.status !== "open" && (
                          <em className={"help-vote-status is-" + f.status}>{t(STATUS_LABELS[f.status])}</em>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <button type="button" className="help-link-btn" aria-expanded={ideaOpen} onClick={() => setIdeaOpen((v) => !v)}>
                {t("Suggest a feature")} →
              </button>

              {ideaOpen && (
                <form className="help-field" onSubmit={sendIdea}>
                  <textarea
                    rows={3}
                    maxLength={120}
                    autoFocus
                    aria-label={t("Suggest a feature")}
                    placeholder={t("help.what_would_you_like_to")}
                    value={idea}
                    onChange={(e) => {
                      setIdea(e.target.value);
                      setIdeaStatus("");
                    }}
                  />
                  <button type="submit" className="help-primary" disabled={ideaStatus === "sending" || !idea.trim()}>
                    {ideaStatus === "sending" ? t("Sending...") : t("help.send")}
                  </button>
                  {IDEA_ANSWERS[ideaStatus] && <p role="status">{t(IDEA_ANSWERS[ideaStatus])}</p>}
                </form>
              )}
            </div>
          </aside>
        </div>
      </div>
    </Sidebar>
  );
}
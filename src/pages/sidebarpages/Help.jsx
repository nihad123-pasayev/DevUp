import { useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "../Sidebar";
import "./Help.css";
import { useT } from "../../i18n/useT";
import { supabase } from "../../supabaseclient";

const TABS = [
  { id: "faq", label: "FAQ" },
  { id: "assistant", label: "Assistant" },
  { id: "contact", label: "Contact us" },
  { id: "feedback", label: "Feedback" },
];

// k = extra keywords that help the assistant find the right answer
const FAQ = [
  {
    q: "What is DevUp?",
    a: "DevUp teaches IT fields from zero: Web, Backend, Mobile, Cybersecurity, Data, AI and DevOps & Cloud. Each field has a roadmap of units and lessons, and ends with a certification project and a final exam.",
    k: "about platform site",
  },
  {
    q: "What is a roadmap and how do I add one?",
    a: "A roadmap is a step-by-step path through one field, such as Web or Backend. Open Lessons, pick a roadmap and choose Add roadmap. It then appears on your Dashboard.",
    k: "field start begin",
  },
  {
    q: "Which Mobile track should I choose?",
    a: "When you add the Mobile roadmap you choose between React Native (Expo) and Flutter (Dart). Only the track you choose is shown in Lessons. React Native suits you if you already know JavaScript; Flutter uses the Dart language.",
    k: "react native flutter dart expo",
  },
  {
    q: "How does a lesson work?",
    a: "Every lesson has three parts: theory (text and a video), a quiz and a lab. A lesson counts as completed only when all three parts are done.",
    k: "theory video lab quiz parts",
  },
  {
    q: "Why is the next unit locked?",
    a: "Lessons inside a unit are open, but the next unit stays locked until you finish the current one, including its Unit Quiz and Unit Project.",
    k: "lock locked unlock",
  },
  {
    q: "How do I pass a Unit Quiz?",
    a: "A Unit Quiz has 25 questions split into parts. You need at least 70% (18 of 25) to unlock the next unit. If you fail, you can try again.",
    k: "unit quiz pass score 70 retry",
  },
  {
    q: "What is a lab and how is it checked?",
    a: "A lab is hands-on practice. You pick answers, write code or type terminal commands step by step. Each step is checked automatically and shows a message if something is missing.",
    k: "lab code check step terminal",
  },
  {
    q: "What is a Unit Project?",
    a: "Each unit ends with a small project built in milestones. You write the code in the editor, each milestone is checked, and you can see the result in the preview.",
    k: "unit project milestone",
  },
  {
    q: "Where does the mobile phone preview come from?",
    a: "Mobile labs and projects show your own code in a phone frame. Write your code and press Run to see it. Before you run it, the preview stays empty.",
    k: "phone preview run",
  },
  {
    q: "How can the AI assistant in a lesson help me?",
    a: "On the theory page you can ask the AI assistant about parts you did not understand, or ask it to make a short summary of the lesson.",
    k: "ai gemini summary explain",
  },
  {
    q: "What is the Certification Project?",
    a: "Near the end of every roadmap you build a larger project in a workspace with an editor and step-by-step parts. Each task has a hint and an example, and your progress is saved to your account.",
    k: "capstone certification final project",
  },
  {
    q: "How does the Final Exam work?",
    a: "The Final Exam has 50 questions with a 90-minute time limit. Some questions have more than one correct answer. Passing it completes the field.",
    k: "final exam test time limit",
  },
  {
    q: "How do I earn a certificate?",
    a: "Complete the roadmap and pass its Final Exam. Your certificate then appears under Certificates, where you can view it and download it as a PDF.",
    k: "certificate pdf download",
  },
  {
    q: "The name on my certificate is wrong. What should I do?",
    a: "The name is taken from your account when the certificate is issued and can't be edited by users. Write to devup.support.az@gmail.com and we will fix it.",
    k: "certificate name wrong change",
  },
  {
    q: "What are XP, streaks and the leaderboard?",
    a: "You earn XP by completing lessons, quizzes and labs. Your streak grows each day you study. The leaderboard under Achievements shows you with the learners just ahead of and behind you.",
    k: "xp streak leaderboard rank achievements flame points",
  },
  {
    q: "Can I hide my name on the leaderboard?",
    a: "Yes. Open Settings and turn on the leaderboard privacy option. Other learners will see you as Anonymous learner.",
    k: "anonymous hide privacy leaderboard",
  },
  {
    q: "What can I find in Projects?",
    a: "Projects shows the projects you built, project ideas to practise on, and websites where you can find more projects.",
    k: "projects ideas",
  },
  {
    q: "Can I upload my finished project to GitHub?",
    a: "Yes. Open a completed project from My projects. You can download it or use Add to GitHub to push it to your own GitHub account.",
    k: "github upload push download repository",
  },
  {
    q: "What is in Resources?",
    a: "Resources collects free books, websites, videos, tools, cheat sheets and practice sites. Use the tabs and search to find what you need, and save items you like.",
    k: "resources books videos tools cheat sheets",
  },
  {
    q: "How do I suggest a resource?",
    a: "Open Resources and choose Suggest a resource. Pick a type, add the link and a short description, then send it. The team reviews every suggestion.",
    k: "suggest resource add link",
  },
  {
    q: "Where can I find the things I bookmarked?",
    a: "Everything you bookmark appears under Saved in the sidebar. Use the tabs there to filter by type.",
    k: "bookmark saved save",
  },
  {
    q: "How do I ask a question in the community?",
    a: "Open Community, choose Ask a question, pick a field, write a title and details, then post. You can mark the best answer as solved.",
    k: "community forum post answer",
  },
  {
    q: "How do I turn on dark mode?",
    a: "Open Settings and switch the theme to dark. Your choice is remembered next time you open DevUp.",
    k: "dark mode theme light",
  },
  {
    q: "How do I change my password?",
    a: "Open Settings, go to Account and choose Change password. If you signed in with Google or GitHub, manage your password with that provider.",
    k: "password change",
  },
  {
    q: "I forgot my password. How do I get back in?",
    a: "On the login page choose Forgot password, enter your email and follow the link we send you to set a new password.",
    k: "forgot password reset login sign in",
  },
  {
    q: "Can I sign in with Google or GitHub?",
    a: "Yes. On the login and sign-up pages you can continue with Google or GitHub instead of an email and password.",
    k: "google github login sign up signup account",
  },
  {
    q: "How do I reset my progress?",
    a: "Open Settings, go to Account and find the Danger zone. Reset progress clears your lesson progress but keeps your account.",
    k: "reset progress start over",
  },
  {
    q: "How do I delete my account or my data?",
    a: "Open Settings and use Delete account in the Danger zone. For other data deletion requests, write to devup.support.az@gmail.com.",
    k: "delete account data remove",
  },
  {
    q: "Is my progress saved on every device?",
    a: "Yes. Your progress is stored in your account, so you can continue on any device after you sign in.",
    k: "progress save sync device phone",
  },
  {
    q: "How do I contact the DevUp team?",
    a: "Open the Contact us tab. Send ideas and suggestions to devup.team.az@gmail.com, and problems or bugs to devup.support.az@gmail.com.",
    k: "contact email support team bug problem",
  },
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

const WELCOME = [{ id: 0, from: "bot", text: "Hi, I'm the DevUp assistant. Ask me anything about using DevUp." }];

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

// feature ideas come from the "Suggest a feature" field in Feedback (added by a database trigger)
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

/* ---------- assistant: simple FAQ matching ---------- */
const STOP = new Set(
  "a an the i me my to do does did how can could is are was it its of in on for what where when why which who and or you your be with this that there get use will should would have has from at by about".split(" "),
);

function stems(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(ing|ed|es|s|e)$/, ""));
}

function same(a, b) {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 2) return false;
  return a.startsWith(b) || b.startsWith(a);
}

const FAQ_INDEX = FAQ.map((f) => ({
  item: f,
  strong: stems(f.q + " " + (f.k || "")),
  weak: stems(f.a),
}));

function findAnswers(text) {
  const words = stems(text);
  if (words.length === 0) return [];
  return FAQ_INDEX.map((entry) => {
    let score = 0;
    words.forEach((w) => {
      if (entry.strong.some((s) => same(s, w))) score += 3;
      else if (entry.weak.some((s) => same(s, w))) score += 1;
    });
    return { item: entry.item, score };
  })
    .filter((r) => r.score >= 3)
    .sort((x, y) => y.score - x.score);
}

function botReply(text) {
  const low = text.toLowerCase().trim();
  if (/^(hi|hello|hey|salam|good (morning|afternoon|evening))\b/.test(low) && low.split(/\s+/).length <= 3) {
    return { text: "Hi! Ask me anything about lessons, quizzes, certificates or your account." };
  }
  if (/(thank|thanks|thx|sag ol|təşəkkür)/.test(low)) {
    return { text: "You're welcome! Anything else I can help with?" };
  }
  const found = findAnswers(text);
  if (found.length === 0) {
    return {
      text: "Sorry, I couldn't find an answer to that. Try other words, or contact our support team.",
      contact: true,
    };
  }
  return {
    text: found[0].item.a,
    related: found.slice(1, 3).map((r) => r.item.q),
  };
}

export default function Help() {
  const { t } = useT();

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
      const reply = { id: nextId.current++, from: "bot", ...botReply(clean) };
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
  const [feature, setFeature] = useState("");
  const [fbStatus, setFbStatus] = useState("idle"); // idle | sending | sent | error
  const [fbError, setFbError] = useState("");
  const [sentIdea, setSentIdea] = useState(false); // the last feedback had a feature idea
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
      feature: feature.trim() || null,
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
    const hasIdea = feature.trim().length > 0;
    setSentIdea(hasIdea);
    if (hasIdea) fetchFeatures().then(setFeatures); // show the user's own idea (waiting for review)
    setRating(0);
    setLiked("");
    setImprove("");
    setFeature("");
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
                    </details>
                  ))}
                  {shownFaq.length === 0 && (
                    <p className="help-empty">{t("No results. Try other words or ask the Assistant.")}</p>
                  )}
                </div>
              </section>

              {/* ---------- Assistant ---------- */}
              <section id="help-panel-assistant" className="help-panel">
                <div className="help-chat">
                  <div className="help-chat-head">
                    <span className="help-bot" aria-hidden="true">💬</span>
                    <div className="help-chat-title">
                      <h2>{t("help.devup_assistant")}</h2>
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
                          <span className="help-bot is-small" aria-hidden="true">💬</span>
                        )}
                        <div className="help-bubble">
                          {t(m.text)}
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
                        <span className="help-bot is-small" aria-hidden="true">💬</span>
                        <div className="help-bubble help-typing" aria-label="Assistant is typing">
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
                      aria-label={t("help.message_the_assistant")}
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
                            href={"mailto:" + c.email + "?subject=" + encodeURIComponent(c.subject)}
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
                      {sentIdea && (
                        <span>{t("Your feature idea will appear in the vote list after our team reviews it.")}</span>
                      )}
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
                      <div className="help-field">
                        <label htmlFor="feedback-feature">{t("help.suggest_a_feature_optional")}</label>
                        <textarea
                          id="feedback-feature"
                          rows={3}
                          maxLength={2000}
                          value={feature}
                          onChange={(e) => setFeature(e.target.value)}
                          placeholder={t("help.what_would_you_like_to")}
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

              <button type="button" className="help-link-btn" onClick={() => openTab("feedback")}>
                {t("Suggest a feature")} →
              </button>
            </div>
          </aside>
        </div>
      </div>
    </Sidebar>
  );
}
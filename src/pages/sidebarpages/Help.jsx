import Sidebar from "../Sidebar";
import "./Help.css";
import { useT } from "../../i18n/useT";

const TABS = [
  { id: "faq", label: "FAQ" },
  { id: "assistant", label: "Assistant" },
  { id: "contact", label: "Contact us" },
  { id: "feedback", label: "Feedback" },
];

const CATEGORIES = [
  "All",
  "Getting started",
  "Account",
  "Lessons",
  "Community",
  "Certificates",
];

// Cavab mətnləri nümunədir, sonra özün dəyişə bilərsən
const FAQ = [
  {
    category: "Getting started",
    q: "What is a roadmap and how do I add one?",
    a: "A roadmap is a step-by-step path through one field, such as Frontend or Backend. Open Lessons, pick a roadmap and choose Add roadmap. It then appears on your Dashboard.",
  },
  {
    category: "Getting started",
    q: "Where can I find the things I bookmarked?",
    a: "Everything you bookmark appears under Saved in the sidebar. Use the tabs there to filter by type.",
  },
  {
    category: "Certificates",
    q: "How do I earn a certificate?",
    a: "Finish every lesson in a roadmap. The certificate then appears under Certificates, where you can view it and download it as a PDF.",
  },
  {
    category: "Account",
    q: "How do I reset my progress?",
    a: "Open Settings, go to Account and find the Danger zone. Reset progress clears your lesson progress but keeps your account.",
  },
  {
    category: "Account",
    q: "How do I change my password?",
    a: "Open Settings, go to Account and choose Change password. If you signed in with Google or GitHub, manage your password with that provider.",
  },
  {
    category: "Community",
    q: "How do I ask a question in the community?",
    a: "Open Community, choose Ask a question, pick a field, write a title and details, then post. You can mark the best answer as solved.",
  },
];

const PROMPTS = [
  "How do I earn a certificate?",
  "How do I reset my progress?",
  "How do I change my password?",
];

const CONTACT_TYPES = ["Question", "Report a bug", "Account issue"];

const RATING_LABELS = ["Poor", "Fair", "Good", "Very good", "Great"];

export default function Help() {
  const { t } = useT();
  return (
     <Sidebar >
        <div className="help-page">
          <header className="help-header">
            <h1>{t("help.help")}</h1>
            <p>{t("help.find_answers_chat_with_the")}</p>
          </header>

          <div className="help-tabset">
            {TABS.map((t) => (
              <input
                key={t.id}
                className="help-tab-input"
                type="radio"
                name="help-tab"
                id={"help-tab-" + t.id}
                defaultChecked={t.id === "faq"}
              />
            ))}

            <div className="help-tabs">
              {TABS.map((tx) => (
                <label
                  key={tx.id}
                  className="help-tab"
                  htmlFor={"help-tab-" + tx.id}
                >
                  {t(tx.label)}
                </label>
              ))}
            </div>

            <div className="help-panels">
              <section id="help-panel-faq" className="help-panel">
                <div className="help-search">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    type="search"
                    aria-label={t("help.search_for_help")}
                    placeholder={t("help.search_for_help")}
                  />
                </div>

                <div className="help-pills">
                  {CATEGORIES.map((c, i) => (
                    <button
                      key={c}
                      type="button"
                      className={"help-pill" + (i === 0 ? " is-active" : "")}
                    >
                      {t(c)}
                    </button>
                  ))}
                </div>

                <div className="help-faq">
                  {FAQ.map((f) => (
                    <details className="help-faq-item" key={f.q}>
                      <summary>
                        <span className="help-faq-q">{t(f.q)}</span>
                        <span className="help-faq-cat">{t(f.category)}</span>
                      </summary>
                      <p>{t(f.a)}</p>
                    </details>
                  ))}
                </div>
              </section>

              <section id="help-panel-assistant" className="help-panel">
                <div className="help-chat">
                  <div className="help-chat-head">
                    <span className="help-bot">{t("help.d")}</span>
                    <div>
                      <h2>{t("help.devup_assistant")}</h2>
                      <p>{t("help.ask_anything_about_using_devup")}</p>
                    </div>
                  </div>

                  <div className="help-chat-body">
                    <div className="help-msg">
                      <span className="help-bot is-small">{t("help.d")}</span>
                      <div className="help-bubble">{t("help.hi_i_m_the_devup")}</div>
                    </div>
                    <div className="help-msg is-user">
                      <div className="help-bubble">{t("help.how_do_i_earn_a")}</div>
                    </div>
                    <div className="help-msg">
                      <span className="help-bot is-small">{t("help.d")}</span>
                      <div className="help-bubble">{t("help.finish_every_lesson_in_a")}</div>
                    </div>
                  </div>

                  <div className="help-prompts">
                    {PROMPTS.map((p) => (
                      <button key={p} type="button" className="help-prompt">
                        {t(p)}
                      </button>
                    ))}
                  </div>

                  <div className="help-chat-input">
                    <input
                      type="text"
                      aria-label={t("help.message_the_assistant")}
                      placeholder={t("help.type_your_question")}
                    />
                    <button type="button" className="help-primary">{t("help.send")}</button>
                  </div>
                </div>
              </section>

              <section id="help-panel-contact" className="help-panel">
                <div className="help-card">
                  <h2>{t("help.contact_us")}</h2>
                  <p className="help-card-text">{t("help.send_us_a_message_and")}</p>

                  <div
                    className="help-types"
                    role="radiogroup"
                    aria-label={t("help.message_type")}
                  >
                    {CONTACT_TYPES.map((tx, i) => (
                      <label className="help-type" key={tx}>
                        <input
                          type="radio"
                          name="contact-type"
                          defaultChecked={i === 0}
                        />
                        <span className="help-type-box">{t(tx)}</span>
                      </label>
                    ))}
                  </div>

                  <div className="help-field">
                    <label htmlFor="contact-subject">{t("help.subject")}</label>
                    <input
                      id="contact-subject"
                      type="text"
                      placeholder={t("help.what_s_this_about")}
                    />
                  </div>
                  <div className="help-field">
                    <label htmlFor="contact-message">{t("help.message")}</label>
                    <textarea
                      id="contact-message"
                      rows={6}
                      placeholder={t("help.tell_us_what_happened_or")}
                    />
                  </div>
                  <div className="help-footer">
                    <button type="button" className="help-primary">{t("help.send_message")}</button>
                  </div>
                </div>
              </section>

              <section id="help-panel-feedback" className="help-panel">
                <div className="help-card">
                  <h2>{t("help.feedback")}</h2>
                  <p className="help-card-text">{t("help.tell_us_what_s_working")}</p>

                  <fieldset className="help-rating">
                    <legend>{t("help.how_s_your_experience_with")}</legend>
                    <div className="help-rating-row">
                      {RATING_LABELS.map((label, i) => (
                        <label className="help-rate" key={label}>
                          <input type="radio" name="rating" value={i + 1} />
                          <span className="help-rate-box">{i + 1}</span>
                          <span className="help-rate-label">{t(label)}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="help-field">
                    <label htmlFor="feedback-like">{t("help.what_do_you_like")}</label>
                    <textarea
                      id="feedback-like"
                      rows={3}
                      placeholder={t("help.tell_us_what_works_well")}
                    />
                  </div>
                  <div className="help-field">
                    <label htmlFor="feedback-improve">{t("help.what_should_we_improve")}</label>
                    <textarea
                      id="feedback-improve"
                      rows={3}
                      placeholder={t("help.tell_us_what_to_fix")}
                    />
                  </div>
                  <div className="help-field">
                    <label htmlFor="feedback-feature">{t("help.suggest_a_feature_optional")}</label>
                    <textarea
                      id="feedback-feature"
                      rows={3}
                      placeholder={t("help.what_would_you_like_to")}
                    />
                  </div>
                  <div className="help-footer">
                    <button type="button" className="help-primary">{t("help.send_feedback")}</button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
    </Sidebar>
  );
}

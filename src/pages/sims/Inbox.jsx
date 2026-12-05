import "./Sims.css";
import { useState } from "react";

function Body({ text, links, onHover }) {
  const parts = String(text || "").split(/(\{\{\d+\}\})/);
  return (
    <div className="ib-body">
      {parts.map((p, i) => {
        const m = p.match(/^\{\{(\d+)\}\}$/);
        if (!m) return <span key={i}>{p}</span>;
        const l = links?.[+m[1]];
        if (!l) return null;
        return (
          <a
            key={i}
            href="#"
            className="ib-link"
            onClick={(e) => e.preventDefault()}
            onMouseEnter={() => onHover(l.url)}
            onMouseLeave={() => onHover("")}
            onFocus={() => onHover(l.url)}
            onBlur={() => onHover("")}
          >
            {l.text}
          </a>
        );
      })}
    </div>
  );
}

export default function Inbox({ step, value, onChange }) {
  const emails = step.emails || [];
  const st = value || { open: emails[0]?.id, marks: {} };
  const [hover, setHover] = useState("");
  const [hdr, setHdr] = useState(false);
  const mail = emails.find((e) => e.id === st.open) || emails[0];
  const mark = (v) => onChange({ ...st, marks: { ...st.marks, [mail.id]: v } });

  return (
    <div className="sim sim-inbox">
      <div className="sim-bar">
        <span className="sim-tag">Mail · {step.mailbox || "inbox"}</span>
        <span className="sim-meter">
          {Object.keys(st.marks).length} / {emails.length} marked
        </span>
      </div>
      <div className="ib-wrap">
        <ul className="ib-list">
          {emails.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                className={"ib-item" + (mail?.id === e.id ? " is-on" : "")}
                onClick={() => {
                  onChange({ ...st, open: e.id });
                  setHdr(false);
                }}
              >
                <span className="ib-from">
                  {e.name}
                  {st.marks[e.id] && <em className={"ib-tag is-" + st.marks[e.id]}>{st.marks[e.id] === "phish" ? "Phishing" : "Safe"}</em>}
                </span>
                <span className="ib-subj">{e.subject}</span>
              </button>
            </li>
          ))}
        </ul>
        {mail && (
          <div className="ib-read">
            <div className="ib-subject">{mail.subject}</div>
            <div className="ib-meta">
              <strong>{mail.name}</strong> &lt;{mail.from}&gt;
              <br />
              To: {mail.to || "you@company.com"} · {mail.date}
            </div>
            <button type="button" className="sim-btn ib-hdrbtn" onClick={() => setHdr(!hdr)}>
              {hdr ? "Hide headers" : "Show headers"}
            </button>
            {hdr && <pre className="ib-hdr">{mail.headers || "No extra headers."}</pre>}
            <Body text={mail.body} links={mail.links} onHover={setHover} />
            {mail.attachments?.length > 0 && (
              <div className="ib-att">
                {mail.attachments.map((a) => (
                  <span key={a} className="ib-file">
                    📎 {a}
                  </span>
                ))}
              </div>
            )}
            <div className="ib-actions">
              <button type="button" className={"sim-btn" + (st.marks[mail.id] === "phish" ? " is-bad-on" : "")} onClick={() => mark("phish")}>
                🚩 Report phishing
              </button>
              <button type="button" className={"sim-btn" + (st.marks[mail.id] === "safe" ? " is-ok-on" : "")} onClick={() => mark("safe")}>
                ✓ Mark safe
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="ib-status">{hover ? hover : " "}</div>
    </div>
  );
}

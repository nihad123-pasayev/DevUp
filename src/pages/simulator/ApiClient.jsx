import { useState } from "react";
import { DOCS, freshData, request } from "./mockApi";

export default function ApiClient({ company }) {
  const base = `https://api.${company.toLowerCase().replace(/[^a-z0-9]/g, "") || "company"}.test`;
  const [data] = useState(freshData);
  const [method, setMethod] = useState("GET");
  const [url, setUrl] = useState(`${base}/products`);
  const [headers, setHeaders] = useState("Content-Type: application/json");
  const [body, setBody] = useState("");
  const [res, setRes] = useState(null);
  const [history, setHistory] = useState([]);

  const send = (e) => {
    e.preventDefault();
    const r = request(data, method, url, headers, body);
    // copy now: later requests change the same objects
    setRes({ status: r.status, text: r.body === null ? "" : JSON.stringify(r.body, null, 2) });
    setHistory((h) => [{ method, url, headers, body, status: r.status, key: Date.now() }, ...h].slice(0, 20));
    if (r.body?.token) setHeaders((h) => `${h.replace(/^authorization:.*$/gim, "").trim()}\nAuthorization: Bearer ${r.body.token}`);
  };

  return (
    <div className="tool">
      <div className="tool-side">
        <div className="ide-label">Endpoints</div>
        {DOCS.map(([m, path, note]) => (
          <button type="button" key={m + path} title={note} onClick={() => { setMethod(m); setUrl(base + path); setBody(""); }}>
            <b>{m}</b> {path}
            <small>{note}</small>
          </button>
        ))}
        {history.length > 0 && <div className="ide-label">History</div>}
        {history.map((h) => (
          <button type="button" key={h.key} onClick={() => { setMethod(h.method); setUrl(h.url); setHeaders(h.headers); setBody(h.body); }}>
            <b>{h.method}</b> {h.url.replace(base, "")} <em>{h.status}</em>
          </button>
        ))}
      </div>
      <div className="tool-main">
        <form className="tool-bar" onSubmit={send}>
          <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Method">
            {["GET", "POST", "PATCH", "DELETE"].map((m) => <option key={m}>{m}</option>)}
          </select>
          <input value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL" spellCheck="false" />
          <button type="submit">Send</button>
        </form>
        <label>Headers<textarea rows={3} value={headers} onChange={(e) => setHeaders(e.target.value)} spellCheck="false" /></label>
        <label>Body (JSON)<textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} spellCheck="false" /></label>
        <div className="tool-result">
          {res ? (
            <>
              <b className={res.status < 300 ? "is-ok" : "is-err"}>Status {res.status}</b>
              <pre>{res.text || "(empty)"}</pre>
            </>
          ) : (
            <p>Press Send to see the response.</p>
          )}
        </div>
      </div>
    </div>
  );
}

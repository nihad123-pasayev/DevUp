import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Page from "../Page";
import { when } from "../useRpc";
import { callAdmin } from "../actions";

export default function Certificates() {
  const [state, setState] = useState({ rows: [], error: "", loading: true });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(
    () =>
      callAdmin({ action: "certificates" }).then(({ data, error }) =>
        setState({ rows: data?.rows ?? [], error: error ?? "", loading: false }),
      ),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function act(action, c, question, done) {
    if (!window.confirm(question)) return;
    setBusy(c.code);
    setNote("");
    const { error } = await callAdmin({ action, code: c.code });
    setBusy("");
    setNote(error ?? done);
    if (!error) load();
  }

  return (
    <Page title="Certificates" text={state.loading ? "" : `${state.rows.length} issued`} state={state}>
      {note && <p role="status">{note}</p>}
      <div className="ad-card ad-scroll ad-flush">
        <table>
          <thead>
            <tr>
              <th>Certificate</th>
              <th>Name on it</th>
              <th>Code</th>
              <th>Issued</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((c) => (
              <tr key={c.code}>
                <td>
                  {c.roadmap?.title} {c.revoked_at && <span className="ad-badge bad">Revoked</span>}
                </td>
                <td>
                  <Link to={`/users/${c.user_id}`}>{c.recipient_name || "No name"}</Link>
                </td>
                <td>{c.code}</td>
                <td>{when(c.issued_at)}</td>
                <td>
                  <div className="ad-tools">
                    {c.revoked_at ? (
                      <button type="button" disabled={busy === c.code} onClick={() => act("restore", c, "Make this certificate valid again?", "Restored.")}>
                        Restore
                      </button>
                    ) : (
                      <>
                        <button type="button" disabled={busy === c.code} onClick={() => act("resend", c, "Send the certificate email again?", "Email sent.")}>
                          Resend email
                        </button>
                        <button type="button" className="ad-danger" disabled={busy === c.code} onClick={() => act("revoke", c, "Revoke it? The verify page will show it as revoked.", "Revoked.")}>
                          Revoke
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!state.rows.length && !state.error && <p className="ad-empty">No certificates yet.</p>}
      </div>
    </Page>
  );
}

import { useEffect, useState } from "react";
import Page from "../Page";
import { when } from "../useRpc";
import { supabase } from "../../supabaseclient";

const GMAIL = "https://mail.google.com/mail/u/?authuser=devup.support.az@gmail.com";

export default function Support() {
  const [state, setState] = useState({ mails: [], error: "", loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let off = false;
    supabase.functions.invoke("admin-read-mail", { body: {} }).then(async ({ data, error }) => {
      const body = error ? await error.context?.json?.().catch(() => null) : null;
      if (off) return;
      setState({ mails: data?.mails ?? [], error: error ? (body?.error ?? body?.message ?? error.message) : "", loading: false });
    });
    return () => {
      off = true;
    };
  }, [tick]);

  return (
    <Page title="Support mail" text="The 20 newest letters. Reading here does not mark them as read." state={state}>
      <div className="ad-tools">
        <button
          type="button"
          onClick={() => {
            setState((s) => ({ ...s, loading: true }));
            setTick(tick + 1);
          }}
        >
          Refresh
        </button>
        <a className="ad-mute" href={GMAIL} target="_blank" rel="noreferrer">
          Open in Gmail to reply
        </a>
      </div>
      {state.mails.length > 0 && (
        <div className="ad-card">
          {state.mails.map((m) => (
            <details className="ad-mail" key={m.id}>
              <summary>
                <span>
                  <b>{m.from}</b> {m.unread && <span className="ad-badge good">Unread</span>}
                  <small>{m.subject}</small>
                </span>
                <small>{when(m.date)}</small>
              </summary>
              <small>{m.address}</small>
              <p className="ad-pre">{m.text || "No text in this letter."}</p>
            </details>
          ))}
        </div>
      )}
      {!state.mails.length && !state.error && <p className="ad-mute">The inbox is empty.</p>}
    </Page>
  );
}

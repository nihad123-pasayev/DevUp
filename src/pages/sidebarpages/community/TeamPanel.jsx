import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "/src/supabaseclient.js";
import { useT } from "../../../i18n/useT";
import "./Team.css";

async function fetchTeam(postId) {
  const [team, apps] = await Promise.all([
    supabase
      .from("team_posts")
      .select("owner_role, closed, conversation_id, team_roles(role, spots, filled)")
      .eq("post_id", postId)
      .maybeSingle(),
    supabase.rpc("team_applicants", { p_post: postId }),
  ]);
  return { team: team.data, apps: apps.data || [], failed: !!(team.error || apps.error) };
}

export default function TeamPanel({ postId, userId, isOwner }) {
  const { t } = useT();
  const [data, setData] = useState(null);
  const [role, setRole] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setData(await fetchTeam(postId)), [postId]);

  useEffect(() => {
    let cancelled = false;
    fetchTeam(postId).then((next) => {
      if (!cancelled) setData(next);
    });
    return () => {
      cancelled = true;
    };
  }, [postId, userId]);

  async function run(name, args) {
    if (busy) return;
    setBusy(true);
    setError("");
    const { error: failed } = await supabase.rpc(name, args);
    if (failed) {
      setError(failed.code === "P0001" ? failed.message : "Something went wrong. Try again.");
    }
    await load();
    setBusy(false);
  }

  if (!data) return <div className="tm-panel" aria-busy="true" />;
  const { team, apps, failed } = data;
  if (!team) {
    return failed ? (
      <p className="community-error" role="alert">
        {t("Something went wrong. Try again.")}
      </p>
    ) : null;
  }

  const open = team.team_roles.filter((r) => r.filled < r.spots);
  const mine = isOwner ? null : apps.find((a) => a.user_id === userId);
  const member = isOwner || mine?.status === "accepted";
  const chosen = open.some((r) => r.role === role) ? role : open[0]?.role || "";

  return (
    <section className="tm-panel">
      <div className="tm-head">
        <h2>{t("Team")}</h2>
        <span className={"tm-state" + (team.closed ? " is-closed" : "")}>
          {team.closed ? t("Closed") : t("Open")}
        </span>
      </div>

      <ul className="tm-list">
        <li>
          <span>{t(team.owner_role)}</span>
          <span className="tm-muted">{t("Team owner")}</span>
        </li>
        {team.team_roles.map((r) => (
          <li key={r.role}>
            <span>{t(r.role)}</span>
            <span className={r.filled < r.spots ? "tm-free" : "tm-muted"}>
              {r.filled < r.spots
                ? t("{n} of {total} filled", { n: r.filled, total: r.spots })
                : t("Filled")}
            </span>
          </li>
        ))}
      </ul>

      {member && team.conversation_id && (
        <Link className="community-primary tm-chat" to={"/messages?c=" + team.conversation_id}>
          {t("Open team chat")}
        </Link>
      )}

      {!isOwner && !mine && !team.closed && open.length > 0 && userId && (
        <form
          className="community-form tm-apply"
          onSubmit={(e) => {
            e.preventDefault();
            run("apply_to_team", { p_post: postId, p_role: chosen, p_note: note });
          }}
        >
          <label htmlFor="team-role">{t("Apply as")}</label>
          <select id="team-role" value={chosen} onChange={(e) => setRole(e.target.value)}>
            {open.map((r) => (
              <option key={r.role} value={r.role}>
                {t(r.role)}
              </option>
            ))}
          </select>
          <label htmlFor="team-note">{t("Short note (optional)")}</label>
          <textarea
            id="team-note"
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("What can you do? How much time do you have?")}
          />
          <button type="submit" className="community-primary" disabled={busy}>
            {busy ? t("Sending…") : t("Apply")}
          </button>
        </form>
      )}

      {mine && (
        <div className="tm-mine">
          <p>
            {mine.status === "pending"
              ? t("Your application is waiting for an answer.")
              : mine.status === "accepted"
                ? t("You are in this team.")
                : t("Your application was not accepted.")}{" "}
            <span className="tm-muted">{t(mine.role)}</span>
          </p>
          {mine.status === "pending" && (
            <button
              type="button"
              className="community-link-btn is-danger"
              disabled={busy}
              onClick={() => run("cancel_team_application", { p_post: postId })}
            >
              {t("Withdraw application")}
            </button>
          )}
        </div>
      )}

      {isOwner && (
        <>
          <h3>
            {t("Applications")} ({apps.length})
          </h3>
          {apps.length === 0 && <p className="tm-muted">{t("No applications yet.")}</p>}
          {apps.map((a) => (
            <div key={a.id} className="tm-app">
              <div className="tm-app-main">
                <strong>
                  {a.username ? <Link to={"/u/" + a.username}>{a.name}</Link> : a.name}
                </strong>
                <span className="tm-muted">
                  {t(a.role)} · {t("{n} units completed", { n: a.units })}
                </span>
                {a.note && <p>{a.note}</p>}
              </div>
              {a.status === "pending" ? (
                <div className="tm-app-actions">
                  <button
                    type="button"
                    className="community-primary"
                    disabled={busy || team.closed || !open.some((r) => r.role === a.role)}
                    onClick={() => run("decide_team_application", { p_app: a.id, p_accept: true })}
                  >
                    {t("Accept")}
                  </button>
                  <button
                    type="button"
                    className="community-secondary"
                    disabled={busy}
                    onClick={() => run("decide_team_application", { p_app: a.id, p_accept: false })}
                  >
                    {t("Decline")}
                  </button>
                </div>
              ) : (
                <span className="tm-muted">{a.status === "accepted" ? t("Accepted") : t("Declined")}</span>
              )}
            </div>
          ))}
          {(open.length > 0 || !team.closed) && (
            <button
              type="button"
              className="community-link-btn"
              disabled={busy}
              onClick={() => run("set_team_closed", { p_post: postId, p_closed: !team.closed })}
            >
              {team.closed ? t("Reopen applications") : t("Close applications")}
            </button>
          )}
        </>
      )}

      {error && (
        <p className="community-error" role="alert">
          {t(error)}
        </p>
      )}
    </section>
  );
}

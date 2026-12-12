import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../supabaseclient";

// The learner's mailbox. Reloads every 30 seconds so new manager tasks arrive while working.
export function useMailbox(onNew) {
  const [mails, setMails] = useState(null);
  const [error, setError] = useState("");
  const known = useRef(null);
  const notify = useRef(onNew);

  useEffect(() => {
    notify.current = onNew;
  }, [onNew]);

  const reload = useCallback(
    () =>
      supabase.rpc("sim_mailbox").then(({ data, error: e }) => {
        if (e) return setError("Could not load your mail.");
        setError("");
        setMails(data);
        const inbox = data.filter((m) => m.folder === "inbox");
        const fresh = inbox.filter((m) => !m.is_read && (!known.current || !known.current.has(m.id)));
        if (fresh.length) notify.current(fresh[0]);
        known.current = new Set(data.map((m) => m.id));
      }),
    [],
  );

  useEffect(() => {
    reload();
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [reload]);

  const act = useCallback(
    async (id, action) => {
      await supabase.rpc("sim_mail_action", { p_id: id, p_action: action });
      await reload();
    },
    [reload],
  );

  return { mails, error, reload, act };
}

export const LEVELS = { 1: "Easy", 2: "Medium", 3: "Hard" };
export const CATEGORIES = { bug: "Bug fix", feature: "New feature", incident: "Incident" };

export function dueLabel(mail, now) {
  if (mail.solved_at) return "Solved";
  const due = new Date(mail.due_at);
  const day = due.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return due.getTime() < now ? `Overdue (${day})` : `Due ${day}`;
}

export function mailTime(iso) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

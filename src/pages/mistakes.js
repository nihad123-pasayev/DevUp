import { supabase } from "../supabaseclient.js";

// stable key of a question (independent of option order)
export function mistakeKey(raw) {
  const s = String(raw);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return "q" + (h >>> 0).toString(36);
}

export function plainText(text) {
  const s = String(text)
    .replace(/\\n/g, "\n")
    .replace(/```[a-zA-Z]*\s*([\s\S]*?)```/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > 140 ? s.slice(0, 139) + "…" : s;
}

/* After a quiz: wrong answers go to My Mistakes, ones answered right are cleared.
   results: [{ key, q, options, answer, picked, why, ok }] */
export async function recordMistakes(results, { unit, link }) {
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user;
  if (!user) return;
  const wrong = results.filter((r) => !r.ok && r.picked != null);
  if (wrong.length) {
    const rows = wrong.map((r) => ({
      user_id: user.id,
      item_type: "mistake",
      item_id: r.key,
      title: plainText(r.q),
      description: "Correct answer: " + r.options[r.answer],
      link,
      status: "todo",
      payload: { q: r.q, options: r.options, answer: r.answer, why: r.why, picked: r.picked, unit },
    }));
    const { error } = await supabase
      .from("saved_items")
      .upsert(rows, { onConflict: "user_id,item_type,item_id" });
    if (error) console.error("recordMistakes:", error.code, error.message);
  }
  const right = results.filter((r) => r.ok).map((r) => r.key);
  if (right.length) {
    await supabase
      .from("saved_items")
      .update({ status: "done" })
      .eq("item_type", "mistake")
      .in("item_id", right);
  }
}

/* A lab step: a failed check goes to My Mistakes, passing the step clears it. */
export async function recordLabMistake({ lessonId, unit, link, step, problems }) {
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user;
  if (!user) return;
  const key = mistakeKey("lab|" + lessonId + "|" + step);
  if (!problems.length) {
    await supabase
      .from("saved_items")
      .update({ status: "done" })
      .eq("item_type", "mistake")
      .eq("item_id", key);
    return;
  }
  const { error } = await supabase.from("saved_items").upsert(
    {
      user_id: user.id,
      item_type: "mistake",
      item_id: key,
      title: plainText(step),
      description: plainText(problems[0]),
      link,
      status: "todo",
      payload: { kind: "lab", step, problems, unit },
    },
    { onConflict: "user_id,item_type,item_id" },
  );
  if (error) console.error("recordLabMistake:", error.code, error.message);
}

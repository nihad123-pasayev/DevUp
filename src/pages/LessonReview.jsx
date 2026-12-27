import "./LessonReview.css";
import { useEffect, useState } from "react";
import { supabase } from "../supabaseclient.js";

// Card text may hold fenced code blocks and `inline code`
function rich(text) {
  return String(text)
    .split(/```[\w+#.-]*\n?/)
    .map((part, i) =>
      i % 2 ? (
        <pre key={i}>
          <code>{part.trimEnd()}</code>
        </pre>
      ) : (
        part.split("`").map((bit, j) => (j % 2 ? <code key={`${i}-${j}`}>{bit}</code> : bit.trim() ? bit : null))
      )
    );
}

// Flashcards of the nearest earlier lesson, offered until the user has reviewed them
export default function LessonReview({ earlier }) {
  const [deck, setDeck] = useState(null); // { id, title, cards }
  const [queue, setQueue] = useState(null); // null = the invite is shown
  const [shown, setShown] = useState(false);
  const [closed, setClosed] = useState(false);
  const ids = earlier.map((l) => String(l.id)).join(",");

  useEffect(() => {
    let off = false;
    async function load() {
      const list = ids.split(",").filter(Boolean);
      if (!list.length) return;
      const { data: rows } = await supabase
        .from("lesson_cards")
        .select("lesson_id")
        .in("lesson_id", list);
      const has = new Set((rows || []).map((r) => String(r.lesson_id)));
      const prev = [...list].reverse().find((x) => has.has(x));
      if (!prev || off) return;
      const { data: done, error } = await supabase
        .from("lesson_reviews")
        .select("lesson_id")
        .eq("lesson_id", prev);
      if (error || done.length || off) return;
      const [{ data: lesson }, { data: found }] = await Promise.all([
        supabase.from("lessons").select("title").eq("id", prev).maybeSingle(),
        supabase.from("lesson_cards").select("cards").eq("lesson_id", prev).maybeSingle(),
      ]);
      if (!off && found) setDeck({ id: prev, title: lesson?.title || "", cards: found.cards });
    }
    load();
    return () => {
      off = true;
    };
  }, [ids]);

  if (!deck || closed) return null;

  const card = queue?.[0];
  const total = deck.cards.length;

  async function answer(knew) {
    const rest = queue.slice(1);
    const nextQueue = knew ? rest : [...rest, queue[0]];
    setShown(false);
    setQueue(nextQueue);
    if (!nextQueue.length) {
      const { error } = await supabase.from("lesson_reviews").insert({ lesson_id: deck.id });
      if (error) console.error("Could not save the review", error.message);
    }
  }

  return (
    <div className="lr-back">
      <div className="lr-box" role="dialog" aria-modal="true" aria-label="Review">
        <button type="button" className="lr-x" onClick={() => setClosed(true)} aria-label="Close">
          ×
        </button>
        {!queue && (
          <>
            <h2>Review before you start</h2>
            <p>
              You have not reviewed <b>{deck.title}</b> yet. {total} short cards.
            </p>
            <button type="button" className="lr-btn is-primary" onClick={() => setQueue(deck.cards)}>
              Review
            </button>
          </>
        )}
        {card && (
          <>
            <p className="lr-count">
              {total - queue.length} of {total} done
            </p>
            <div className="lr-scene">
              <div key={card.q} className={shown ? "lr-card is-flipped" : "lr-card"}>
                <div className="lr-face" inert={shown}>
                  <div className="lr-q">{rich(card.q)}</div>
                  <button type="button" className="lr-btn is-primary" onClick={() => setShown(true)}>
                    Show answer
                  </button>
                </div>
                <div className="lr-face lr-face-back" inert={!shown}>
                  <div className="lr-answer">
                    <strong>{rich(card.a)}</strong>
                    {card.why && <p>{rich(card.why)}</p>}
                  </div>
                  <div className="lr-row">
                    <button type="button" className="lr-btn" onClick={() => answer(false)}>
                      Show again
                    </button>
                    <button type="button" className="lr-btn is-primary" onClick={() => answer(true)}>
                      I knew it
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
        {queue && !card && (
          <>
            <h2>Review done</h2>
            <p>You went through all {total} cards.</p>
            <button type="button" className="lr-btn is-primary" onClick={() => setClosed(true)}>
              Start the lesson
            </button>
          </>
        )}
      </div>
    </div>
  );
}

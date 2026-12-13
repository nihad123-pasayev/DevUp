import { useState } from "react";
import { useT } from "../../../i18n/useT";

const COUNT = 48;
const COLORS = 6;
const fresh = () => Array.from({ length: COUNT }, (_, i) => ({ color: (i * 5 + Math.floor(Math.random() * COLORS)) % COLORS, popped: false }));

export default function BubbleGame() {
  const { t } = useT();
  const [bubbles, setBubbles] = useState(fresh);
  const [score, setScore] = useState(0);

  function pop(i) {
    if (bubbles[i].popped) return;
    const next = bubbles.map((b, n) => (n === i ? { ...b, popped: true } : b));
    setScore(score + 1);
    // all popped: a new sheet appears
    setBubbles(next.every((b) => b.popped) ? fresh() : next);
  }

  return (
    <div className="br-game">
      <div className="br-game-bar">
        <span>{t("Popped")}: <strong>{score}</strong></span>
        <button type="button" onClick={() => setBubbles(fresh())}>{t("New bubbles")}</button>
      </div>
      <div className="br-bubbles">
        {bubbles.map((b, i) => (
          <button
            key={i}
            type="button"
            className={"br-bubble c" + b.color + (b.popped ? " is-popped" : "")}
            aria-label={t("Bubble") + " " + (i + 1)}
            aria-pressed={b.popped}
            onPointerDown={() => pop(i)}
            onPointerEnter={(e) => e.buttons === 1 && pop(i)}
            onClick={() => pop(i)}
          />
        ))}
      </div>
      <p className="br-hint">{t("Tap or drag over the bubbles.")}</p>
    </div>
  );
}

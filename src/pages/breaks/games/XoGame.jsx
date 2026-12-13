import { useEffect, useState } from "react";
import { useT } from "../../../i18n/useT";
import { botMove, winner } from "./xo.js";

const EMPTY = Array(9).fill("");

export default function XoGame() {
  const { t } = useT();
  const [board, setBoard] = useState(EMPTY);
  const [wins, setWins] = useState({ you: 0, robot: 0 });
  const result = winner(board);
  const turnO = !result && board.filter(Boolean).length % 2 === 1;

  function place(next) {
    setBoard(next);
    const end = winner(next);
    if (end === "X") setWins((w) => ({ ...w, you: w.you + 1 }));
    if (end === "O") setWins((w) => ({ ...w, robot: w.robot + 1 }));
  }

  useEffect(() => {
    if (!turnO) return undefined;
    const id = setTimeout(() => {
      const cell = botMove(board);
      place(board.map((v, i) => (i === cell ? "O" : v)));
    }, 450);
    return () => clearTimeout(id);
  }, [turnO, board]);

  const message = result === "X" ? t("You win!") : result === "O" ? t("The robot wins.") : result ? t("Draw.") : turnO ? t("Robot is thinking…") : t("Your turn (X).");

  return (
    <div className="br-game">
      <div className="br-game-bar">
        <span>{t("You")} <strong>{wins.you}</strong> : <strong>{wins.robot}</strong> {t("Robot")}</span>
        <button type="button" onClick={() => setBoard(EMPTY)}>{t("New game")}</button>
      </div>
      <div className="br-xo">
        {board.map((v, i) => (
          <button
            key={i}
            type="button"
            className={v === "O" ? "is-o" : ""}
            aria-label={t("Cell") + " " + (i + 1) + (v ? " " + v : "")}
            disabled={!!v || turnO || !!result}
            onClick={() => place(board.map((c, n) => (n === i ? "X" : c)))}
          >
            {v}
          </button>
        ))}
      </div>
      <p className="br-hint" aria-live="polite">{message}</p>
    </div>
  );
}

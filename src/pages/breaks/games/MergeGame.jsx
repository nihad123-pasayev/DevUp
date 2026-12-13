import { useState } from "react";
import { useT } from "../../../i18n/useT";
import { addTile, move, newBoard, stuck } from "./merge.js";
import { useArrows } from "./useArrows.js";

export default function MergeGame() {
  const { t } = useT();
  const [game, setGame] = useState(() => ({ board: newBoard(), score: 0 }));

  const swipe = useArrows((dir) => {
    setGame((g) => {
      const r = move(g.board, dir);
      return r.moved ? { board: addTile(r.board), score: g.score + r.gained } : g;
    });
  });
  const over = stuck(game.board);

  return (
    <div className="br-game">
      <div className="br-game-bar">
        <span>{t("Score")}: <strong>{game.score}</strong></span>
        <button type="button" onClick={() => setGame({ board: newBoard(), score: 0 })}>{t("New game")}</button>
      </div>
      <div className="br-merge" {...swipe}>
        {game.board.map((v, i) => (
          <div key={i} className="br-tile" data-v={Math.min(v, 2048)}>
            {v || ""}
          </div>
        ))}
      </div>
      <p className="br-hint" aria-live="polite">{over ? t("No moves left.") : t("Use the arrow keys or swipe.")}</p>
    </div>
  );
}

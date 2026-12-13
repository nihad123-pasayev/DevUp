import { useEffect, useState } from "react";
import { useT } from "../../../i18n/useT";
import { useArrows } from "./useArrows.js";

const N = 15;
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const BACK = { up: "down", down: "up", left: "right", right: "left" };

function freeCell(snake) {
  const free = [];
  for (let i = 0; i < N * N; i++) if (!snake.includes(i)) free.push(i);
  return free[Math.floor(Math.random() * free.length)] ?? -1;
}

function start() {
  const snake = [112, 111, 110];
  return { snake, food: freeCell(snake), dir: "right", next: "right", running: false, dead: false };
}

function advance(g) {
  if (!g.running || g.dead) return g;
  const head = g.snake[0];
  const x = (head % N) + STEP[g.next][0];
  const y = Math.floor(head / N) + STEP[g.next][1];
  const cell = y * N + x;
  const ate = cell === g.food;
  const body = ate ? g.snake : g.snake.slice(0, -1);
  if (x < 0 || y < 0 || x >= N || y >= N || body.includes(cell)) return { ...g, dead: true, running: false };
  const snake = [cell, ...body];
  return { ...g, snake, dir: g.next, food: ate ? freeCell(snake) : g.food };
}

export default function SnakeGame() {
  const { t } = useT();
  const [game, setGame] = useState(start);

  useEffect(() => {
    if (!game.running) return undefined;
    const id = setInterval(() => setGame(advance), 160);
    return () => clearInterval(id);
  }, [game.running]);

  const swipe = useArrows((dir) => {
    setGame((g) => {
      if (g.dead || BACK[g.dir] === dir) return g;
      return { ...g, next: dir, running: true };
    });
  });

  return (
    <div className="br-game">
      <div className="br-game-bar">
        <span>{t("Score")}: <strong>{game.snake.length - 3}</strong></span>
        <button type="button" onClick={() => setGame(start())}>{t("New game")}</button>
      </div>
      <div className="br-snake" {...swipe}>
        {Array.from({ length: N * N }, (_, i) => (
          <div
            key={i}
            className={
              i === game.snake[0] ? "is-head" : game.snake.includes(i) ? "is-body" : i === game.food ? "is-food" : ""
            }
          />
        ))}
      </div>
      <p className="br-hint" aria-live="polite">{game.dead ? t("Game over.") : t("Use the arrow keys or swipe.")}</p>
    </div>
  );
}

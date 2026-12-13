const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

// "X", "O", "draw" or "" while the game goes on
export function winner(board) {
  const line = LINES.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  if (line) return board[line[0]];
  return board.every(Boolean) ? "draw" : "";
}

// Wins when it can, usually blocks, otherwise centre or a random cell,
// so the player has a fair chance.
export function botMove(board, random = Math.random) {
  const free = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  const finishes = (mark) => free.find((i) => winner(board.map((v, n) => (n === i ? mark : v))) === mark);
  const win = finishes("O");
  if (win !== undefined) return win;
  const block = finishes("X");
  if (block !== undefined && random() < 0.8) return block;
  if (!board[4] && random() < 0.7) return 4;
  return free[Math.floor(random() * free.length)];
}

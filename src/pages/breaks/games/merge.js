// Board logic of the number-merging game (4 x 4, row by row).
export const SIZE = 4;

function slideLine(line) {
  const values = line.filter(Boolean);
  const out = [];
  let gained = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] === values[i + 1]) {
      out.push(values[i] * 2);
      gained += values[i] * 2;
      i++;
    } else out.push(values[i]);
  }
  while (out.length < SIZE) out.push(0);
  return { out, gained };
}

// index of cell `i` of line `n` when moving in `dir`
function at(dir, n, i) {
  if (dir === "left") return n * SIZE + i;
  if (dir === "right") return n * SIZE + (SIZE - 1 - i);
  if (dir === "up") return i * SIZE + n;
  return (SIZE - 1 - i) * SIZE + n;
}

export function move(board, dir) {
  const next = board.slice();
  let gained = 0;
  for (let n = 0; n < SIZE; n++) {
    const line = Array.from({ length: SIZE }, (_, i) => board[at(dir, n, i)]);
    const slid = slideLine(line);
    gained += slid.gained;
    slid.out.forEach((v, i) => {
      next[at(dir, n, i)] = v;
    });
  }
  return { board: next, gained, moved: next.some((v, i) => v !== board[i]) };
}

export function addTile(board, random = Math.random) {
  const free = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (!free.length) return board;
  const next = board.slice();
  next[free[Math.floor(random() * free.length)]] = random() < 0.9 ? 2 : 4;
  return next;
}

export const newBoard = () => addTile(addTile(Array(SIZE * SIZE).fill(0)));

export const stuck = (board) => ["left", "right", "up", "down"].every((d) => !move(board, d).moved);

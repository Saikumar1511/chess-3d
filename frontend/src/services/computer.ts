import { Chess, type Move } from "chess.js";

export type Difficulty = "Easy" | "Medium" | "Hard";
export type Computer = { difficulty: Difficulty; color: "w" | "b" };
const value = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function evaluate(board: Chess) {
  let score = 0;
  board.board().forEach((rank, r) => rank.forEach((piece, c) => {
    if (!piece) return;
    const center = 7 - Math.abs(r - 3.5) - Math.abs(c - 3.5);
    const advance = piece.color === "w" ? 6 - r : r - 1;
    const bonus = piece.type === "p" ? advance * 6 + center * 3 :
      piece.type === "n" || piece.type === "b" ? center * 7 : 0;
    score += (piece.color === board.turn() ? 1 : -1) * (value[piece.type] + bonus);
  }));
  return score;
}

function priority(move: Move) {
  return (move.captured ? value[move.captured] : 0) + (move.promotion ? value[move.promotion] : 0)
    + (move.san.includes("#") ? 100000 : move.san.includes("+") ? 60 : 0);
}

// Iterative deepening retains a complete answer when the time budget runs out.
export function chooseMove(line: string[], difficulty: Difficulty): string | null {
  const board = new Chess();
  for (const uci of line) board.move(uci);
  if (board.isGameOver()) return null;
  const moves = board.moves({ verbose: true }).sort((a,b) => priority(b) - priority(a));
  if (difficulty === "Easy") return moves[Math.floor(Math.random() * moves.length)].lan;
  const hard = difficulty === "Hard";
  const deadline = performance.now() + (hard ? 1400 : 450);
  const timeout = Symbol();
  function search(depth: number, alpha: number, beta: number): number {
    if (performance.now() > deadline) throw timeout;
    if (board.isCheckmate()) return -100000 - depth;
    if (board.isDraw()) return 0;
    if (!depth) return evaluate(board);
    const replies = board.moves({ verbose: true }).sort((a,b) => priority(b) - priority(a));
    for (const move of replies) {
      board.move(move);
      alpha = Math.max(alpha, -search(depth - 1, -beta, -alpha));
      board.undo();
      if (alpha >= beta) break;
    }
    return alpha;
  }
  let best = moves[0];
  try {
    for (let depth = 1; depth <= (hard ? 3 : 1); depth++) {
      let candidate = best;
      let score = -Infinity;
      for (const move of moves) {
        board.move(move);
        const rating = -search(depth - 1, -Infinity, -score);
        board.undo();
        if (rating > score) { score = rating; candidate = move; }
      }
      best = candidate;
      if (score >= 100000) break;
    }
  } catch (cause) {
    if (cause !== timeout) throw cause;
  }
  return best.lan;
}

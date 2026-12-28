import type { Chess, Square } from "chess.js";

// Chesslib may report the square crossed by a double pawn push even when
// chess.js omits it because no legal en passant capture exists.
export function expectedPosition(chess: Chess, lastMove?: string) {
  const fen = chess.fen();
  const [board, turn, rights, ep, half, full] = fen.split(" ");
  const square = lastMove?.slice(2, 4);
  let alternate = fen;
  if (ep === "-" && lastMove && square && lastMove[0] === lastMove[2] &&
      Math.abs(Number(lastMove[1]) - Number(lastMove[3])) === 2 &&
      chess.get(square as Square)?.type === "p") {
    const crossed = lastMove[0] + (turn === "b" ? "3" : "6");
    alternate = [board, turn, rights, crossed, half, full].join(" ");
  }
  return { fen, alternate, color: turn === "w" ? "WHITE" : "BLACK" };
}

export function matchesPosition(
  expected: ReturnType<typeof expectedPosition>,
  fen: string | null,
  color: string,
) {
  const actual = fen?.trim().replace(/\s+/g, " ");
  return color === expected.color && (actual === expected.fen || actual === expected.alternate);
}

import { Chess } from "chess.js";

export type LocalGame = {
  whitePlayerName: string;
  blackPlayerName: string;
  moves: string[];
  ended?: boolean;
};

export function localResult(game: LocalGame) {
  if (game.ended) return "Ended";
  const board = new Chess();
  for (const move of game.moves) board.move(move);
  if (board.isCheckmate()) return board.turn() === "w" ? "Black wins" : "White wins";
  return board.isDraw() ? "Draw" : "";
}

export function resultLabel(result: string | null) {
  switch (result) {
    case "WHITE_RESIGNED": return "Black wins by resignation";
    case "BLACK_RESIGNED": return "White wins by resignation";
    case "WHITE_WINS": return "White wins";
    case "BLACK_WINS": return "Black wins";
    case "DRAW": return "Draw";
    case "CANCELLED": return "Invitation cancelled";
    default: return "Game over";
  }
}

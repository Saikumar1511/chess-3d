import { Chess } from "chess.js";

export type LocalGame = {
  whitePlayerName: string;
  blackPlayerName: string;
  moves: string[];
  archiveId?: string;
  owner?: string;
  computer?: import("./computer").Computer;
  ended?: boolean;
  result?: string;
  minutes?: number;
  whiteMs?: number;
  blackMs?: number;
  started?: number;
  drawOffered?: boolean;
};

export function newLocal(whitePlayerName: string, blackPlayerName: string, minutes: number): LocalGame {
  return { whitePlayerName, blackPlayerName, moves: [], minutes, started: Date.now(),
    whiteMs: minutes * 60000, blackMs: minutes * 60000 };
}

export function localClock(game: LocalGame, now: number) {
  const elapsed = Math.max(0, now - (game.started ?? now));
  const black = game.moves.length % 2 === 1;
  return {
    whiteMs: Math.max(0, (game.whiteMs ?? 0) - (black ? 0 : elapsed)),
    blackMs: Math.max(0, (game.blackMs ?? 0) - (black ? elapsed : 0)),
    started: now,
  };
}

export function localResult(game: LocalGame, now = Date.now()) {
  if (game.result) return resultLabel(game.result);
  if (game.ended) return "Ended";
  const board = new Chess();
  for (const move of game.moves) board.move(move);
  if (board.isCheckmate()) return board.turn() === "w" ? "Black wins" : "White wins";
  if (board.isDraw()) return "Draw";
  if (game.minutes) {
    const clock = localClock(game, now);
    if (!clock.whiteMs) return resultLabel("WHITE_TIMEOUT");
    if (!clock.blackMs) return resultLabel("BLACK_TIMEOUT");
  }
  return "";
}

export function resultLabel(result: string | null) {
  switch (result) {
    case "WHITE_RESIGNED": return "Black wins by resignation";
    case "BLACK_RESIGNED": return "White wins by resignation";
    case "WHITE_WINS": return "White wins";
    case "BLACK_WINS": return "Black wins";
    case "WHITE_TIMEOUT": return "Black wins on time";
    case "BLACK_TIMEOUT": return "White wins on time";
    case "AGREED_DRAW": return "Draw by agreement";
    case "DRAW": return "Draw";
    case "CANCELLED": return "Invitation cancelled";
    default: return "Game over";
  }
}

import type { ChessBoardState, ChessPiece } from "./chessTypes";

const createPiece = (
  color: "white" | "black",
  type: ChessPiece["type"],
  position: number,
): ChessPiece => ({
  id: `${color}-${type}-${position}`,
  color,
  type,
});

const createBackRow = (color: "white" | "black"): (ChessPiece | null)[] => [
  createPiece(color, "rook", 1),
  createPiece(color, "knight", 2),
  createPiece(color, "bishop", 3),
  createPiece(color, "queen", 4),
  createPiece(color, "king", 5),
  createPiece(color, "bishop", 6),
  createPiece(color, "knight", 7),
  createPiece(color, "rook", 8),
];

export const initialBoard: ChessBoardState = [
  createBackRow("black"),

  Array.from({ length: 8 }, (_, i) => createPiece("black", "pawn", i + 1)),

  Array(8).fill(null),
  Array(8).fill(null),
  Array(8).fill(null),
  Array(8).fill(null),

  Array.from({ length: 8 }, (_, i) => createPiece("white", "pawn", i + 1)),

  createBackRow("white"),
];

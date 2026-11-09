export type PieceColor = "white" | "black";

export type PieceType =
  | "king"
  | "queen"
  | "rook"
  | "bishop"
  | "knight"
  | "pawn";

export interface ChessPiece {
  id: string;
  type: PieceType;
  color: PieceColor;
}

export type ChessBoardState = (ChessPiece | null)[][];

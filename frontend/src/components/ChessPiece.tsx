import type { ChessPiece as ChessPieceType } from "../features/chess/chessTypes";

interface ChessPieceProps {
  piece: ChessPieceType;
}

const pieceSymbols: Record<string, string> = {
  "white-king": "♔",
  "white-queen": "♕",
  "white-rook": "♖",
  "white-bishop": "♗",
  "white-knight": "♘",
  "white-pawn": "♙",

  "black-king": "♚",
  "black-queen": "♛",
  "black-rook": "♜",
  "black-bishop": "♝",
  "black-knight": "♞",
  "black-pawn": "♟",
};

function ChessPiece({ piece }: ChessPieceProps) {
  const pieceKey = `${piece.color}-${piece.type}`;

  return (
    <span className={`chess-piece ${piece.color}-piece`}>
      {pieceSymbols[pieceKey]}
    </span>
  );
}

export default ChessPiece;

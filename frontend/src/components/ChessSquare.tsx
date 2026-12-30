import type { ChessPiece as ChessPieceType } from "../features/chess/chessTypes";
import ChessPiece from "./ChessPiece";

interface ChessSquareProps {
  piece: ChessPieceType | null;
  row: number;
  col: number;
  recent: boolean;
  checked: boolean;
  isSelected: boolean;
  isLegalTarget: boolean;
  isCaptureTarget: boolean;
  onClick: () => void;
}

function ChessSquare({
  piece,
  row,
  col,
  recent, checked,
  isSelected,
  isLegalTarget,
  isCaptureTarget,
  onClick,
}: ChessSquareProps) {
  const isDark = (row + col) % 2 === 1;

  return (
    <div
      className={`chess-square ${recent ? "recent" : ""} ${checked ? "in-check" : ""}
        ${isDark ? "dark-square" : "light-square"}
        ${isSelected ? "selected-square" : ""}
        ${isLegalTarget ? "legal-target" : ""}
        ${isCaptureTarget ? "capture-target" : ""}
      `}
      onClick={onClick}
    >
      {piece && <ChessPiece piece={piece} />}

      {row === 7 && (
        <span className="coordinate file-coordinate">{"abcdefgh"[col]}</span>
      )}

      {col === 0 && (
        <span className="coordinate rank-coordinate">{8 - row}</span>
      )}
    </div>
  );
}

export default ChessSquare;

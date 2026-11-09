import { useState } from "react";
import { Chess } from "chess.js";

import ChessSquare from "./ChessSquare";

import type { ChessPiece } from "../features/chess/chessTypes";

import type { Square } from "chess.js";
const STARTING_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function ChessBoard() {
  // Store the current chess position in FEN format.
  const [fen, setFen] = useState(STARTING_FEN);

  // Stores every board position, including the starting position.
  const [fenHistory, setFenHistory] = useState<string[]>([STARTING_FEN]);

  // Stores the moves in standard chess notation.
  const [moveHistory, setMoveHistory] = useState<string[]>([]);

  // Store the currently selected square.
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);

  // Store any error message.
  const [error, setError] = useState("");

  // Create a chess game from the current position.
  const chess = new Chess(fen);

  // Get all 64 squares from chess.js.
  const chessPosition = chess.board();

  // Get legal moves for the selected piece.
  const legalMoves = selectedSquare
    ? chess.moves({
        square: selectedSquare,
        verbose: true,
      })
    : [];

  // Get the destination squares.
  const legalTargets = legalMoves.map((move) => move.to);

  // Convert chess.js piece types into our application types.
  const pieceTypeMap = {
    k: "king",
    q: "queen",
    r: "rook",
    b: "bishop",
    n: "knight",
    p: "pawn",
  } as const;
  const handleUndo = () => {
    // Cannot undo when no moves have been played.
    if (fenHistory.length <= 1) {
      return;
    }

    // Remove the latest board position.
    const updatedHistory = fenHistory.slice(0, -1);

    // Restore the previous board position.
    const previousFen = updatedHistory[updatedHistory.length - 1];

    setFenHistory(updatedHistory);
    setFen(previousFen);

    // Remove the latest move from move history.
    setMoveHistory((currentMoves) => currentMoves.slice(0, -1));

    // Clear any selection and error.
    setSelectedSquare(null);
    setError("");
  };

  // Restart the game from the initial chess position.
  const handleRestart = () => {
    setFen(STARTING_FEN);
    setFenHistory([STARTING_FEN]);
    setMoveHistory([]);
    setSelectedSquare(null);
    setError("");
  };

  // Handle a square click.
  const handleSquareClick = (row: number, col: number) => {
    // Convert row and column into chess notation.
    // Example: row 7, column 4 becomes e1.
    const square = `${String.fromCharCode(97 + col)}${8 - row}` as Square;

    // Find the piece occupying the clicked square.
    const clickedPiece = chess.get(square);

    // Check whether the clicked square is a legal destination.
    const selectedMove = legalMoves.find((move) => move.to === square);

    // If the destination is legal, execute the move.
    if (selectedSquare && selectedMove) {
      // Execute the move using chess.js.
      const playedMove = chess.move({
        from: selectedSquare,
        to: square,
        promotion: "q",
      });

      // Get the updated board position.
      const updatedFen = chess.fen();

      // Update the current board.
      setFen(updatedFen);

      // Save the board position for Undo.
      setFenHistory((currentHistory) => [...currentHistory, updatedFen]);

      // Save the move in standard chess notation.
      setMoveHistory((currentMoves) => [...currentMoves, playedMove.san]);

      // Clear the selected square.
      setSelectedSquare(null);

      setError("");

      return;
    }

    // Allow selection only of the current player's pieces.
    if (clickedPiece && clickedPiece.color === chess.turn()) {
      setSelectedSquare(square);

      setError("");

      return;
    }

    // Clear selection if an invalid square is clicked.
    setSelectedSquare(null);

    setError("Invalid move. Select a legal piece or destination.");
  };

  // Display current game status.
  const gameStatus = chess.isCheckmate()
    ? `Checkmate! ${chess.turn() === "w" ? "Black" : "White"} wins.`
    : chess.isDraw()
      ? "Game drawn."
      : `${chess.turn() === "w" ? "White" : "Black"} to move${
          chess.isCheck() ? " — Check!" : ""
        }`;

  // Convert chess.js pieces into our application piece format.
  const convertPiece = (
    piece: (typeof chessPosition)[number][number],
    row: number,
    col: number,
  ): ChessPiece | null => {
    if (!piece) {
      return null;
    }

    return {
      id: `${piece.color}-${piece.type}-${row}-${col}`,
      type: pieceTypeMap[piece.type],
      color: piece.color === "w" ? "white" : "black",
    };
  };

  return (
    <div>
      <div className="game-message">
        <h3>{gameStatus}</h3>

        {error && <p>{error}</p>}
      </div>

      <div className="chess-board">
        {chessPosition.map((row, rowIndex) =>
          row.map((piece, colIndex) => {
            const square = `${String.fromCharCode(
              97 + colIndex,
            )}${8 - rowIndex}` as Square;

            const isSelected = selectedSquare === square;

            const isLegalTarget = legalTargets.includes(square);

            const matchingMove = legalMoves.find((move) => move.to === square);

            const isCaptureTarget =
              matchingMove?.isCapture() || matchingMove?.isEnPassant() || false;

            return (
              <ChessSquare
                key={square}
                piece={convertPiece(piece, rowIndex, colIndex)}
                row={rowIndex}
                col={colIndex}
                isSelected={isSelected}
                isLegalTarget={isLegalTarget}
                isCaptureTarget={isCaptureTarget}
                onClick={() => handleSquareClick(rowIndex, colIndex)}
              />
            );
          }),
        )}
      </div>
      {/* Undo button */}
      <div className="board-controls">
        <button
          type="button"
          onClick={handleUndo}
          disabled={fenHistory.length <= 1}
        >
          Undo
        </button>
      </div>

      {/* Board controls */}
      <div className="board-controls">
        <button type="button" onClick={handleRestart}>
          New Game
        </button>

        <button
          type="button"
          onClick={handleUndo}
          disabled={fenHistory.length <= 1}
        >
          Undo
        </button>
      </div>

      {/* Move history */}
      <div className="move-history">
        <h3>Move History</h3>

        {moveHistory.length === 0 ? (
          <p>No moves played yet.</p>
        ) : (
          <ol className="move-list">
            {Array.from(
              { length: Math.ceil(moveHistory.length / 2) },
              (_, moveIndex) => (
                <li key={moveIndex}>
                  <span className="move-number">{moveIndex + 1}.</span>

                  <span>{moveHistory[moveIndex * 2]}</span>

                  <span>{moveHistory[moveIndex * 2 + 1] ?? "—"}</span>
                </li>
              ),
            )}
          </ol>
        )}
      </div>
    </div>
  );
}

export default ChessBoard;

import { useState } from "react";
import { Chess } from "chess.js";

import ChessSquare from "./ChessSquare";

import type { ChessPiece } from "../features/chess/chessTypes";
import ChessPieceComponent from "./ChessPiece";

import type { Square } from "chess.js";
const STARTING_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function ChessBoard() {
  // Store the current chess position in FEN format.
  const [fen, setFen] = useState(STARTING_FEN);

  // Stores every board position, including the starting position.
  const [fenHistory, setFenHistory] = useState<string[]>([STARTING_FEN]);

  // Stores the moves in standard chess notation.
  const [moveHistory, setMoveHistory] = useState<string[]>([]);

  // Stores all pieces captured during the current game.
  const [capturedPieces, setCapturedPieces] = useState<ChessPiece[]>([]);

  // Stores captured-piece snapshots for every board position.
  const [capturedPiecesHistory, setCapturedPiecesHistory] = useState<
    ChessPiece[][]
  >([[]]);

  // Store the currently selected square.
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);

  // Store any error message.
  const [error, setError] = useState("");

  // Create a chess game from the current position.
  const chess = new Chess(fen);
  // Check whether the game has ended.
  const isGameOver = chess.isGameOver();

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

    // Restore the captured pieces from the previous position.
    const updatedCapturedHistory = capturedPiecesHistory.slice(0, -1);

    const previousCapturedPieces =
      updatedCapturedHistory[updatedCapturedHistory.length - 1] ?? [];

    setCapturedPiecesHistory(updatedCapturedHistory);
    setCapturedPieces(previousCapturedPieces);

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
    setCapturedPieces([]);
    setCapturedPiecesHistory([[]]);
  };

  // Handle a square click.
  const handleSquareClick = (row: number, col: number) => {
    // Do not allow moves after the game has ended.
    if (isGameOver) {
      setSelectedSquare(null);
      setError("Game over. Start a New Game to play again.");
      return;
    }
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

      // Check whether the move captured another piece.
      let updatedCapturedPieces = [...capturedPieces];

      if (playedMove.captured) {
        const capturedColor = playedMove.color === "w" ? "black" : "white";

        const capturedPiece: ChessPiece = {
          id: `captured-${fenHistory.length}`,
          type: pieceTypeMap[playedMove.captured],
          color: capturedColor,
        };

        updatedCapturedPieces.push(capturedPiece);
      }

      // Update the current captured pieces.
      setCapturedPieces(updatedCapturedPieces);

      // Save the captured-piece snapshot for Undo.
      setCapturedPiecesHistory((currentHistory) => [
        ...currentHistory,
        updatedCapturedPieces,
      ]);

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

  const currentPlayer = chess.turn() === "w" ? "White" : "Black";

  const winner = chess.turn() === "w" ? "Black" : "White";

  // Store the information that the status panel needs.
  let gameStatusTitle = "";
  let gameStatusMessage = "";
  let gameStatusType: "playing" | "check" | "checkmate" | "draw" = "playing";

  // Check each possible game condition.
  if (chess.isCheckmate()) {
    gameStatusTitle = "Checkmate!";
    gameStatusMessage = `${winner} wins the game.`;
    gameStatusType = "checkmate";
  } else if (chess.isStalemate()) {
    gameStatusTitle = "Draw!";
    gameStatusMessage = "The game ended in a stalemate.";
    gameStatusType = "draw";
  } else if (chess.isThreefoldRepetition()) {
    gameStatusTitle = "Draw!";
    gameStatusMessage = "Threefold repetition.";
    gameStatusType = "draw";
  } else if (chess.isInsufficientMaterial()) {
    gameStatusTitle = "Draw!";
    gameStatusMessage = "Insufficient material to checkmate.";
    gameStatusType = "draw";
  } else if (chess.isDrawByFiftyMoves()) {
    gameStatusTitle = "Draw!";
    gameStatusMessage = "The 50-move rule has been reached.";
    gameStatusType = "draw";
  } else if (chess.isDraw()) {
    gameStatusTitle = "Draw!";
    gameStatusMessage = "The game ended in a draw.";
    gameStatusType = "draw";
  } else if (chess.isCheck()) {
    gameStatusTitle = "Check!";
    gameStatusMessage = `${currentPlayer}'s king is under attack.`;
    gameStatusType = "check";
  } else {
    gameStatusTitle = `${currentPlayer} to move`;
    gameStatusMessage = "Select a piece to make your move.";
    gameStatusType = "playing";
  }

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
      {/* Game Status Panel */}
      <div
        className={`game-status-panel status-${gameStatusType}`}
        role="status"
        aria-live="polite"
      >
        <div className="status-heading">
          <span className="status-indicator"></span>

          <h3>{gameStatusTitle}</h3>
        </div>

        <p>{gameStatusMessage}</p>

        {error && <p className="game-error">{error}</p>}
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

      {/* Captured pieces */}
      <div className="captured-pieces">
        <h3>Captured Pieces</h3>

        <div className="captured-group">
          <h4>Captured by White</h4>

          <div className="captured-piece-list">
            {capturedPieces.filter((piece) => piece.color === "black")
              .length === 0 ? (
              <span>None</span>
            ) : (
              capturedPieces
                .filter((piece) => piece.color === "black")
                .map((piece) => (
                  <ChessPieceComponent key={piece.id} piece={piece} />
                ))
            )}
          </div>
        </div>

        <div className="captured-group">
          <h4>Captured by Black</h4>

          <div className="captured-piece-list">
            {capturedPieces.filter((piece) => piece.color === "white")
              .length === 0 ? (
              <span>None</span>
            ) : (
              capturedPieces
                .filter((piece) => piece.color === "white")
                .map((piece) => (
                  <ChessPieceComponent key={piece.id} piece={piece} />
                ))
            )}
          </div>
        </div>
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

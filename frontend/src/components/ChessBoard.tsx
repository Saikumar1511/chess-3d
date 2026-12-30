import { savedTheme, themes, type Theme } from "./boardThemes";
import { useAnimalAudio } from "./AnimalAudio";
import { resultLabel } from "../services/lobby";
import { lazy, Suspense, useEffectEvent, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { expectedPosition, matchesPosition } from "../services/position";

import ChessSquare from "./ChessSquare";
import GameStatus from "./GameStatus";

import type { ChessPiece } from "../features/chess/chessTypes";
import type { GameResponse, UndoAction } from "../services/gameTypes";

import {
  syncGame,
  submitMove,
  undoMove,
} from "../services/gameApi";

import ChessPieceComponent from "./ChessPiece";

import type { Square } from "chess.js";
const Board3D = lazy(() => import("./Board3D"));
let webGLAvailable: boolean | undefined;
function supports3D() {
  if (webGLAvailable === undefined) {
    const context = document.createElement("canvas").getContext("webgl2");
    webGLAvailable = Boolean(context);
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webGLAvailable;
}

const pieceTypeMap = {
  k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn",
} as const;

interface ChessBoardProps {
  game: GameResponse | null;
  playerName: string;
  computer?: import("../services/computer").Computer;
  spectator?: boolean;
  shared?: boolean;
  ended?: boolean;
  initialMoves?: string[];
  onLocalChange?: (moves: string[]) => void;
  onGameUpdated: (game: GameResponse) => void;
}

// Replay the whole line so repetition, notation and captures survive undo.
function replay(line: string[]) {
  const chess = new Chess();
  const capturedPieces: ChessPiece[] = [];
  const moveHistory = line.map((uci, index) => {
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
    if (move.captured) {
      capturedPieces.push({
        id: `capture-${index}`,
        type: pieceTypeMap[move.captured],
        color: move.color === "w" ? "black" : "white",
      });
    }
    return move.san;
  });
  return { chess, capturedPieces, moveHistory };
}

function ChessBoard({ game, playerName, computer, spectator, shared = false, ended, initialMoves, onLocalChange, onGameUpdated }: ChessBoardProps) {
  const [theme, setTheme] = useState(savedTheme);
  const { player, muted, setMuted, volume, setVolume, capturesOnly, setCapturesOnly } = useAnimalAudio();
  const [use3D, setUse3D] = useState(supports3D);
  const gameId = game?.id;
  const [line, setLine] = useState<string[]>(initialMoves ?? []);
  const previousLine = useRef<string[] | null>(game ? null : line);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [ready, setReady] = useState(!game);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const version = useRef(0);
  const saving = useRef(false);
  const [lastMoveId, setLastMoveId] = useState<number | null>(null);
  const synced = useRef<{
    gameId: number;
    cursor?: number;
    moves: string[];
    position: ReturnType<typeof expectedPosition>;
  } | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const ply = Math.min(cursor ?? line.length, line.length);
  const reviewing = ply < line.length;
  const live = useMemo(() => replay(line), [line]);
  const { moveHistory } = live;
  const { chess, capturedPieces } = useMemo(
    () => reviewing ? replay(line.slice(0, ply)) : live, [line, live, ply, reviewing]);
  const last = line[ply - 1];
  const recent = last ? [last.slice(0, 2), last.slice(2, 4)] : [];
  function navigate(next: number) {
    setCursor(next >= line.length ? null : Math.max(0, next));
    setSelectedSquare(null);
    setPromotion(null);
    setError("");
  }
  const chessPosition = chess.board();
  const legalMoves = selectedSquare
    ? chess.moves({ square: selectedSquare, verbose: true })
    : [];
  const legalTargets = legalMoves.map(move => move.to);
  const side = spectator ? null : game?.whitePlayerName === playerName ? "WHITE"
    : game?.blackPlayerName === playerName ? "BLACK" : null;
  const blackSide = computer ? computer.color === "w" : !shared && side === "BLACK";
  useEffect(() => {
    if (game && !ready) return;
    const previous = previousLine.current;
    previousLine.current = line;
    if (use3D || reviewing || !previous || line.length !== previous.length + 1 ||
        !previous.every((move, i) => move === line[i])) return;
    const move = live.chess.history({ verbose: true }).at(-1);
    if (!move) return;
    const animals = { p: "wolf", n: "horse", b: "camel", r: "elephant", q: "tiger", k: "lion" } as const;
    const dz = Number(move.to[1]) - Number(move.from[1]);
    const distance = Math.hypot(move.to.charCodeAt(0) - move.from.charCodeAt(0), dz);
    player.changeMove(move);
    void player.play(640, !!move.captured, Math.abs(dz) === 2, animals[move.piece], distance,
      move.captured ? animals[move.captured] : undefined);
  }, [game, ready, line, live, use3D, reviewing, player]);
  const isGameOver = game ? game.status === "COMPLETED" : ended || chess.isGameOver();
  const playReply = useEffectEvent((move: string) => void play(move));
  const thinking = computer && !isGameOver && computer.color === live.chess.turn();
  useEffect(() => {
    if (!thinking || !computer) return;
    const worker = new Worker(new URL("../services/computer.worker.ts", import.meta.url), { type: "module" });
    let timer: number;
    const started = performance.now();
    worker.onmessage = ({data}) => {
      if (!data) return;
      timer = window.setTimeout(() => playReply(data), Math.max(0, 950 - (performance.now() - started)));
    };
    worker.onerror = () => setError("Computer unavailable. Return to the lobby and resume to retry.");
    worker.postMessage({ line, difficulty: computer.difficulty });
    return () => {
      window.clearTimeout(timer);
      worker.terminate();
    };
  }, [thinking, line, computer]);

  const blocked = spectator || thinking || reviewing || busy || !ready || isGameOver ||
    (game !== null && (game.status !== "ACTIVE" || side !== game.currentTurn));

  useEffect(() => {
    if (gameId === undefined) return;
    const reconnect = () => {
      if (!saving.current) setRevision(value => value + 1);
    };
    const disconnected = () => {
      setReady(false);
      setSyncError("Connection lost. Reconnecting automatically...");
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnected);
    let disposed = false;
    let timer: number;
    const token = ++version.current;
    async function sync(id: number) {
      try {
        const previous = synced.current?.gameId === id ? synced.current : null;
        const { game: snapshot, reset, moves: tail } = await syncGame(id, previous?.cursor);
        if (disposed || token !== version.current) return;
        let next = previous;
        if (!previous || tail.length || (reset && previous.moves.length)) {
          const prefix = reset || !previous ? [] : previous.moves;
          const moves = prefix.concat(tail.map((move, index) => {
            if (move.plyNumber !== prefix.length + index + 1) {
              throw new Error("Move history is incomplete.");
            }
            return move.uciMove.toLowerCase();
          }));
          next = {
            gameId: id,
            cursor: tail.at(-1)?.id,
            moves,
            position: expectedPosition(replay(moves).chess, moves.at(-1)),
          };
        }
        if (!next || !matchesPosition(next.position, snapshot.currentFen, snapshot.currentTurn)) {
          synced.current = null;
          throw new Error("The board and move history differ.");
        }
        if (next !== previous) {
          synced.current = next;
          setLine(next.moves);
          setLastMoveId(next.cursor ?? null);
          setSelectedSquare(null);
          setPromotion(null);
          setError("");
        }
        onGameUpdated(snapshot);
        setReady(true);
        setSyncError("");
      } catch (cause) {
        if (disposed || token !== version.current) return;
        setReady(false);
        setSyncError(cause instanceof TypeError || cause instanceof DOMException ? "Connection lost. Reconnecting automatically..." : (cause instanceof Error ? cause.message : "Sync failed.") + " Retrying…");
      } finally {
        if (!disposed && token === version.current) {
          timer = window.setTimeout(() => void sync(id), 2000);
        }
      }
    }
    void sync(gameId);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnected);
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [gameId, revision, onGameUpdated]);

  // Keep polling while White waits, without displaying a playable board.
  if (game && (game.status === "WAITING" || !game.whitePlayerName?.trim() || !game.blackPlayerName?.trim())) {
    return syncError ? <p role="alert">{syncError}</p> : null;
  }

  async function play(uci: string | null, action: UndoAction = "REQUEST") {
    if (spectator || saving.current || !ready) return;
    setSelectedSquare(null);
    setPromotion(null);
    setError("");
    if (gameId === undefined) {
      const next = uci ? [...line, uci] : line.slice(0, computer && !thinking ? -2 : -1);
      setLine(next);
      onLocalChange?.(next);
      return;
    }
    if (!side) return;
    // Discard any poll that started before this write.
    saving.current = true;
    version.current++;
    setBusy(true);
    setReady(false);
    try {
      if (uci && game) await submitMove(gameId, side, uci, game.boardRevision);
      else if (game && lastMoveId !== null) {
        const result = await undoMove(gameId, side, action, lastMoveId, game.undoRequestId);
        // Shared boards hold both seat credentials. The server still checks each one.
        if (shared && action === "REQUEST" && result.undoRequestId) {
          const opponent = side === "WHITE" ? "BLACK" : "WHITE";
          await undoMove(gameId, opponent, "ACCEPT", lastMoveId, result.undoRequestId);
        }
      }
    } catch (cause) {
      if (cause instanceof TypeError || cause instanceof DOMException) {
        setSyncError("Connection interrupted. Checking the last move...");
      } else {
        setError(cause instanceof Error ? cause.message : "Could not save change.");
      }
    } finally {
      saving.current = false;
      setBusy(false);
      setRevision(value => value + 1);
    }
  }

  function handleSquareClick(row: number, col: number) {
    if (blocked || promotion) return;
    const square = `${String.fromCharCode(97 + col)}${8 - row}` as Square;
    const move = legalMoves.find(candidate => candidate.to === square);
    setError("");
    if (move) {
      const uci = move.from + move.to;
      if (move.promotion) setPromotion(uci);
      else void play(uci);
    } else if (chess.get(square)?.color === chess.turn()) {
      setSelectedSquare(square === selectedSquare ? null : square);
    } else {
      setSelectedSquare(null);
      setError("Select a piece or a highlighted destination.");
    }
  }

  const undoDisabled = (computer?.color === "w" && line.length < 2) || reviewing || !ready || busy || !line.length || (!!game && (!side || !lastMoveId));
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

  if (reviewing) {
    gameStatusTitle = "Reviewing move " + ply + " of " + line.length;
    gameStatusMessage = "Use Previous and Next to review, or Latest to return.";
  } else if (ended) {
    gameStatusTitle = "Game ended";
    gameStatusMessage = "You can review the final position and moves.";
  } else if (game && !ready) {
    gameStatusTitle = busy ? "Saving…" : "Syncing board…";
    gameStatusMessage = "Waiting for the server position.";
    gameStatusType = "playing";
  } else if (game?.status === "WAITING") {
    gameStatusTitle = "Waiting for Black";
    gameStatusMessage = `Share game #${game.id} with your opponent.`;
  } else if (game?.status === "COMPLETED" && !chess.isGameOver()) {
    gameStatusTitle = "Game complete";
    gameStatusMessage = resultLabel(game.gameResult);
  } else if (game?.status === "ACTIVE" && gameStatusType === "playing") {
    gameStatusMessage = shared
      ? `Shared board · ${playerName}, select a ${currentPlayer.toLowerCase()} piece.`
      : blocked
        ? `Playing as ${side ?? "spectator"}. Waiting for ${currentPlayer}.`
        : "Your turn.";
  }


  if (thinking && !reviewing) gameStatusMessage = "Computer is thinking...";
  if (spectator && !reviewing) gameStatusMessage = "Watching live. " + currentPlayer + " to move.";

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

  const mate = !reviewing && chess.isCheckmate();
  const displayRows = blackSide ? [...chessPosition].reverse() : chessPosition;
  return (
    <div className={mate ? "mate-position" : ""}>
      {/* Game Status Panel */}
      {(!isGameOver || reviewing || syncError || error) && <GameStatus
        title={gameStatusTitle}
        message={gameStatusMessage}
        type={gameStatusType}
        error={syncError || error}
      />}

      <div className="board-controls" style={{justifyContent:"center", marginBottom:12}}>
        {webGLAvailable ? (
          <button type="button" onClick={() => setUse3D(value => !value)}>
            {use3D ? "Switch to 2D" : "Switch to 3D"}
          </button>
        ) : <small>WebGL 2 unavailable. Playing in 2D.</small>}
      </div>
      <details className="board-settings">
        <summary>Board &amp; sound</summary>
        <div>
          <label>Theme <select value={theme} onChange={event => {
            const next = event.target.value as Theme;
            setTheme(next);
            try { localStorage.setItem("chess.theme", next); } catch { /* In-memory only. */ }
          }}>
            {Object.keys(themes).map(name => <option key={name}>{name}</option>)}
          </select></label>
          <label>Animal sounds <select value={muted || !volume ? "Off" : capturesOnly ? "Captures" : "All moves"}
            onChange={event => {
              const mode = event.target.value;
              setMuted(mode === "Off");
              setCapturesOnly(mode === "Captures");
              if (!volume && mode !== "Off") setVolume(.65);
            }}>
            <option>All moves</option><option>Captures</option><option>Off</option>
          </select></label>
          <label>Volume <input type="range" aria-label="Animal sound volume" min={0} max={100}
            value={Math.round(volume * 100)} onChange={event => {
              setVolume(Number(event.target.value) / 100);
              setMuted(!Number(event.target.value));
            }} /></label>
        </div>
      </details>
      {use3D ? (
        <Suspense fallback={<p>Loading 3D board…</p>}>
          <Board3D
            board={chessPosition.map((row,r) => row.map((piece,c) => convertPiece(piece,r,c)))}
            recentSquares={recent}
            selected={selectedSquare}
            targets={legalTargets}
            captures={legalMoves.filter(move => move.isCapture() || move.isEnPassant()).map(move => move.to)}
            onSquare={handleSquareClick}
            blackSide={blackSide} theme={theme} player={player} mate={mate} reviewing={reviewing}
          />
        </Suspense>
      ) : (
      <div className="chess-board" style={{ "--light": themes[theme].light, "--dark": themes[theme].dark } as React.CSSProperties}>
        {displayRows.map((row, rank) =>
          (blackSide ? [...row].reverse() : row).map((piece, file) => {
            const rowIndex = blackSide ? 7 - rank : rank;
            const colIndex = blackSide ? 7 - file : file;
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
                blackSide={blackSide}
                piece={convertPiece(piece, rowIndex, colIndex)}
                row={rowIndex}
                col={colIndex}
                recent={recent.includes(square)}
                checked={piece?.type === "k" && piece.color === chess.turn() && chess.isCheck()}
                isSelected={isSelected}
                isLegalTarget={isLegalTarget}
                isCaptureTarget={isCaptureTarget}
                onClick={() => handleSquareClick(rowIndex, colIndex)}
              />
            );
          }),
        )}
      </div>
      )}
      {promotion && (
        <div className="board-controls" role="group" aria-label="Promote pawn">
          {(["q", "r", "b", "n"] as const).map(type => (
            <button key={type} disabled={blocked} onClick={() => void play(promotion + type)}>
              Promote to {pieceTypeMap[type]}
            </button>
          ))}
          <button onClick={() => setPromotion(null)}>Cancel</button>
        </div>
      )}
      {!!line.length && <div className="board-controls history-controls">
        <button disabled={busy || !ply} onClick={() => navigate(ply - 1)}>Previous</button>
        <span>{ply} / {line.length}</span>
        <button disabled={busy || !reviewing} onClick={() => navigate(ply + 1)}>Next</button>
        {reviewing && <button onClick={() => navigate(line.length)}>Latest</button>}
      </div>}
      {!spectator && !isGameOver && !game?.offeredBy && game?.status !== "COMPLETED" && (
      <div className="board-controls">
        {game?.undoRequestedBy ? (
          game.undoRequestedBy === side ? (
            <>
              <span role="status">Waiting for undo approval.</span>
              <button disabled={undoDisabled} onClick={() => void play(null, "CANCEL")}>
                Cancel request
              </button>
            </>
          ) : (
            <>
              <span role="status">{game.undoRequestedBy === "WHITE" ? "White" : "Black"} requests undo of {moveHistory.at(-1)}.</span>
              <button disabled={undoDisabled} onClick={() => void play(null, "ACCEPT")}>
                Accept undo
              </button>
              <button disabled={undoDisabled} onClick={() => void play(null, "DECLINE")}>
                Decline
              </button>
            </>
          )
        ) : (
          <button type="button" onClick={() => void play(null)} disabled={undoDisabled}>
            {game && !shared ? "Request undo" : "Undo"}
          </button>
        )}
      </div>

      )}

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

                  {[moveIndex * 2, moveIndex * 2 + 1].map(i => moveHistory[i] &&
                    <button key={i} aria-current={ply === i + 1} onClick={() => navigate(i + 1)}>
                      {moveHistory[i]}
                    </button>)}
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

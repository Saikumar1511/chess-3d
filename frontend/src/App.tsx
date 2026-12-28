import { useEffect, useState } from "react";
import ChessBoard from "./components/ChessBoard";
import { createGame, getGame, getGames, joinGame } from "./services/gameApi";
import type { GameResponse } from "./services/gameTypes";
import "./App.css";

function App() {
  const [status, setStatus] = useState("Connecting...");
  const [application, setApplication] = useState("");

  const [whitePlayerName, setWhitePlayerName] = useState("");
  const [blackPlayerName, setBlackPlayerName] = useState("");
  const [gameId, setGameId] = useState("");

  const [games, setGames] = useState<GameResponse[]>([]);
  const [selectedGame, setSelectedGame] = useState<GameResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [currentPlayerName, setCurrentPlayerName] = useState("");

  const [shared, setShared] = useState(false);
  const activeName =
    shared && selectedGame
      ? ((selectedGame.currentTurn === "WHITE"
          ? selectedGame.whitePlayerName
          : selectedGame.blackPlayerName) ?? "")
      : currentPlayerName;

  async function resumeSharedGame() {
    const id = Number(gameId);
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !whitePlayerName.trim() ||
      !blackPlayerName.trim()
    ) {
      setError(
        "Enter the game ID and both player names to resume on this device.",
      );
      return;
    }
    setLoading(true);
    setMessage("");
    setError("");
    try {
      const saved = await getGame(id);
      if (
        !saved.blackPlayerName ||
        saved.whitePlayerName !== whitePlayerName.trim() ||
        saved.blackPlayerName !== blackPlayerName.trim()
      ) {
        setError(
          "Use the original White and Black names for a game both players have joined.",
        );
        return;
      }
      setSelectedGame(saved);
      setCurrentPlayerName(saved.whitePlayerName);
      setShared(true);
      setMessage(`Game #${saved.id} opened for both players on this device.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to resume the game.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function refreshGames() {
    try {
      const availableGames = await getGames();
      setGames(availableGames);
    } catch (err) {
      console.error("Unable to load games:", err);
    }
  }

  useEffect(() => {
    fetch("http://localhost:8080/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend returned an error");
        }
        return response.json();
      })
      .then((data) => {
        setStatus(data.status);
        setApplication(data.application);
      })
      .catch((err) => {
        console.error(err);
        setStatus("Connection failed");
      });

    void getGames()
      .then(setGames)
      .catch((err) => console.error("Unable to load games:", err));
  }, []);

  async function handleCreateGame() {
    if (!whitePlayerName.trim()) {
      setError("Enter the White player's name.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const game = await createGame(whitePlayerName.trim());

      setSelectedGame(game);
      setShared(false);
      setCurrentPlayerName(game.whitePlayerName);
      setGameId(String(game.id));
      setMessage(`Game #${game.id} created successfully.`);
      await refreshGames();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create game.");
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinGame(id?: number) {
    const parsedGameId = id ?? Number(gameId);

    if (!Number.isInteger(parsedGameId) || parsedGameId <= 0) {
      setError("Enter a valid Game ID.");
      return;
    }

    if (!blackPlayerName.trim()) {
      setError("Enter the Black player's name.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const game = await joinGame(parsedGameId, blackPlayerName.trim());

      setSelectedGame(game);
      // Only a tab that already holds White can become shared by joining.
      const sameTab =
        selectedGame?.id === game.id &&
        selectedGame.status === "WAITING" &&
        currentPlayerName === game.whitePlayerName;
      setShared(sameTab);
      setCurrentPlayerName(game.blackPlayerName ?? blackPlayerName.trim());
      setGameId(String(game.id));
      setMessage(`Successfully joined game #${game.id}.`);
      await refreshGames();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to join game.");
    } finally {
      setLoading(false);
    }
  }

  function switchToLocalGame() {
    setShared(false);
    setSelectedGame(null);
    setCurrentPlayerName("");
    setMessage("Switched to local chess mode.");
    setError("");
  }

  return (
    <main className="game-container">
      <header className="game-header">
        <div>
          <h1>ANIMAL CHESS</h1>
          <p className="subtitle">A new dimension of chess</p>
        </div>

        <div className="backend-status">
          <span
            className={status === "UP" ? "status-online" : "status-offline"}
          />
          Backend: {status}
        </div>
      </header>

      <section className="lobby-section">
        <h2>GAME LOBBY</h2>

        <div className="lobby-grid">
          <div className="lobby-card">
            <h3>Create a New Game</h3>
            <p>You will play as White.</p>

            <input
              type="text"
              placeholder="White player's name"
              value={whitePlayerName}
              onChange={(e) => setWhitePlayerName(e.target.value)}
            />

            <button onClick={handleCreateGame} disabled={loading}>
              {loading ? "Please wait..." : "Create Game"}
            </button>
          </div>

          <div className="lobby-card">
            <h3>Join an Existing Game</h3>
            <p>
              Join here after creating to play both sides. Join in a separate
              tab to play Black only.
            </p>

            <input
              type="number"
              placeholder="Game ID"
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
            />

            <input
              type="text"
              placeholder="Black player's name"
              value={blackPlayerName}
              onChange={(e) => setBlackPlayerName(e.target.value)}
            />

            <button onClick={() => handleJoinGame()} disabled={loading}>
              {loading ? "Please wait..." : "Join Game"}
            </button>
          </div>
        </div>

        <div className="board-controls" style={{ flexWrap: "wrap" }}>
          <button disabled={loading} onClick={resumeSharedGame}>
            Resume with both names
          </button>
        </div>
        <p>
          For an existing shared game, enter the original White name, Black name
          and game ID above.
        </p>
        {message && <p className="lobby-message">{message}</p>}
        {error && <p className="lobby-error">{error}</p>}

        {selectedGame && (
          <div className="selected-game">
            <h3>Selected Game: #{selectedGame.id}</h3>
            <p>
              White: <strong>{selectedGame.whitePlayerName}</strong>
            </p>
            <p>
              Black:{" "}
              <strong>
                {selectedGame.blackPlayerName || "Waiting for player"}
              </strong>
            </p>
            <p>Status: {selectedGame.status}</p>
            <p>Turn: {selectedGame.currentTurn}</p>
            <p className="local-warning">
              {shared
                ? "Shared board · Both players on this device"
                : "Playing as " + currentPlayerName}
            </p>
            <button disabled={loading} onClick={switchToLocalGame}>
              Switch to Local Game
            </button>
          </div>
        )}

        <div className="available-games">
          <div className="available-games-header">
            <h3>Available Games</h3>
            <button
              className="refresh-button"
              onClick={refreshGames}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {games.filter((game) => game.status === "WAITING").length === 0 ? (
            <p>No games are currently waiting for a player.</p>
          ) : (
            games
              .filter((game) => game.status === "WAITING")
              .map((game) => (
                <div className="available-game" key={game.id}>
                  <span>
                    Game #{game.id} — White: {game.whitePlayerName}
                  </span>

                  <button
                    onClick={() => {
                      setGameId(String(game.id));
                      handleJoinGame(game.id);
                    }}
                    disabled={loading}
                  >
                    Join
                  </button>
                </div>
              ))
          )}
        </div>
      </section>

      <section className="game-layout">
        <div className="board-section">
          <h2>
            {selectedGame
              ? `BACKEND GAME — #${selectedGame.id}`
              : "CLASSIC CHESS — LOCAL BOARD"}
          </h2>

          <ChessBoard
            key={
              selectedGame
                ? `${selectedGame.id}-${shared ? "shared" : currentPlayerName}`
                : "local"
            }
            game={selectedGame}
            playerName={activeName}
            shared={shared}
            onGameUpdated={setSelectedGame}
          />
        </div>

        <aside className="game-sidebar">
          <h2>GAME INFORMATION</h2>

          <div className="info-card">
            <p>Current Mode</p>
            <h3>{selectedGame ? "Backend Game Selected" : "Local Game"}</h3>
          </div>

          <div className="info-card">
            <p>Starting pieces</p>
            <h3>32</h3>
          </div>

          <div className="info-card">
            <p>Backend Application</p>
            <h3>{application || "Waiting..."}</h3>
          </div>

          <p className="game-message">
            {selectedGame
              ? "Moves appear after server confirmation."
              : "Select a chess piece to begin."}
          </p>
        </aside>
      </section>
    </main>
  );
}

export default App;

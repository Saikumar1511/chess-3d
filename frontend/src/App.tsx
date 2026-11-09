import { useEffect, useState } from "react";
import ChessBoard from "./components/ChessBoard";
import "./App.css";

function App() {
  const [status, setStatus] = useState("Connecting...");
  const [application, setApplication] = useState("");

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
      .catch((error) => {
        console.error(error);
        setStatus("Connection failed");
      });
  }, []);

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

      <section className="game-layout">
        <div className="board-section">
          <h2>CLASSIC CHESS</h2>
          <ChessBoard />
        </div>

        <aside className="game-sidebar">
          <h2>GAME INFORMATION</h2>

          <div className="info-card">
            <p>Current Mode</p>
            <h3>Local Game</h3>
          </div>

          <div className="info-card">
            <p>Pieces</p>
            <h3>32</h3>
          </div>

          <div className="info-card">
            <p>Backend Application</p>
            <h3>{application || "Waiting..."}</h3>
          </div>

          <p className="game-message">Select a chess piece to begin.</p>
        </aside>
      </section>
    </main>
  );
}

export default App;

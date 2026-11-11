interface GameStatusProps {
  title: string;
  message: string;
  type: "playing" | "check" | "checkmate" | "draw";
  error: string;
}

function GameStatus({ title, message, type, error }: GameStatusProps) {
  return (
    <div
      className={`game-status-panel status-${type}`}
      role="status"
      aria-live="polite"
    >
      <div className="status-heading">
        <span className="status-indicator"></span>
        <h3>{title}</h3>
      </div>

      <p>{message}</p>

      {error && <p className="game-error">{error}</p>}
    </div>
  );
}

export default GameStatus;

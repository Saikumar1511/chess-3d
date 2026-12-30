import { useEffect, useState } from "react";
import type { GameResponse } from "../services/gameTypes";
import type { LocalGame } from "../services/lobby";

function display(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export default function MatchClock({ board }: { board: LocalGame | GameResponse }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = "currentTurn" in board ? Date.now() : board.started ?? Date.now();
    const tick = () => setElapsed(Math.max(0, Date.now() - start));
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [board]);
  const white = "currentTurn" in board ? board.currentTurn === "WHITE" : board.moves.length % 2 === 0;
  return <div className="clocks">
    <span className={white ? "running" : ""}>White <b>{display((board.whiteMs ?? 0) - (white ? elapsed : 0))}</b></span>
    <span className={!white ? "running" : ""}>Black <b>{display((board.blackMs ?? 0) - (white ? 0 : elapsed))}</b></span>
  </div>;
}

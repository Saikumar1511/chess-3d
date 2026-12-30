import type { GameResponse, ChessMoveResponse, UndoAction } from "./gameTypes";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") || "/api";

export function getHealth() {
  return apiRequest<{ status: string; application: string }>("/health");
}

// Common function for communicating with Spring Boot.
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed: ${response.status}`;

    try {
      const errorData = await response.json();
      message =
        errorData.detail || errorData.message || errorData.error || message;
    } catch {
      // Keep the default HTTP error message.
    }

    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

type Seat = "WHITE" | "BLACK";
type PlayerSession = { game: GameResponse; token: string };

function seatKey(id: number, seat: Seat) {
  return `chess.player.${id}.${seat}`;
}

export function hasSeat(id: number, seat: Seat) {
  return Boolean(sessionStorage.getItem(seatKey(id, seat)));
}

async function claimSeat(endpoint: string, seat: Seat, body: string) {
  const { game, token } = await apiRequest<PlayerSession>(endpoint, {
    method: "POST",
    body,
  });
  sessionStorage.setItem(seatKey(game.id, seat), token);
  return game;
}

function playerHeaders(id: number, seat: Seat) {
  const token = sessionStorage.getItem(seatKey(id, seat));
  if (!token) throw new Error("This tab has no player token for that seat.");
  return { Authorization: `Bearer ${token}` };
}

// Create a new game. The creator becomes White.
export function createGame(whitePlayerName: string) {
  return claimSeat("/games", "WHITE", JSON.stringify({ whitePlayerName }));
}

// Retrieve all available games.
export function getGames() {
  return apiRequest<GameResponse[]>("/games");
}

// Retrieve a particular game.
export function getGame(gameId: number) {
  return apiRequest<GameResponse>(`/games/${gameId}`);
}

// Join an existing game. The joining player becomes Black.
export function joinGame(gameId: number, blackPlayerName: string) {
  return claimSeat(`/games/${gameId}/join`, "BLACK", JSON.stringify({ blackPlayerName }));
}

// Submit a chess move.
export function submitMove(
  gameId: number,
  seat: Seat,
  uciMove: string,
) {
  return apiRequest<ChessMoveResponse>(`/games/${gameId}/moves`, {
    method: "POST",
    headers: playerHeaders(gameId, seat),
    body: JSON.stringify({ uciMove }),
  });
}

export function syncGame(gameId: number, afterId?: number) {
  const query = afterId === undefined ? "" : "?afterId=" + afterId;
  return apiRequest<{ game: GameResponse; reset: boolean; moves: ChessMoveResponse[] }>(
    `/games/${gameId}/sync${query}`,
    { cache: "no-store" },
  );
}

export function undoMove(
  gameId: number, seat: Seat, action: UndoAction, moveId: number, requestId: string | null,
) {
  return apiRequest<GameResponse>(`/games/${gameId}/undo`, {
    method: "POST",
    body: JSON.stringify({ action, moveId, requestId }),
    headers: playerHeaders(gameId, seat),
  });
}

export function finishGame(id: number, seat: Seat, action: "cancel" | "resign") {
  return apiRequest<GameResponse>(`/games/${id}/${action}`, {
    method: "POST",
    headers: playerHeaders(id, seat),
  });
}

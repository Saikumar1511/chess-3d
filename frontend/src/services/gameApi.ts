import type { GameResponse, ChessMoveResponse } from "./gameTypes";

const API_BASE_URL = "http://localhost:8080/api";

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

// Create a new game. The creator becomes White.
export function createGame(whitePlayerName: string) {
  return apiRequest<GameResponse>("/games", {
    method: "POST",
    body: JSON.stringify({ whitePlayerName }),
  });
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
  return apiRequest<GameResponse>(`/games/${gameId}/join`, {
    method: "POST",
    body: JSON.stringify({ blackPlayerName }),
  });
}

// Submit a chess move.
export function submitMove(
  gameId: number,
  playerName: string,
  uciMove: string,
) {
  return apiRequest<ChessMoveResponse>(`/games/${gameId}/moves`, {
    method: "POST",
    body: JSON.stringify({ playerName, uciMove }),
  });
}

// Retrieve the complete move history.
export function getMoveHistory(gameId: number) {
  return apiRequest<ChessMoveResponse[]>(`/games/${gameId}/moves`);
}

export function undoMove(gameId: number, playerName: string) {
  return apiRequest<GameResponse>(`/games/${gameId}/undo`, {
    method: "POST",
    body: JSON.stringify({ playerName }),
  });
}

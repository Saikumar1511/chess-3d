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
    signal: AbortSignal.timeout(10000),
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

function playerToken(id: number, seat: Seat) {
  const key = seatKey(id, seat);
  try {
    const token = localStorage.getItem(key);
    if (token) return token;
    const legacy = sessionStorage.getItem(key);
    if (legacy) {
      try {
        localStorage.setItem(key, legacy);
        sessionStorage.removeItem(key);
      } catch {
        // Keep using the original session when storage is full.
      }
    }
    return legacy;
  } catch {
    return null;
  }
}

export function hasSeat(id: number, seat: Seat) {
  return Boolean(playerToken(id, seat));
}

async function claimSeat(endpoint: string, seat: Seat, body: string) {
  // Check persistence before claiming a seat whose token is issued only once.
  try {
    localStorage.setItem("chess.storageCheck", "0".repeat(128));
    localStorage.removeItem("chess.storageCheck");
  } catch {
    throw new Error("Allow site storage to create or join an online game.");
  }
  const { game, token } = await apiRequest<PlayerSession>(endpoint, {
    method: "POST",
    body,
  });
  localStorage.setItem(seatKey(game.id, seat), token);
  return game;
}

function playerHeaders(id: number, seat: Seat) {
  const token = playerToken(id, seat);
  if (!token) throw new Error("This browser has no player token for that seat.");
  return { Authorization: `Bearer ${token}` };
}

// Create a new game. The creator becomes White.
export function createGame(whitePlayerName: string, minutes: number) {
  return claimSeat("/games", "WHITE", JSON.stringify({ whitePlayerName, minutes }));
}

// Retrieve all available games.
export function inheritSeats(game: GameResponse) {
  if (!game.rematchId) return;
  for (const seat of ["WHITE", "BLACK"] as const) {
    const token = playerToken(game.id, seat);
    const next = game.swapped ? (seat === "WHITE" ? "BLACK" : "WHITE") : seat;
    if (token) localStorage.setItem(seatKey(game.rematchId, next), token);
  }
}

export type OfferAction = "DRAW" | "REMATCH" | "SWAP" | "ACCEPT" | "DECLINE" | "CANCEL";
export function sendOffer(game: GameResponse, seat: Seat, action: OfferAction) {
  return apiRequest<GameResponse>("/games/" + game.id + "/offer?action=" + action + "&revision=" + game.boardRevision,
    { method: "POST", headers: playerHeaders(game.id, seat) });
}

export async function getGames() {
  const games = await apiRequest<GameResponse[]>("/games");
  games.filter(g => g.rematchId).sort((a, b) => a.id - b.id).forEach(inheritSeats);
  return games;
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
  expectedRevision: number,
) {
  return apiRequest<ChessMoveResponse>(`/games/${gameId}/moves`, {
    method: "POST",
    headers: playerHeaders(gameId, seat),
    body: JSON.stringify({ uciMove, expectedRevision }),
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

import type { GameResponse, ChessMoveResponse, UndoAction } from "./gameTypes";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") || "/api";

export function getHealth() {
  return apiRequest<{ status: string; application: string }>("/health");
}

// Common function for communicating with Spring Boot.
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    credentials: "include",
    signal: AbortSignal.timeout(10000),
    ...options,
    headers: {
      "X-Chess-Client": "1",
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

    if (endpoint.startsWith("/account")) {
      if (response.status === 401) message = "Sign in again or check your username and password.";
      if (response.status === 409) message = "That username is already taken.";
      if (response.status === 429) message = "Too many attempts. Try again in a minute.";
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

type Seat = "WHITE" | "BLACK";
type PlayerSession = { game: GameResponse; token: string; inviteCode?: string };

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

async function claimSeat(endpoint: string, seat: Seat | "MATCH", body: string, headers?: Record<string, string>) {
  // Check persistence before claiming a seat whose token is issued only once.
  try {
    localStorage.setItem("chess.storageCheck", "0".repeat(128));
    localStorage.removeItem("chess.storageCheck");
  } catch {
    throw new Error("Allow site storage to create or join an online game.");
  }
  const { game, token, inviteCode } = await apiRequest<PlayerSession>(endpoint, {
    method: "POST",
    body, headers,
  });
  const color = seat === "MATCH" ? (game.matchmaking ? "WHITE" : "BLACK") : seat;
  if (token && !game.accountSeat) localStorage.setItem(seatKey(game.id, color), token);
  if (inviteCode) localStorage.setItem("chess.invite." + game.id, inviteCode);
  return game;
}

function playerHeaders(id: number, seat: Seat): HeadersInit {
  const token = playerToken(id, seat);
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

// Create a new game. The creator becomes White.
export function createGame(whitePlayerName: string, minutes: number, privateGame = false) {
  return claimSeat("/games", "WHITE", JSON.stringify({ whitePlayerName, minutes, privateGame }));
}

export function matchGame(whitePlayerName: string, minutes: number) {
  let key = localStorage.getItem("chess.matchKey");
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("chess.matchKey", key);
  }
  return claimSeat("/games/match", "MATCH", JSON.stringify({ whitePlayerName, minutes, privateGame: false }), { "X-Match-Key": key });
}

function readHeaders(id: number): HeadersInit {
  if (hasSeat(id, "WHITE")) return playerHeaders(id, "WHITE");
  if (hasSeat(id, "BLACK")) return playerHeaders(id, "BLACK");
  return {};
}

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

// Closed invitations never re-enter play. Skip them on later lobby polls.
const closedInvitations = new Set<number>();

export async function getGames() {
  const games = await apiRequest<GameResponse[]>("/games");
  games.filter(g => g.rematchId).sort((a, b) => a.id - b.id).forEach(inheritSeats);
  // Private games and pending searches are visible only to their seat holders.
  const known = new Set(games.map(g => g.id));
  const missing = new Set<number>();
  for (const key of Object.keys(localStorage)) {
    const match = /^chess\.player\.(\d+)\.(WHITE|BLACK)$/.exec(key);
    if (match && !closedInvitations.has(Number(match[1])) && !known.has(Number(match[1]))) missing.add(Number(match[1]));
  }
  const saved = await Promise.allSettled(Array.from(missing, getGame));
  for (const item of saved) {
    if (item.status !== "fulfilled") continue;
    const game = item.value;
    if (game.gameResult === "EXPIRED" || game.gameResult === "CANCELLED") {
      closedInvitations.add(game.id);
      continue;
    }
    games.push(game);
    if (game.rematchId && !missing.has(game.rematchId) && !known.has(game.rematchId)) {
      inheritSeats(game);
      games.push(await getGame(game.rematchId));
    }
  }
  return games.sort((a, b) => a.id - b.id);
}

// Retrieve a particular game.
export function getGame(gameId: number) {
  return apiRequest<GameResponse>(`/games/${gameId}`, { headers: readHeaders(gameId), cache: "no-store" });
}

// Join an existing game. The joining player becomes Black.
export function joinGame(gameId: number, blackPlayerName: string, inviteCode?: string) {
  return claimSeat(`/games/${gameId}/join`, "BLACK", JSON.stringify({ blackPlayerName, inviteCode }));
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
    { cache: "no-store", headers: readHeaders(gameId) },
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

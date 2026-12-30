export interface GameResponse {
  id: number;
  whitePlayerName: string;
  blackPlayerName: string | null;
  status: "WAITING" | "ACTIVE" | "COMPLETED";
  currentTurn: "WHITE" | "BLACK";
  createdAt: string;
  gameResult: string | null;
  currentFen: string;
  boardRevision: number;
  minutes: number;
  whiteMs: number;
  blackMs: number;
  offeredBy: "WHITE" | "BLACK" | null;
  offerType: "DRAW" | "REMATCH" | "SWAP" | null;
  rematchId: number | null;
  swapped: boolean;
  privateGame: boolean;
  accountSeat: "WHITE" | "BLACK" | null;
  rated: boolean;
  ratingChange: number | null;
  matchmaking: boolean;
  undoRequestedBy: "WHITE" | "BLACK" | null;
  undoRequestId: string | null;
}

export type UndoAction = "REQUEST" | "ACCEPT" | "DECLINE" | "CANCEL";

export interface ChessMoveResponse {
  id: number;
  plyNumber: number;
  playerColor: "WHITE" | "BLACK";
  uciMove: string;
  fenAfter: string;
  createdAt: string;
}

export interface CreateGameRequest {
  whitePlayerName: string;
}

export interface JoinGameRequest {
  blackPlayerName: string;
}

export interface SubmitMoveRequest {
  expectedRevision: number;
  uciMove: string;
}

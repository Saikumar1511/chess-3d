import assert from "node:assert/strict";
import test from "node:test";
import { Chess } from "chess.js";
import { expectedPosition, matchesPosition } from "../src/services/position.ts";

test("all six FEN fields and the saved turn must agree", () => {
  const start = expectedPosition(new Chess());
  assert.ok(matchesPosition(start, start.fen, "WHITE"));
  for (const [index, value] of ["8/8/8/8/8/8/8/8", "b", "-", "e3", "1", "2"].entries()) {
    const fields = start.fen.split(" ");
    fields[index] = value;
    assert.equal(matchesPosition(start, fields.join(" "), "WHITE"), false);
  }
  assert.equal(matchesPosition(start, start.fen, "BLACK"), false);
  assert.equal(matchesPosition(start, null, "WHITE"), false);
});

test("only the actual uncapturable pawn target can be omitted", () => {
  const board = new Chess();
  board.move("e4");
  const position = expectedPosition(board, "e2e4");
  assert.ok(matchesPosition(position, board.fen(), "BLACK"));
  assert.ok(matchesPosition(position, board.fen().replace(" - ", " e3 "), "BLACK"));
  assert.equal(matchesPosition(position, board.fen().replace(" - ", " d3 "), "BLACK"), false);
});

test("a legal en passant target is required", () => {
  const board = new Chess();
  for (const move of ["e4", "a6", "e5", "d5"]) board.move(move);
  const position = expectedPosition(board, "d7d5");
  assert.ok(matchesPosition(position, board.fen(), "WHITE"));
  assert.equal(matchesPosition(position, board.fen().replace(" d6 ", " - "), "WHITE"), false);
});

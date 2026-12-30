import test from "node:test";
import assert from "node:assert/strict";
import { newLocal, localClock, localResult, resultLabel } from "../src/services/lobby.ts";

test("classify saved boards, including games from earlier sessions", () => {
  assert.equal(localResult({ moves: ["e2e4"] }), "");
  assert.equal(localResult({ moves: [], ended: true }), "Ended");
  assert.equal(localResult({ moves: ["f2f3","e7e5","g2g4","d8h4"] }), "Black wins");
  assert.equal(localResult({ moves: Array(2).fill(["g1f3","g8f6","f3g1","f6g8"]).flat() }), "Draw");
});

test("resignation awards the other player the win", () => {
  assert.equal(resultLabel("WHITE_RESIGNED"), "Black wins by resignation");
  assert.equal(resultLabel("BLACK_RESIGNED"), "White wins by resignation");
});

test("only the active clock runs, including while the board is closed", () => {
  const game = newLocal("Alice", "Bob", 3);
  const after = { ...game, ...localClock(game, game.started + 12000), moves: ["e2e4"] };
  assert.equal(after.whiteMs, 168000);
  assert.equal(after.blackMs, 180000);
  assert.equal(localResult(after, after.started + 179999), "");
  assert.equal(localResult(after, after.started + 180000), "White wins on time");
  assert.equal(localResult(game, game.started + 180000), "Black wins on time");
});

test("a finished local result survives the original clock deadline", () => {
  const game = newLocal("Alice", "Bob", 5);
  const later = game.started + 600000;
  assert.equal(localResult({ ...game, result: "AGREED_DRAW" }, later), "Draw by agreement");
  assert.equal(localResult({ ...game, moves: ["f2f3", "e7e5", "g2g4", "d8h4"] }, later), "Black wins");
});

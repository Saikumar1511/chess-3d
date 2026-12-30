import test from "node:test";
import assert from "node:assert/strict";
import { localResult, resultLabel } from "../src/services/lobby.ts";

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

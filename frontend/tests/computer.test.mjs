import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { chooseMove } from "../src/services/computer.ts";

test("all computer levels return legal moves for both colors", () => {
  for (const difficulty of ["Easy", "Medium", "Hard"]) {
    for (const line of [[], ["e2e4"]]) {
      const board = new Chess();
      for (const move of line) board.move(move);
      const reply = chooseMove(line, difficulty);
      assert.ok(board.moves({verbose:true}).some(m => m.lan === reply));
    }
  }
});

test("the computer takes mate and stops once the game ends", () => {
  const line = ["f2f3", "e7e5", "g2g4"];
  for (const difficulty of ["Medium", "Hard"]) {
    assert.equal(chooseMove(line, difficulty), "d8h4");
    assert.equal(chooseMove([...line, "d8h4"], difficulty), null);
  }
});

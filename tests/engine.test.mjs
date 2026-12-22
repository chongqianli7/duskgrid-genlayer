import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { simulate } from "../engine.mjs";
const { reads } = JSON.parse(fs.readFileSync("evidence.json"));
const board = reads[0].expected,
  runs = reads.filter((x) => x.method === "run").map((x) => x.expected);
test("replays the committed score, battery and sets for each recorded run", () => {
  for (const { plan, score, sets, battery } of runs)
    assert.deepEqual(simulate(board.light, plan), {
      score,
      sets,
      battery,
      bad: -1,
    });
});
test("reports first overdraft, including after recovery", () => {
  const result = simulate([0, ...Array(9).fill(950)], "3000000000");
  assert.equal(result.bad, 0);
  assert.equal(result.score, null);
  assert.throws(() => simulate(board.light, "7777777777"));
});

// Result rules test: the browser and the server share these rules, so both must accept and refuse the same results.
// Zero dependencies on purpose: Node runs the TypeScript file directly.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkResult, parseScore } from "../src/lib/result-rules.ts";

test("a result needs two different whole numbers from 0 to 999", () => {
  for (const [first, second] of [
    [11, 7],
    [7, 11],
    [1, 0],
    [999, 998],
  ]) {
    assert.equal(checkResult(first, second), null, `${first}:${second}`);
  }
});

test("a draw is refused", () => {
  assert.equal(checkResult(11, 11), "score-draw");
  assert.equal(checkResult(0, 0), "score-draw");
});

test("anything else is not a score, on either side", () => {
  for (const score of [-1, 1.5, 1000, NaN, Infinity, null, undefined, "11"]) {
    assert.equal(checkResult(score, 5), "score-invalid", `${score}:5`);
    assert.equal(checkResult(5, score), "score-invalid", `5:${score}`);
    assert.equal(checkResult(score, score), "score-invalid", `${score}:${score} is not a draw`);
  }
});

test("text from a field becomes a number only when it is made of digits", () => {
  for (const [text, expected] of [
    ["11", 11],
    ["0", 0],
    ["011", 11],
    [" 7 ", 7],
    ["1000", 1000],
    ["", null],
    [" ", null],
    ["1,5", null],
    ["1.5", null],
    ["1e2", null],
    ["-1", null],
    ["0x1", null],
    ["11a", null],
  ]) {
    assert.equal(parseScore(text), expected, `"${text}"`);
  }
});

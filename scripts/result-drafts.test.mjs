// Draft test: numbers typed for one match must survive a save of another one, and when a match got a different result
// on another device, the organizer has to learn what was not saved.
// Zero dependencies on purpose: Node runs the TypeScript file directly.

import assert from "node:assert/strict";
import { test } from "node:test";
import { hasNothingToSend, reconcileDrafts } from "../src/lib/services/result-drafts.ts";

const score = (pair) => pair && { firstScore: pair[0], secondScore: pair[1] };
const draft = (expected, [first, second]) => ({ first, second, expected: score(expected) });
const match = (id, result) => ({ id, firstScore: result?.[0] ?? null, secondScore: result?.[1] ?? null });

// `expected` is the result when the form was opened, `actual` the one in the last answer of the server.
for (const [name, expected, typed, actual, outcome] of [
  ["a half-typed first result of a match still unplayed", null, ["8", ""], null, "kept"],
  ["a correction of a result that is still the same", [11, 7], ["11", "9"], [11, 7], "kept"],
  ["an untouched correction of a result that is still the same", [11, 7], ["11", "7"], [11, 7], "kept"],
  ["a first result that has just been saved", null, ["11", "7"], [11, 7], "closed"],
  ["a correction that has just been saved", [11, 7], ["7", "011"], [7, 11], "closed"],
  ["a first result when another device saved a different one", null, ["8", "6"], [3, 1], "unsaved"],
  ["a correction when another device corrected it differently", [11, 7], ["7", "11"], [11, 9], "unsaved"],
  ["a correction when another device cleared the result", [11, 7], ["7", "11"], null, "unsaved"],
  ["a half-typed correction of a changed result", [11, 7], ["", "11"], [11, 9], "unsaved"],
  ["an untouched correction of a changed result", [11, 7], ["11", "7"], [11, 9], "closed"],
  ["an empty form of a match played elsewhere", null, ["", " "], [3, 1], "closed"],
  ["a correction with both numbers erased", [11, 7], ["", " "], [11, 9], "closed"],
]) {
  test(`${name}: ${outcome}`, () => {
    const drafts = { a: draft(expected, typed) };
    assert.deepEqual(reconcileDrafts(drafts, [match("b", [1, 0]), match("a", actual)]), {
      kept: outcome === "kept" ? drafts : {},
      unsaved:
        outcome === "unsaved" ? [{ matchId: "a", first: typed[0], second: typed[1], actual: score(actual) }] : [],
    });
  });
}

test("every form is judged on its own, and other data of a kept one stays", () => {
  const open = { ...draft([5, 3], ["5", "4"]), error: "Brak połączenia." };
  const drafts = { a: draft(null, ["11", "7"]), b: open, c: draft(null, [" 2 ", "1"]), d: undefined };
  const before = structuredClone(drafts);
  assert.deepEqual(reconcileDrafts(drafts, [match("a", [11, 7]), match("b", [5, 3]), match("c", [0, 1])]), {
    kept: { b: open },
    unsaved: [{ matchId: "c", first: "2", second: "1", actual: score([0, 1]) }],
  });
  assert.deepEqual(drafts, before, "the given drafts stay unchanged");
});

// 11 : 7 was corrected to 7 : 11, the answer got lost and the organizer typed 11 : 7 again.
const afterLostAnswer = { ...draft([11, 7], ["11", "7"]), unconfirmed: true };

test("the same numbers are not sent, unless the previous answer was lost", () => {
  assert.equal(hasNothingToSend(draft([11, 7], ["11", "07"])), true);
  assert.equal(hasNothingToSend(draft([11, 7], ["11", "9"])), false);
  assert.equal(hasNothingToSend(draft(null, ["11", "7"])), false);
  assert.equal(hasNothingToSend(afterLostAnswer), false);
});

test("the old numbers typed after a lost answer count as unsaved when the lost change was saved", () => {
  assert.deepEqual(reconcileDrafts({ a: afterLostAnswer }, [match("a", [7, 11])]), {
    kept: {},
    unsaved: [{ matchId: "a", first: "11", second: "7", actual: score([7, 11]) }],
  });
});

test("a form of a match that is not in the answer is closed", () => {
  assert.deepEqual(reconcileDrafts({ a: draft([11, 7], ["7", "11"]) }, []), { kept: {}, unsaved: [] });
});

// Result service test: what happens when the match is no longer as the organizer saw it. The moments between two
// queries cannot be hit on purpose in the running app; the plain cases are covered by scripts/smoke.mjs too.

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// The service imports values through "@/", which only the app's bundler understands.
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    nextResolve(
      specifier.startsWith("@/") ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier,
      context,
    ),
});
const { clearResult, correctResult, saveResult } = await import("../src/lib/services/results.ts");

const TOURNAMENT_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const score = (firstScore, secondScore) => ({ firstScore, secondScore });

/**
 * One match in memory. Like the database, an update changes the row only when it meets every condition.
 * `afterUpdate` is another device acting before the matches are read again; it returns the new rows.
 */
function createClient(result, afterUpdate = (rows) => rows) {
  let rows = [
    { id: MATCH_ID, tournament_id: TOURNAMENT_ID, first_score: result?.[0] ?? null, second_score: result?.[1] ?? null },
  ];
  const from = () => {
    const conditions = [];
    let changes = null;
    const run = () => {
      const found = rows.filter((row) => conditions.every(([column, value]) => row[column] === value));
      if (!changes) return found.map((row) => ({ id: row.id, ...score(row.first_score, row.second_score) }));
      for (const row of found) Object.assign(row, changes);
      rows = afterUpdate(rows);
      return found.map(({ id }) => ({ id }));
    };
    const query = {
      update: (values) => {
        changes = values;
        return query;
      },
      then: (resolve) => resolve({ data: run(), error: null }),
    };
    for (const name of ["eq", "is"]) {
      query[name] = (column, value) => {
        conditions.push([column, value]);
        return query;
      };
    }
    for (const name of ["select", "order", "overrideTypes"]) query[name] = () => query;
    return query;
  };
  return { from };
}
const matchesWith = (first, second) => [{ id: MATCH_ID, ...score(first, second) }];
const deleted = () => [];

const save = (client) => saveResult(client, TOURNAMENT_ID, MATCH_ID, score(11, 7));

test("a tournament deleted right after the save is reported as not found", async () => {
  assert.deepEqual(await save(createClient(null, deleted)), { error: "not-found" });
});

test("a saved result comes back with the current matches", async () => {
  assert.deepEqual(await save(createClient(null)), { matches: matchesWith(11, 7) });
});

/** The organizer saw 11 : 7 and corrects it to 7 : 11. */
const correct = (client) => correctResult(client, TOURNAMENT_ID, MATCH_ID, { ...score(7, 11), expected: score(11, 7) });

test("a correction is refused when another device has changed the result", async () => {
  assert.deepEqual(await correct(createClient([11, 9])), {
    error: "result-changed",
    conflict: { message: "Ten mecz ma teraz wynik 11 : 9. Nie zapisano 7 : 11.", matches: matchesWith(11, 9) },
  });
});

test("a correction is refused when another device has changed only one side", async () => {
  assert.equal((await correct(createClient([12, 7]))).error, "result-changed");
});

test("a correction is refused when another device has cleared the result", async () => {
  assert.deepEqual(await correct(createClient(null)), {
    error: "result-changed",
    conflict: { message: "Ten mecz nie ma już wyniku. Nie zapisano 7 : 11.", matches: matchesWith(null, null) },
  });
});

test("a correction replaces the result that the organizer saw", async () => {
  assert.deepEqual(await correct(createClient([11, 7])), { matches: matchesWith(7, 11) });
});

test("a correction repeated after a lost answer succeeds", async () => {
  assert.deepEqual(await correct(createClient([7, 11])), { matches: matchesWith(7, 11) });
});

test("a correction in a tournament deleted meanwhile is reported as not found", async () => {
  assert.deepEqual(await correct(createClient([11, 7], deleted)), { error: "not-found" });
});

test("a correction that was saved and then changed by another device is not called refused", async () => {
  const changed = (rows) => rows.map((row) => ({ ...row, first_score: 3, second_score: 1 }));
  assert.deepEqual(await correct(createClient([11, 7], changed)), { matches: matchesWith(3, 1) });
});

test("a refused change can be repeated when the expected result has just come back", async () => {
  const restored = (rows) => rows.map((row) => ({ ...row, first_score: 11, second_score: 7 }));
  assert.deepEqual(await correct(createClient([11, 9], restored)), { error: "save-failed" });
});

/** The organizer saw 11 : 7 and clears it. */
const clear = (client) => clearResult(client, TOURNAMENT_ID, MATCH_ID, { expected: score(11, 7) });

test("clearing makes the match unplayed", async () => {
  assert.deepEqual(await clear(createClient([11, 7])), { matches: matchesWith(null, null) });
});

test("clearing is refused when another device has changed the result", async () => {
  assert.deepEqual(await clear(createClient([11, 9])), {
    error: "result-changed",
    conflict: { message: "Ten mecz ma teraz wynik 11 : 9. Nie wyczyszczono go.", matches: matchesWith(11, 9) },
  });
});

test("clearing repeated after a lost answer succeeds", async () => {
  assert.deepEqual(await clear(createClient(null)), { matches: matchesWith(null, null) });
});

test("clearing in a tournament deleted meanwhile is reported as not found", async () => {
  assert.deepEqual(await clear(createClient([11, 7], deleted)), { error: "not-found" });
});

test("a first result refused because of one that was just cleared can be saved again", async () => {
  const cleared = (rows) => rows.map((row) => ({ ...row, first_score: null, second_score: null }));
  assert.deepEqual(await save(createClient([3, 1], cleared)), { error: "save-failed" });
});

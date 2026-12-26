// Result service test for a moment that cannot be hit on purpose in the running app: the tournament disappears
// between saving a result and reading the matches again. Everything else is covered by scripts/smoke.mjs.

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
const { saveResult } = await import("../src/lib/services/results.ts");

const TOURNAMENT_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";

/** Answers the update with `saved` and the read that follows with `matches`. */
function createClient(saved, matches) {
  const createQuery = (data) => {
    const query = {
      update: () => createQuery(saved),
      then: (resolve) => resolve({ data, error: null }),
    };
    for (const name of ["select", "eq", "is", "order", "overrideTypes"]) query[name] = () => query;
    return query;
  };
  return { from: () => createQuery(matches) };
}
const save = (client) => saveResult(client, TOURNAMENT_ID, MATCH_ID, { firstScore: 11, secondScore: 7 });

test("a tournament deleted right after the save is reported as not found", async () => {
  assert.deepEqual(await save(createClient([{ id: MATCH_ID }], [])), { error: "not-found" });
});

test("a saved result comes back with the current matches", async () => {
  const matches = [{ id: MATCH_ID, firstScore: 11, secondScore: 7 }];
  assert.deepEqual(await save(createClient([{ id: MATCH_ID }], matches)), { matches });
});

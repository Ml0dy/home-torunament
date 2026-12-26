// Request test: on a weak connection the organizer must get a message instead of waiting without end.
// Zero dependencies on purpose: Node runs the TypeScript file directly.

import assert from "node:assert/strict";
import { test } from "node:test";
import { sendRequest } from "../src/lib/send-request.ts";

/** Like a stalled connection: no answer and no error until the request is aborted. */
const stalledFetch = (_url, { signal }) =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
  });

test("a stalled request ends with the connection message after the time limit", { timeout: 2000 }, async (t) => {
  t.mock.method(globalThis, "fetch", stalledFetch);
  // Keeps Node running, because the timer of the limit alone does not.
  const keepAlive = setTimeout(() => undefined, 3000);
  t.after(() => clearTimeout(keepAlive));
  assert.deepEqual(await sendRequest("/api/test", "POST", {}, 20), {
    ok: false,
    message: "Brak połączenia. Sprawdź internet i spróbuj ponownie.",
  });
});

test("an answer within the time limit is returned", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ matches: [] }));
  assert.deepEqual(await sendRequest("/api/test", "POST", {}, 1000), { ok: true, data: { matches: [] } });
});

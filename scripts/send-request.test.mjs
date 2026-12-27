// Request test: on a weak connection the organizer must get a message instead of waiting without end.
// Zero dependencies on purpose: Node runs the TypeScript file directly.

import assert from "node:assert/strict";
import { test } from "node:test";
import { reloadWhenConnected, sendRequest } from "../src/lib/send-request.ts";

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

/** Replaces the browser's page address; `reload` counts the calls. */
function mockPage(t) {
  const reload = t.mock.fn();
  globalThis.window = { location: { href: "http://localhost/tournaments/1", reload } };
  t.after(() => delete globalThis.window);
  return reload;
}

test("without a connection the page stays, because reloading would lose it", async (t) => {
  const reload = mockPage(t);
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  assert.equal(await reloadWhenConnected(), "Brak połączenia. Sprawdź internet i spróbuj ponownie.");
  assert.equal(reload.mock.callCount(), 0);
});

test("with a connection the page is reloaded", async (t) => {
  const reload = mockPage(t);
  t.mock.method(globalThis, "fetch", async () => new Response());
  // Never settles, because the browser leaves the page.
  void reloadWhenConnected();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reload.mock.callCount(), 1);
});

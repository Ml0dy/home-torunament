import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { waitForHydration } from "./hydration";

export interface Tournament {
  name: string;
  path: string;
}

interface Organizer {
  /** Created through the API, because only the screen under test should be driven by hand. */
  createTournament: (participants: string[], options?: { start: boolean }) => Promise<Tournament>;
  /** Call it for a tournament created on the screen, so it gets deleted after the test. */
  track: (tournament: Tournament) => void;
  /** Call it when the test has deleted the tournament itself. */
  untrack: (tournament: Tournament) => void;
}

/** Every test gets its own tournaments. They are deleted afterwards, also when the test fails. */
export const test = base.extend<{ organizer: Organizer }>({
  organizer: async ({ context, baseURL }, provide) => {
    const tournaments = new Set<Tournament>();
    const { request } = context;

    await provide({
      track: (tournament) => tournaments.add(tournament),
      untrack: (tournament) => tournaments.delete(tournament),
      createTournament: async (participants, { start } = { start: false }) => {
        const name = uniqueName();
        const created = await request.post("/api/tournaments", {
          form: { name },
          // Astro refuses a form without the page's own origin.
          headers: { Origin: baseURL ?? "" },
          maxRedirects: 0,
        });
        const path = created.headers().location;
        expect(path).toMatch(/^\/tournaments\//);
        const tournament = { name, path };
        tournaments.add(tournament);

        const participantIds: string[] = [];
        for (const participant of participants) {
          const added = await request.post(`/api${path}/participants`, { data: { name: participant } });
          await expect(added).toBeOK();
          participantIds.push(((await added.json()) as { id: string }).id);
        }
        if (start) await expect(await request.post(`/api${path}/start`, { data: { participantIds } })).toBeOK();
        return tournament;
      },
    });

    // All of them before any check, so one failure does not leave the others in the database.
    const deletions = [];
    for (const { name, path } of tournaments) {
      deletions.push(await request.delete(`/api${path}`, { data: { name } }));
    }
    for (const deletion of deletions) await expect(deletion).toBeOK();
  },
});

export { expect };

export function uniqueName() {
  return `E2E ${crypto.randomUUID()}`;
}

export async function open(page: Page, { path, name }: Tournament) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await waitForHydration(page);
}

/**
 * Taps until the outcome shows. The app ignores taps for half a second after buttons change places, so a test that is
 * faster than a human has to repeat them. Use it only when a repeated tap is harmless.
 */
export async function tap(button: Locator, outcome: Locator) {
  await expect(async () => {
    if (!(await outcome.isVisible())) await button.click({ timeout: 1_000 });
    await expect(outcome).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
}

/**
 * Stops the clock of the page, so every following tap comes right after the previous one, however slow the test is.
 * Needs `page.clock.install()` before the page is opened. `page.clock.runFor(1_000)` ends the double tap.
 */
export async function freezeTime(page: Page) {
  await page.clock.pauseAt(Date.now() + 60_000);
}

export async function expectNoSidewaysScroll(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
}

/** Holds matching requests until released, like a connection that has stalled. */
export async function stall(page: Page, url: string) {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(url, async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

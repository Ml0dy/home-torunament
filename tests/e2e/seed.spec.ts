// Protects risk #3 from context/foundation/test-plan.md: the screen loses typed text or saves something else than it shows.
// This is the pattern for every later browser test.
import { expect, test } from "@playwright/test";
import { waitForHydration } from "./hydration";

let tournamentPath: string | null = null;

test.beforeEach(() => {
  tournamentPath = null;
});

// Also after a failed test. Asserted, so data left behind turns the run red.
test.afterEach(async ({ page }) => {
  if (!tournamentPath) return;
  const response = await page.request.delete(`/api${tournamentPath}`, { data: {} });
  await expect(response).toBeOK();
});

test("participants typed one right after another are all saved, in the order shown (risk #3)", async ({ page }) => {
  const tournamentName = `E2E skład ${crypto.randomUUID()}`;
  await page.goto("/dashboard");
  await page.getByLabel("Nazwa nowego turnieju").fill(tournamentName);
  await page.getByRole("button", { name: "Utwórz turniej" }).click();
  await page.waitForURL(/\/tournaments\/[^/]+$/);
  tournamentPath = new URL(page.url()).pathname;
  await expect(page.getByRole("heading", { name: tournamentName })).toBeVisible();

  await waitForHydration(page);
  const names = ["Żaneta", "Ala", "Marek"];
  // Without waiting for the previous name to be saved, as at the table.
  for (const name of names) {
    await page.getByLabel("Imię lub ksywa").fill(name);
    await page.getByRole("button", { name: "Dodaj" }).click();
  }

  const roster = page.getByRole("region", { name: "Uczestnicy" });
  const rows = roster.getByRole("listitem");
  // Only a saved participant can be edited, so this waits for the server.
  await expect(roster.getByRole("button", { name: /^Edytuj: / })).toHaveCount(names.length);
  await expect(rows).toContainText(names);

  await page.reload();
  await expect(rows).toContainText(names);
  await expect(rows).toHaveCount(names.length);
});

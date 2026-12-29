// Protects risk #3 from context/foundation/test-plan.md: the organizer cannot run the whole evening on a phone (US-01).
import { expect, expectNoSidewaysScroll, open, tap, test, uniqueName } from "./fixtures";
import { waitForHydration } from "./hydration";
import {
  askToClear,
  correctResult,
  expectResult,
  expectStanding,
  matchForm,
  readNextMatch,
  saveNextMatch,
} from "./results-screen";

test("the whole evening works on a phone, from the roster to the final standings (risk #3)", async ({
  page,
  organizer,
}) => {
  const name = uniqueName();
  await page.goto("/dashboard");
  await expectNoSidewaysScroll(page);
  await page.getByLabel("Nazwa nowego turnieju").fill(name);
  await page.getByRole("button", { name: "Utwórz turniej" }).click();
  await page.waitForURL(/\/tournaments\/[^/]+$/);
  organizer.track({ name, path: new URL(page.url()).pathname });
  await waitForHydration(page);

  // Five players: 10 matches in 5 rounds, and everyone pauses exactly once (US-01).
  const players = ["Ala", "Ewa", "Olek", "Żaneta", "Marek"];
  for (const player of players) {
    await page.getByLabel("Imię lub ksywa").fill(player);
    await page.getByRole("button", { name: "Dodaj" }).click();
  }
  await expect(page.getByText("5 z 16")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Rozpocznij turniej" }).click();
  await tap(
    page.getByRole("button", { name: "Rozpocznij", exact: true }),
    page.getByText("Uczestnicy: 5 · Mecze: 10 · Kolejki: 5"),
  );
  await waitForHydration(page);
  for (const player of players) await expect(page.getByText(`Pauzuje: ${player}`)).toHaveCount(1);
  await expectNoSidewaysScroll(page);

  // The first result, its correction and clearing: the standings follow each time.
  const first = await saveNextMatch(page, [11, 7]);
  await expectStanding(page, first.first, ["1", "1", "1", "1", "0", "11 : 7", "+4"]);
  await correctResult(page, first, [5, 11]);
  await expectStanding(page, first.second, ["1", "1", "1", "1", "0", "11 : 5", "+6"]);
  const question = await askToClear(page, first);
  await tap(question.getByRole("button", { name: "Wyczyść" }), matchForm(page, first));
  for (const player of players) await expectStanding(page, player, [/^[1-5]$/, "0", "0", "0", "0", "0 : 0", "0"]);

  // The rest of the evening: the alphabetically earlier player always wins 11 : 7.
  const order = [...players].sort((a, b) => a.localeCompare(b, "pl"));
  for (let played = 0; played < 10; played++) {
    const { first: a, second: b } = await readNextMatch(page);
    await saveNextMatch(page, order.indexOf(a) < order.indexOf(b) ? [11, 7] : [7, 11]);
  }
  await expect(page.getByRole("heading", { name: "Wszystkie mecze rozegrane." })).toBeVisible();

  // 4, 3, 2, 1 and 0 wins. A win gives +4 and a loss −4, e.g. 4 wins are 44 : 28.
  await page.reload();
  await expectStanding(page, "Ala", ["1", "4", "4", "4", "0", "44 : 28", "+16"]);
  await expectStanding(page, "Ewa", ["2", "3", "4", "3", "1", "40 : 32", "+8"]);
  await expectStanding(page, "Marek", ["3", "2", "4", "2", "2", "36 : 36", "0"]);
  await expectStanding(page, "Olek", ["4", "1", "4", "1", "3", "32 : 40", "−8"]);
  await expectStanding(page, "Żaneta", ["5", "0", "4", "0", "4", "28 : 44", "−16"]);
  await expectNoSidewaysScroll(page);
});

test.describe("on the narrowest phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("16 players with long names and results fit without scrolling sideways (risk #3)", async ({
    page,
    organizer,
  }) => {
    const players = Array.from({ length: 16 }, (_, index) => `Najdłuższaksywabezspacji${index + 1}`);
    const tournament = await organizer.createTournament(players);
    await open(page, tournament);
    await expect(page.getByText("Skład jest pełny.")).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.getByRole("button", { name: "Rozpocznij turniej" }).click();
    await tap(
      page.getByRole("button", { name: "Rozpocznij", exact: true }),
      page.getByText("Uczestnicy: 16 · Mecze: 120 · Kolejki: 15"),
    );
    await waitForHydration(page);
    const match = await saveNextMatch(page, [999, 998]);
    await expectResult(page, match, [999, 998]);
    await expectNoSidewaysScroll(page);
    await askToClear(page, match);
    await expectNoSidewaysScroll(page);
  });
});

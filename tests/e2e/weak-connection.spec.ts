// Protects risk #3 from context/foundation/test-plan.md: on a phone with a weak connection the screen loses typed text or
// saves something else than it shows.
import type { Page } from "@playwright/test";
import { expect, open, stall, tap, test } from "./fixtures";
import {
  askToClear,
  expectResult,
  matchForm,
  openCorrection,
  readNextMatch,
  saveButton,
  saveNextMatch,
  typeResult,
} from "./results-screen";

const PLAYERS = ["Ala", "Ewa", "Olek"];
const NO_CONNECTION = "Brak połączenia. Sprawdź internet i spróbuj ponownie.";

/** The server gets the next matching request, but its answer never reaches the phone. */
async function loseNextAnswer(page: Page, url: string) {
  await page.route(
    url,
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
}

test("a result typed without a connection stays and can be saved later (risk #3)", async ({
  context,
  page,
  organizer,
}) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await readNextMatch(page);
  const form = matchForm(page, match);
  await typeResult(form, match, [11, 7]);

  await context.setOffline(true);
  await tap(saveButton(form), form.getByText(NO_CONNECTION));
  await expect(form.getByLabel(match.first)).toHaveValue("11");
  await expect(form.getByLabel(match.second)).toHaveValue("7");

  await context.setOffline(false);
  await tap(saveButton(form), page.getByRole("button", { name: `Popraw wynik: ${match.first} – ${match.second}` }));
  await page.reload();
  await expectResult(page, match, [11, 7]);
});

test("a result whose answer got lost can be saved again without a refusal (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await readNextMatch(page);
  const form = matchForm(page, match);
  await typeResult(form, match, [11, 7]);

  await loseNextAnswer(page, "**/result");
  await saveButton(form).click();
  await expect(form.getByText(NO_CONNECTION)).toBeVisible();
  await saveButton(form).click();

  await expectResult(page, match, [11, 7]);
  await expect(page.getByText("Nie zapisano")).toBeHidden();
});

test("cancelling a correction whose answer got lost shows the result from the database (risk #3)", async ({
  page,
  organizer,
}) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await saveNextMatch(page, [11, 7]);
  const form = await openCorrection(page, match);
  await typeResult(form, match, [11, 9]);

  await loseNextAnswer(page, "**/result");
  await tap(saveButton(form), form.getByText(NO_CONNECTION));
  await form.getByRole("button", { name: "Anuluj" }).click();

  await expectResult(page, match, [11, 9]);
});

test("clearing without a connection keeps the result and the question (risk #3)", async ({
  context,
  page,
  organizer,
}) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await saveNextMatch(page, [11, 7]);
  const question = await askToClear(page, match);

  await context.setOffline(true);
  await tap(question.getByRole("button", { name: "Wyczyść" }), question.getByText(NO_CONNECTION));
  await expectResult(page, match, [11, 7]);

  await context.setOffline(false);
  await question.getByRole("button", { name: "Wyczyść" }).click();
  await expect(matchForm(page, match)).toBeVisible();
  await page.reload();
  expect(await readNextMatch(page)).toEqual(match);
});

test("numbers typed for another match survive a slow save (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const played = await saveNextMatch(page, [11, 7]);
  const next = await readNextMatch(page);
  const nextForm = matchForm(page, next);
  await typeResult(nextForm, next, [11, 5]);

  const release = await stall(page, "**/result");
  await tap(saveButton(nextForm), nextForm.getByRole("button", { name: "Zapisuję…" }));
  const correction = await openCorrection(page, played);
  await typeResult(correction, played, [21, 19]);
  release();

  await expectResult(page, next, [11, 5]);
  await expect(correction.getByLabel(played.first)).toHaveValue("21");
  await expect(correction.getByLabel(played.second)).toHaveValue("19");
});

test("a name typed without a connection returns to the field and can be added later (risk #3)", async ({
  context,
  page,
  organizer,
}) => {
  await open(page, await organizer.createTournament(["Ala"]));
  const field = page.getByLabel("Imię lub ksywa");

  await context.setOffline(true);
  await field.fill("Ewa");
  await page.getByRole("button", { name: "Dodaj" }).click();
  await expect(page.getByText(NO_CONNECTION)).toBeVisible();
  await expect(field).toHaveValue("Ewa");
  await expect(page.getByText("1 z 16")).toBeVisible();

  await context.setOffline(false);
  await page.getByRole("button", { name: "Dodaj" }).click();
  await expect(page.getByRole("button", { name: "Edytuj: Ewa" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("listitem")).toContainText(["Ala", "Ewa"]);
});

test("names typed while the first one is still being saved are all saved in order (risk #3)", async ({
  page,
  organizer,
}) => {
  await open(page, await organizer.createTournament([]));
  const release = await stall(page, "**/participants");
  const players = ["Ala", "Ewa", "Olek", "Zenek"];
  for (const player of players) {
    await page.getByLabel("Imię lub ksywa").fill(player);
    await page.getByRole("button", { name: "Dodaj" }).click();
  }
  await expect(page.getByText("Zapisuję…")).toHaveCount(4);

  release();
  await expect(page.getByText("4 z 16")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("listitem")).toContainText(players);
});

test("the tournament cannot start while a name is still being saved (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(PLAYERS));
  const release = await stall(page, "**/participants");
  const start = page.getByRole("button", { name: "Rozpocznij turniej" });

  await page.getByLabel("Imię lub ksywa").fill("Zenek");
  await page.getByRole("button", { name: "Dodaj" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Zenek" })).toContainText("Zapisuję…");
  await expect(start).toBeDisabled();

  release();
  await expect(start).toBeEnabled();
  await start.click();
  await expect(page.getByText("Rozpocząć z 4 uczestnikami?")).toBeVisible();
});

test("an edited name typed without a connection stays in the field (risk #3)", async ({ context, page, organizer }) => {
  await open(page, await organizer.createTournament(["Ala", "Ewa"]));
  await page.getByRole("button", { name: "Edytuj: Ewa" }).click();
  const row = page.getByRole("listitem").nth(1);
  const field = row.getByRole("textbox");
  await field.fill("Ewelina");

  await context.setOffline(true);
  await field.press("Enter");
  await expect(row.getByText(NO_CONNECTION)).toBeVisible();
  await expect(field).toHaveValue("Ewelina");

  await context.setOffline(false);
  await field.press("Enter");
  await expect(page.getByRole("button", { name: "Edytuj: Ewelina" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("listitem")).toContainText(["Ala", "Ewelina"]);
});

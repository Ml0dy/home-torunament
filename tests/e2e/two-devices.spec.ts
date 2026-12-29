// Protects risk #4 from context/foundation/test-plan.md: with two devices a confirmed save silently disappears, or the
// screen shows a state that is no longer true. Two tabs stand for two devices: neither knows what the other one did.
import type { BrowserContext } from "@playwright/test";
import { expect, open, tap, test, type Tournament } from "./fixtures";
import {
  askToClear,
  correctResult,
  expectResult,
  expectStanding,
  matchForm,
  matchRow,
  openCorrection,
  readNextMatch,
  saveButton,
  saveNextMatch,
  typeResult,
} from "./results-screen";

const PLAYERS = ["Ala", "Ewa", "Olek"];

async function openOnTwoDevices(context: BrowserContext, tournament: Tournament) {
  const phone = await context.newPage();
  const laptop = await context.newPage();
  await open(phone, tournament);
  await open(laptop, tournament);
  return { phone, laptop };
}

test("a correction from an outdated screen is refused and the saved result stays (risk #4)", async ({
  context,
  page,
  organizer,
}) => {
  const tournament = await organizer.createTournament(PLAYERS, { start: true });
  await open(page, tournament);
  const match = await saveNextMatch(page, [11, 7]);
  const { phone, laptop } = await openOnTwoDevices(context, tournament);

  await correctResult(phone, match, [11, 9]);

  // The laptop still shows 11 : 7.
  await expectResult(laptop, match, [11, 7]);
  const form = await openCorrection(laptop, match);
  await typeResult(form, match, [7, 11]);
  const notice = laptop.getByText(`Mecz ${match.first} – ${match.second} ma teraz wynik 11 : 9. Nie zapisano 7 : 11.`);
  await tap(saveButton(form), notice);
  await expectResult(laptop, match, [11, 9]);
  await expectStanding(laptop, match.first, ["1", "1", "1", "1", "0", "11 : 9", "+2"]);

  await laptop.reload();
  await expectResult(laptop, match, [11, 9]);
});

test("clearing from an outdated screen is refused and the saved result stays (risk #4)", async ({
  context,
  page,
  organizer,
}) => {
  const tournament = await organizer.createTournament(PLAYERS, { start: true });
  await open(page, tournament);
  const match = await saveNextMatch(page, [11, 7]);
  const { phone, laptop } = await openOnTwoDevices(context, tournament);

  const question = await askToClear(laptop, match);
  await expect(question).toContainText("Wyczyścić wynik 11 : 7?");
  await correctResult(phone, match, [11, 9]);

  const notice = laptop.getByText(`Mecz ${match.first} – ${match.second} ma teraz wynik 11 : 9. Nie wyczyszczono go.`);
  await tap(question.getByRole("button", { name: "Wyczyść" }), notice);
  await expectResult(laptop, match, [11, 9]);

  await laptop.reload();
  await expectResult(laptop, match, [11, 9]);
});

test("a correction of a result cleared on another device does not bring it back (risk #4)", async ({
  context,
  page,
  organizer,
}) => {
  const tournament = await organizer.createTournament(PLAYERS, { start: true });
  await open(page, tournament);
  const match = await saveNextMatch(page, [11, 7]);
  const { phone, laptop } = await openOnTwoDevices(context, tournament);

  const form = await openCorrection(laptop, match);
  await typeResult(form, match, [11, 9]);
  const question = await askToClear(phone, match);
  await tap(question.getByRole("button", { name: "Wyczyść" }), matchForm(phone, match));

  const notice = laptop.getByText(`Mecz ${match.first} – ${match.second} nie ma już wyniku. Nie zapisano 11 : 9.`);
  await tap(saveButton(form), notice);

  await laptop.reload();
  expect(await readNextMatch(laptop)).toEqual(match);
  await expect(matchRow(laptop, match)).toContainText("Najbliższy mecz");
});

test("the first result typed on two devices is saved once and the second one is refused (risk #4)", async ({
  context,
  organizer,
}) => {
  const tournament = await organizer.createTournament(PLAYERS, { start: true });
  const { phone, laptop } = await openOnTwoDevices(context, tournament);
  const match = await readNextMatch(laptop);
  const form = matchForm(laptop, match);
  await typeResult(form, match, [7, 11]);

  await saveNextMatch(phone, [11, 7]);

  const notice = laptop.getByText(`Mecz ${match.first} – ${match.second} ma już wynik 11 : 7. Nie zapisano 7 : 11.`);
  await tap(saveButton(form), notice);
  await expectResult(laptop, match, [11, 7]);

  await laptop.reload();
  await expectResult(laptop, match, [11, 7]);
});

test("a tournament started on another device shows its schedule instead of taking another player (risk #4)", async ({
  context,
  organizer,
}) => {
  const tournament = await organizer.createTournament(PLAYERS);
  const { phone, laptop } = await openOnTwoDevices(context, tournament);

  await phone.getByRole("button", { name: "Rozpocznij turniej" }).click();
  await tap(
    phone.getByRole("button", { name: "Rozpocznij", exact: true }),
    phone.getByRole("heading", { name: "Terminarz" }),
  );

  await laptop.getByLabel("Imię lub ksywa").fill("Spóźniony");
  await laptop.getByRole("button", { name: "Dodaj" }).click();
  await expect(laptop.getByRole("heading", { name: "Terminarz" })).toBeVisible();
  await expect(laptop.getByText("Uczestnicy: 3 · Mecze: 3 · Kolejki: 3")).toBeVisible();
});

test("a start with a roster changed on another device is refused and the new roster shown (risk #4)", async ({
  context,
  organizer,
}) => {
  const tournament = await organizer.createTournament(PLAYERS);
  const { phone, laptop } = await openOnTwoDevices(context, tournament);

  await phone.getByLabel("Imię lub ksywa").fill("Zenek");
  await phone.getByRole("button", { name: "Dodaj" }).click();
  await expect(phone.getByRole("button", { name: "Edytuj: Zenek" })).toBeVisible();

  await laptop.getByRole("button", { name: "Rozpocznij turniej" }).click();
  await expect(laptop.getByText("Rozpocząć z 3 uczestnikami?")).toBeVisible();
  await tap(
    laptop.getByRole("button", { name: "Rozpocznij", exact: true }),
    laptop.getByText("Skład zmienił się w międzyczasie. Sprawdź go i rozpocznij turniej ponownie."),
  );
  await expect(laptop.getByRole("button", { name: "Edytuj: Zenek" })).toBeVisible();
  await expect(laptop.getByRole("heading", { name: "Terminarz" })).toBeHidden();
});

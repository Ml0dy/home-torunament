// Protects risk #3 from context/foundation/test-plan.md: a hasty tap or a typing mistake changes something that the
// organizer did not want, or a typed text disappears without a message.
import { expect, freezeTime, open, stall, test, uniqueName } from "./fixtures";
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

test("a draw and a missing number are refused and the typed numbers stay (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await readNextMatch(page);
  const form = matchForm(page, match);

  await typeResult(form, match, [2, 2]);
  await saveButton(form).click();
  await expect(form.getByText("Wynik nie może być równy. Ktoś musi wygrać.")).toBeVisible();
  await expect(form.getByLabel(match.first)).toHaveValue("2");

  await typeResult(form, match, [11, ""]);
  await saveButton(form).click();
  await expect(form.getByText("Podaj dwie liczby całkowite od 0 do 999.")).toBeVisible();
  await expect(form.getByLabel(match.first)).toHaveValue("11");
  await expect(form.getByLabel(match.second)).toBeFocused();

  await page.reload();
  expect(await readNextMatch(page)).toEqual(match);
});

test("a double tap on clearing only asks, and cancelling returns to the typed numbers (risk #3)", async ({
  page,
  organizer,
}) => {
  await page.clock.install();
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await saveNextMatch(page, [11, 7]);
  const form = await openCorrection(page, match);
  await typeResult(form, match, [21, 19]);
  const question = page.getByRole("form", { name: "Wyczyścić wynik 11 : 7? Mecz wróci do nierozegranych." });

  await freezeTime(page);
  await form.getByRole("button", { name: "Wyczyść wynik" }).click();
  await question.getByRole("button", { name: "Wyczyść" }).click();
  await expect(question.getByRole("button", { name: "Wyczyść" })).toBeVisible();
  await expectResult(page, match, [11, 7]);

  await page.clock.runFor(1_000);
  await question.getByRole("button", { name: "Anuluj" }).click();
  await expect(form.getByLabel(match.first)).toHaveValue("21");
  await expect(form.getByLabel(match.second)).toHaveValue("19");

  await page.reload();
  await expectResult(page, match, [11, 7]);
});

test("Escape leaves the question about clearing without clearing (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(PLAYERS, { start: true }));
  const match = await saveNextMatch(page, [11, 7]);
  const question = await askToClear(page, match);
  const form = matchForm(page, match);

  await expect(async () => {
    if (await question.isVisible()) await question.press("Escape", { timeout: 1_000 });
    await expect(form).toBeVisible({ timeout: 500 });
  }).toPass();
  await expectResult(page, match, [11, 7]);
});

test("a double tap on a slow connection creates one tournament (risk #3)", async ({ page, organizer }) => {
  const name = uniqueName();
  await page.goto("/dashboard");
  const release = await stall(page, "**/api/tournaments");
  let sent = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") sent++;
  });
  await page.getByLabel("Nazwa nowego turnieju").fill(name);
  // The second tap comes after the first request: the browser itself merges two submissions made at the same moment.
  // With the mouse, because `click()` would wait until the button is enabled again.
  const box = await page.getByRole("button", { name: "Utwórz turniej" }).boundingBox();
  if (!box) throw new Error("The button is not visible.");
  const tapButton = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await tapButton();
  await expect.poll(() => sent).toBe(1);
  await tapButton();
  release();
  await expect(page).toHaveURL(/\/tournaments\/[^/]+$/);

  await page.goto("/dashboard");
  const links = page.getByRole("link", { name });
  await expect(links.first()).toBeVisible();
  // Before the check, so a duplicate gets deleted too.
  for (const link of await links.all()) organizer.track({ name, path: (await link.getAttribute("href")) ?? "" });
  await expect(links).toHaveCount(1);
  expect(sent).toBe(1);
});

test("a double tap on the start only asks, and cancelling keeps the roster open (risk #3)", async ({
  page,
  organizer,
}) => {
  await page.clock.install();
  await open(page, await organizer.createTournament(PLAYERS));
  const start = page.getByRole("button", { name: "Rozpocznij turniej" });
  const confirm = page.getByRole("button", { name: "Rozpocznij", exact: true });

  await freezeTime(page);
  await start.click();
  await confirm.click();
  await expect(page.getByText("Rozpocząć z 3 uczestnikami? Składu nie będzie można zmienić.")).toBeVisible();
  await expect(confirm).toBeEnabled();
  await page.getByRole("button", { name: "Anuluj" }).click();
  await expect(start).toBeEnabled();

  await page.reload();
  await expect(start).toBeVisible();
  await expect(page.getByRole("heading", { name: "Terminarz" })).toBeHidden();
});

test("the start waits for a name that was typed but not added (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(PLAYERS));
  const field = page.getByLabel("Imię lub ksywa");
  const question = page.getByText(/^Rozpocząć z \d+ uczestnikami/);
  await field.fill("Zenek");
  await page.getByRole("button", { name: "Rozpocznij turniej" }).click();
  await expect(page.getByText("Przed startem dodaj to imię albo wyczyść pole.")).toBeVisible();
  await expect(field).toHaveValue("Zenek");
  await expect(question).toBeHidden();

  await field.fill("");
  await page.getByRole("button", { name: "Edytuj: Ewa" }).click();
  await page.getByRole("listitem").nth(1).getByRole("textbox").fill("Ewelina");
  await page.getByRole("button", { name: "Rozpocznij turniej" }).click();
  await expect(page.getByText("Przed startem zapisz albo anuluj tę zmianę.")).toBeVisible();
  await expect(question).toBeHidden();
});

test("a duplicate name is refused, stays in the field and is not saved (risk #3)", async ({ page, organizer }) => {
  await open(page, await organizer.createTournament(["Ala"]));
  const field = page.getByLabel("Imię lub ksywa");
  await field.fill("ala ");
  await page.getByRole("button", { name: "Dodaj" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(field).toHaveValue("ala");
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(1);
});

test("going back shows current data instead of an old list or roster (risk #3)", async ({ page, organizer }) => {
  const name = uniqueName();
  await page.goto("/dashboard");
  await page.getByLabel("Nazwa nowego turnieju").fill(name);
  await page.getByRole("button", { name: "Utwórz turniej" }).click();
  await page.waitForURL(/\/tournaments\/[^/]+$/);
  organizer.track({ name, path: new URL(page.url()).pathname });

  await page.goBack();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await page.getByRole("link", { name }).click();
  await open(page, { name, path: new URL(page.url()).pathname });
  await page.getByLabel("Imię lub ksywa").fill("Ala");
  await page.getByRole("button", { name: "Dodaj" }).click();
  await expect(page.getByRole("button", { name: "Edytuj: Ala" })).toBeVisible();

  await page.getByRole("link", { name: "← Moje turnieje" }).click();
  await expect(page.getByRole("heading", { name: "Moje turnieje" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Edytuj: Ala" })).toBeVisible();
});

// Protects risk #7 from context/foundation/test-plan.md: a deletion removes something that it should not.
import { expect, freezeTime, open, tap, test } from "./fixtures";

test("a started tournament is deleted only after its name is typed, and others stay (risk #7)", async ({
  page,
  organizer,
}) => {
  const other = await organizer.createTournament(["Ala", "Ewa", "Olek"], { start: true });
  const tournament = await organizer.createTournament(["Ala", "Ewa", "Olek"], { start: true });
  await open(page, tournament);

  await page.getByRole("button", { name: "Usuń turniej" }).click();
  const confirm = page.getByRole("button", { name: "Usuń", exact: true });
  const field = page.getByLabel("Aby potwierdzić, wpisz nazwę turnieju");
  await tap(confirm, page.getByText("Wpisz nazwę turnieju."));
  await field.fill(other.name);
  await confirm.click();
  await expect(page.getByText("Nazwa się nie zgadza. Wpisz ją tak, jak widać wyżej.")).toBeVisible();
  await expect(field).toHaveValue(other.name);

  await field.fill(tournament.name);
  await confirm.click();
  await page.waitForURL(/\/dashboard/);
  organizer.untrack(tournament);
  await expect(page.getByRole("link", { name: other.name })).toBeVisible();
  await expect(page.getByRole("link", { name: tournament.name })).toBeHidden();

  await page.goto(tournament.path);
  await expect(page.getByRole("heading", { name: "Nie znaleziono turnieju" })).toBeVisible();
});

test("a double tap on deleting only asks, and cancelling keeps the tournament (risk #7)", async ({
  page,
  organizer,
}) => {
  const tournament = await organizer.createTournament(["Ala"]);
  await page.clock.install();
  await open(page, tournament);
  const remove = page.getByRole("button", { name: "Usuń turniej" });
  const confirm = page.getByRole("button", { name: "Usuń", exact: true });

  await freezeTime(page);
  await remove.click();
  await confirm.click();
  await expect(page.getByText(`Usunąć turniej „${tournament.name}”?`)).toBeVisible();
  await expect(confirm).toBeEnabled();
  await page.getByRole("button", { name: "Anuluj" }).click();
  await expect(remove).toBeFocused();

  await page.reload();
  await expect(page.getByRole("button", { name: "Edytuj: Ala" })).toBeVisible();
});

test("a tournament started on another device needs its name before it is deleted (risk #7)", async ({
  context,
  page,
  organizer,
}) => {
  const tournament = await organizer.createTournament(["Ala", "Ewa", "Olek"]);
  await open(page, tournament);
  const phone = await context.newPage();
  await open(phone, tournament);
  await phone.getByRole("button", { name: "Rozpocznij turniej" }).click();
  await tap(
    phone.getByRole("button", { name: "Rozpocznij", exact: true }),
    phone.getByRole("heading", { name: "Terminarz" }),
  );

  await page.getByRole("button", { name: "Usuń turniej" }).click();
  await tap(
    page.getByRole("button", { name: "Usuń", exact: true }),
    page.getByLabel("Aby potwierdzić, wpisz nazwę turnieju"),
  );

  await phone.reload();
  await expect(phone.getByRole("heading", { name: "Terminarz" })).toBeVisible();
});

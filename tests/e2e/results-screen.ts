import { expect, type Locator, type Page } from "@playwright/test";
import { tap } from "./fixtures";

export interface Pair {
  first: string;
  second: string;
}

const nextMatchForm = (page: Page) =>
  page.getByRole("region", { name: "Najbliższy mecz" }).getByRole("form", { name: /^Wynik meczu: / });

/** The draw is random, so a test has to ask who plays. */
export async function readNextMatch(page: Page): Promise<Pair> {
  const label = await nextMatchForm(page).getAttribute("aria-label");
  const [first, second] = (label ?? "").replace("Wynik meczu: ", "").split(" – ");
  return { first, second };
}

export async function typeResult(form: Locator, { first, second }: Pair, result: [number | string, number | string]) {
  await form.getByLabel(first, { exact: true }).fill(String(result[0]));
  await form.getByLabel(second, { exact: true }).fill(String(result[1]));
}

export const saveButton = (form: Locator) => form.getByRole("button", { name: "Zapisz wynik" });

/** The form of the given match, on the top of the page or in the schedule. */
export const matchForm = (page: Page, { first, second }: Pair) =>
  page.getByRole("form", { name: `Wynik meczu: ${first} – ${second}` });

export const matchRow = (page: Page, { first, second }: Pair) =>
  page
    .getByRole("region", { name: "Terminarz" })
    .getByRole("listitem")
    // Exact, because one name can be the beginning of another.
    .filter({ has: page.getByText(first, { exact: true }) })
    .filter({ has: page.getByText(second, { exact: true }) });

export const correctButton = (page: Page, { first, second }: Pair) =>
  page.getByRole("button", { name: `Popraw wynik: ${first} – ${second}` });

/** Saves the next match and waits until the schedule shows its result. */
export async function saveNextMatch(page: Page, result: [number, number]): Promise<Pair> {
  const match = await readNextMatch(page);
  const form = matchForm(page, match);
  await typeResult(form, match, result);
  await tap(saveButton(form), correctButton(page, match));
  await expectResult(page, match, result);
  return match;
}

export async function openCorrection(page: Page, match: Pair) {
  const form = matchForm(page, match);
  await tap(correctButton(page, match), form);
  return form;
}

export async function correctResult(page: Page, match: Pair, result: [number, number]) {
  const form = await openCorrection(page, match);
  await typeResult(form, match, result);
  await tap(saveButton(form), correctButton(page, match));
  await expectResult(page, match, result);
}

/** Opens the question about clearing the shown result. */
export async function askToClear(page: Page, match: Pair) {
  const form = await openCorrection(page, match);
  const question = page.getByRole("form", { name: /^Wyczyścić wynik / });
  await tap(form.getByRole("button", { name: "Wyczyść wynik" }), question);
  return question;
}

export async function expectResult(page: Page, match: Pair, [first, second]: [number, number]) {
  await expect(matchRow(page, match)).toContainText(`${first} : ${second}`);
}

/** Place, points, matches, won, lost, small points and their balance. */
export async function expectStanding(page: Page, name: string, values: (string | RegExp)[]) {
  const row = page
    .getByRole("table", { name: "Tabela" })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
  await expect(row.getByRole("cell")).toHaveText(values);
}

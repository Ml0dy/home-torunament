// Protects risk #6 from context/foundation/test-plan.md: a person who is not signed in sees the organizer's data.
// No test here creates an account: nothing in the app can delete one afterwards.
import { expect, test } from "@playwright/test";
import { waitForHydration } from "./hydration";

test.use({ storageState: { cookies: [], origins: [] } });

test("pages of the organizer lead a signed-out person to signing in (risk #6)", async ({ page }) => {
  for (const path of ["/dashboard", "/tournaments/00000000-0000-4000-8000-000000000000"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/auth/signin");
    await expect(page.getByRole("button", { name: "Zaloguj się" })).toBeVisible();
  }
});

test("a wrong password signs nobody in and keeps the typed e-mail (risk #6)", async ({ page }) => {
  const username = process.env.E2E_USERNAME ?? "";
  await page.goto("/auth/signin");
  await waitForHydration(page);
  await page.getByLabel("E-mail").fill(username);
  await page.getByLabel("Hasło", { exact: true }).fill("nie-to-haslo");
  await page.getByRole("button", { name: "Zaloguj się" }).click();

  await expect(page.getByText("Nieprawidłowy e-mail lub hasło.")).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue(username);
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/auth/signin");
});

test("signing up with a taken e-mail leads to signing in with the same e-mail (risk #3)", async ({ page }) => {
  const username = process.env.E2E_USERNAME ?? "";
  await page.goto("/auth/signup");
  await waitForHydration(page);
  await page.getByLabel("E-mail").fill(username);
  await page.getByLabel("Hasło", { exact: true }).fill("nie-to-haslo");
  await page.getByRole("button", { name: "Załóż konto" }).click();

  const message = page.getByRole("alert").filter({ hasText: "Konto z tym adresem już istnieje." });
  await expect(message).toBeVisible();
  await waitForHydration(page);
  await message.getByRole("link", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL("/auth/signin");
  await expect(page.getByLabel("E-mail")).toHaveValue(username);
});

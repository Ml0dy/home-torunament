import { expect, test as setup } from "@playwright/test";
import { waitForHydration } from "./hydration";

setup("sign in once and save the session", async ({ page }) => {
  const username = process.env.E2E_USERNAME;
  const password = process.env.E2E_PASSWORD;
  if (!username || !password) {
    throw new Error("Set E2E_USERNAME and E2E_PASSWORD (see context/foundation/test-stack.md, section E2E).");
  }

  await page.goto("/auth/signin");
  await waitForHydration(page);
  await page.getByLabel("E-mail").fill(username);
  await page.getByLabel("Hasło", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();

  await page.waitForURL("/dashboard");
  await expect(page.getByRole("button", { name: "Wyloguj się" })).toBeVisible();

  await page.context().storageState({ path: "playwright/.auth/user.json" });
});

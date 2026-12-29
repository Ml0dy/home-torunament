import type { Page } from "@playwright/test";

/** Resolves when every React island is interactive; text typed earlier would be lost. */
export async function waitForHydration(page: Page) {
  await page.waitForFunction(() => !document.querySelector("astro-island[ssr]"));
}

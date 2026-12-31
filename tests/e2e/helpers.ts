import { expect, type Page } from '@playwright/test';

/** Open the English home page directory and wait for the search script to hydrate. */
export async function openDirectory(page: Page, path = '/en/') {
  await page.goto(path);
  await expect(page.locator('#tool-results [data-tool-card]').first()).toBeVisible();
  await expect(page.locator('[data-directory]')).toHaveAttribute('data-ready', 'true');
}

export const matchCount = (page: Page) => page.locator('#match-count');

export async function readMatchCount(page: Page): Promise<number> {
  return Number((await matchCount(page).textContent())?.replace(/\D/g, '') ?? '0');
}

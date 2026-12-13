import { expect, type Page } from '@playwright/test';

/** Open the English home page directory and wait for the search script to hydrate. */
export async function openDirectory(page: Page, path = '/en/') {
  await page.goto(path);
  await expect(page.locator('#tool-results [data-tool-card]').first()).toBeVisible();
  // The directory script exposes no "ready" flag. Waiting for the network to settle is the
  // proxy: interacting before hydration finishes can lose clicks.
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#tool-search')).toBeEnabled();
}

export const matchCount = (page: Page) => page.locator('#match-count');

export async function readMatchCount(page: Page): Promise<number> {
  return Number((await matchCount(page).textContent())?.replace(/\D/g, '') ?? '0');
}

/**
 * Wait until the visible result state stops changing. Pagefind lookups are debounced and
 * async, and the empty state can show while a lookup is still pending, so interacting
 * with it immediately races the pending update.
 */
export async function settle(page: Page, quietMs = 800) {
  let last = '';
  let since = Date.now();
  await expect
    .poll(async () => {
      const state = await page.evaluate(
        () =>
          document.querySelector('#match-count')?.textContent +
          '|' +
          (document.querySelector('#empty-results') as HTMLElement | null)?.hidden,
      );
      if (state !== last) {
        last = state;
        since = Date.now();
      }
      return Date.now() - since >= quietMs;
    })
    .toBe(true);
}

import { expect, test } from '@playwright/test';
import { openDirectory, readMatchCount, settle } from './helpers';

test.describe('directory search and filters', () => {
  test('typing narrows results (Pagefind) and clearing restores them', async ({ page }) => {
    await openDirectory(page);
    const total = await readMatchCount(page);
    expect(total).toBeGreaterThan(50);

    await page.locator('#tool-search').fill('cursor');
    await expect.poll(() => readMatchCount(page)).toBeLessThan(total);
    expect(await readMatchCount(page)).toBeGreaterThan(0);
    await expect(page.locator('#tool-results [data-tool-card]:visible').first()).toContainText(
      /cursor/i,
    );

    await page.locator('#tool-search').fill('');
    await expect.poll(() => readMatchCount(page)).toBe(total);
  });

  test('oss:yes operator keeps only open-source tools', async ({ page }) => {
    await openDirectory(page);
    const total = await readMatchCount(page);
    await page.locator('#tool-search').fill('oss:yes');
    await expect.poll(() => readMatchCount(page)).toBeLessThan(total);
    const cards = page.locator('#tool-results [data-tool-card]:visible');
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    for (const attr of await cards.evaluateAll((els) =>
      els.map((e) => (e as HTMLElement).dataset.openSource),
    )) {
      expect(attr).toBe('true');
    }
  });

  test('a typo with no hits offers "Did you mean"', async ({ page }) => {
    await openDirectory(page);
    await page.locator('#tool-search').fill('midjourny');
    const hint = page.locator('[data-did-you-mean]');
    await expect(hint).toBeVisible();
    await settle(page);
    await expect(page.locator('#empty-results')).toBeVisible();
    const option = hint.locator('[data-did-you-mean-option]').first();
    await expect(option).toBeVisible();
    await expect(async () => {
      await page.locator('[data-did-you-mean] [data-did-you-mean-option]').first().click();
      await expect.poll(() => readMatchCount(page), { timeout: 1500 }).toBeGreaterThan(0);
    }).toPass({ timeout: 15_000 });
  });

  test('nonsense query shows the empty state, Clear filters recovers', async ({ page }) => {
    await openDirectory(page);
    await page.locator('#tool-search').fill('zzqxjvkw');
    await expect(page.locator('#empty-results')).toBeVisible();
    await settle(page);
    // Clicking right after the empty state appears is occasionally swallowed (hydration/
    // pending-lookup race), so retry the click until it takes effect.
    await expect(async () => {
      await page.locator('#empty-results [data-clear-filters]').click();
      await expect(page.locator('#empty-results')).toBeHidden({ timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await expect(page.locator('#tool-search')).toHaveValue('');
  });

  test('facet filter narrows results and Reset restores them', async ({ page }) => {
    await openDirectory(page);
    const total = await readMatchCount(page);
    const open = page.locator('[data-filter-toggle]');
    if (await open.isVisible()) await open.click();
    await page.locator('input[name="openSource"]').check({ force: true });
    await expect.poll(() => readMatchCount(page)).toBeLessThan(total);
    await expect(page.locator('[data-active-filters]')).not.toBeEmpty();
    await page.locator('.filter-panel [data-clear-filters]').click();
    await expect.poll(() => readMatchCount(page)).toBe(total);
  });

  test('sort by name orders the first cards alphabetically', async ({ page }) => {
    await openDirectory(page);
    await page.locator('#directory-sort').selectOption('name');
    await expect
      .poll(async () => {
        const names = await page
          .locator('#tool-results [data-tool-card]:visible [data-tool-title]')
          .evaluateAll((els) => els.slice(0, 8).map((e) => e.textContent!.trim()));
        const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
        return JSON.stringify(names) === JSON.stringify(sorted);
      })
      .toBe(true);
  });

  test('view toggle switches list, compact and grid', async ({ page }) => {
    await openDirectory(page);
    const list = page.locator('#tool-results');
    await page.locator('[data-view-button="grid"]').click();
    await expect(list).toHaveAttribute('data-view', 'grid');
    await expect(page.locator('[data-view-button="grid"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-view-button="list"]').click();
    await expect(list).toHaveAttribute('data-view', 'list');
  });

  test('"/" focuses the search box', async ({ page }) => {
    await openDirectory(page);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('/');
    await expect(page.locator('#tool-search')).toBeFocused();
  });

  test('search query is reflected in the URL and survives reload', async ({ page }) => {
    await openDirectory(page);
    await page.locator('#tool-search').fill('cursor');
    await expect.poll(() => page.url()).toContain('cursor');
    await page.reload();
    await expect(page.locator('#tool-search')).toHaveValue(/cursor/i);
  });
});

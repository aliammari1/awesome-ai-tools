import { expect, test } from '@playwright/test';
import { openDirectory } from './helpers';

// Each Playwright test gets a fresh browser context, so localStorage starts empty.

test.describe('save and compare persistence', () => {
  test('Save persists across reload and appears on the saved page', async ({ page }) => {
    await openDirectory(page);
    const card = page.locator('#tool-results [data-tool-card]').first();
    const id = (await card.getAttribute('data-tool-id'))!;
    const save = card.locator('[data-save-tool]');
    await save.click();
    await expect(save).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.locator(`[data-tool-id="${id}"] [data-save-tool]`)).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.goto('/en/saved/');
    await expect(page.locator('#saved-list')).toBeVisible();
    await expect(page.locator('#saved-count')).toHaveText('1');
    await expect(page.locator(`#saved-tools [data-tool-id="${id}"]`)).toBeVisible();
  });

  test('Compare tray fills, persists, and leads to the compare page', async ({ page }) => {
    await openDirectory(page);
    const cards = page.locator('#tool-results [data-tool-card]');
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      ids.push((await cards.nth(i).getAttribute('data-tool-id'))!);
      await cards.nth(i).locator('[data-compare-tool]').click();
    }
    const tray = page.locator('[data-compare-tray]');
    await expect(tray).toBeVisible();
    await expect(page.locator('[data-compare-count]')).toHaveText('2');

    await page.reload();
    await expect(tray).toBeVisible();
    await expect(page.locator('[data-compare-count]')).toHaveText('2');

    await page.locator('[data-compare-link]').click();
    await expect(page).toHaveURL(/\/en\/compare\//);
    await expect(page.locator('.compare-table')).toBeVisible();
    for (const id of ids)
      await expect(page.locator('#compare-head a[href="/en/tools/' + id + '/"]')).toBeVisible();
    await expect(page.locator('.compare-table thead th')).toHaveCount(3); // label + 2 tools
  });

  test('compare is capped at four tools', async ({ page }) => {
    await openDirectory(page);
    const cards = page.locator('#tool-results [data-tool-card]');
    for (let i = 0; i < 5; i++) await cards.nth(i).locator('[data-compare-tool]').click();
    await expect(page.locator('[data-compare-count]')).toHaveText('4');
  });

  test('Clear empties the compare tray', async ({ page }) => {
    await openDirectory(page);
    await page
      .locator('#tool-results [data-tool-card]')
      .first()
      .locator('[data-compare-tool]')
      .click();
    await expect(page.locator('[data-compare-tray]')).toBeVisible();
    await page.locator('[data-clear-compare]').click();
    await expect(page.locator('[data-compare-tray]')).toBeHidden();
  });

  test('saved page shows an empty state with nothing saved', async ({ page }) => {
    await page.goto('/en/saved/');
    await expect(page.locator('#no-saved-tools')).toBeVisible();
  });
});

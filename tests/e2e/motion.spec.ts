import { expect, test } from '@playwright/test';

// The other specs run with reduced motion (see playwright.config.ts). These cover the default.
test.describe('default motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('page scrolls smoothly and back-to-top returns to the top', async ({ page }) => {
    await page.goto('/en/');
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior))
      .toBe('smooth');
    await page.evaluate(() => window.scrollTo({ top: 3000, behavior: 'instant' }));
    const back = page.locator('[data-slot="back-to-top"]');
    await expect(back).toBeVisible();
    // Dispatched rather than clicked: a real click would chase the page while it scrolls.
    await back.dispatchEvent('click');
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBe(0);
  });
});

test.describe('reduced motion', () => {
  test('scrolling is instant', async ({ page }) => {
    await page.goto('/en/');
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
    ).toBe('auto');
  });
});

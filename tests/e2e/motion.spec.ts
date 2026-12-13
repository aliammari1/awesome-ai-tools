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
    await back.click();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBe(0);
  });
});

test.describe('reduced motion', () => {
  test('scrolling is instant', async ({ page }) => {
    await page.goto('/en/');
    // With smooth scrolling, scrollY would still be near 0 right after the call.
    const y = await page.evaluate(() => {
      window.scrollTo(0, 3000);
      return window.scrollY;
    });
    expect(y).toBeGreaterThan(2000);
  });
});

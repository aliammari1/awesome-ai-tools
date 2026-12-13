import { expect, test } from '@playwright/test';
import { openDirectory } from './helpers';

test.describe('site shell', () => {
  test('locale switch en -> ja -> ar sets lang and dir', async ({ page }) => {
    await page.goto('/en/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.locator('.lang-switch summary').first().click();
    await page.locator('[data-lang-link="ja"]').first().click();
    await expect(page).toHaveURL(/\/ja\//);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.locator('html')).not.toHaveAttribute('dir', 'rtl');
    await page.locator('.lang-switch summary').first().click();
    await page.locator('[data-lang-link="ar"]').first().click();
    await expect(page).toHaveURL(/\/ar\//);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });

  test('theme toggle flips the dark class and persists', async ({ page }) => {
    await page.goto('/en/');
    const html = page.locator('html');
    const before = await html.evaluate((e) => e.classList.contains('dark'));
    await page.locator('[data-slot="theme-toggle"]').first().click();
    await expect.poll(() => html.evaluate((e) => e.classList.contains('dark'))).toBe(!before);
    await page.reload();
    await expect.poll(() => html.evaluate((e) => e.classList.contains('dark'))).toBe(!before);
  });

  test('tool detail page renders and external links use noopener', async ({ page }) => {
    await openDirectory(page);
    const first = page.locator('#tool-results [data-tool-card] [data-tool-title]').first();
    const name = (await first.textContent())!.trim();
    await first.click();
    await expect(page).toHaveURL(/\/en\/tools\//);
    await expect(page.locator('h1')).toContainText(name);
    const external = page.locator('main a[target="_blank"]');
    expect(await external.count()).toBeGreaterThan(0);
    for (const rel of await external.evaluateAll((els) =>
      els.map((e) => e.getAttribute('rel') ?? ''),
    )) {
      expect(rel).toContain('noopener');
    }
  });

  test('category page lists tools', async ({ page }) => {
    await page.goto('/en/categories/ai-agents/');
    await expect(page.locator('#tool-results [data-tool-card]').first()).toBeVisible();
  });

  test('mobile menu opens at 390px', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto('/en/');
    await page.locator('[data-nav-toggle]').click();
    await expect(page.locator('#mobile-nav')).toBeVisible();
    await ctx.close();
  });
});

test.describe('mobile viewport has no horizontal scroll', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const path of ['/en/', '/en/tools/cursor/', '/en/compare/', '/en/saved/']) {
    test(path, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

// Regression guard: an inline style="" attribute violates the page CSP and logs a console error.
test('home page logs no console errors (CSP inline-style violation)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/en/');
  await page.waitForLoadState('networkidle');
  expect(errors).toEqual([]);
});

// Regression: the palette follows `color-scheme`, which the site sets from data-theme. The toggle
// used to flip only a `.dark` class, so choosing "light" on a dark-mode OS did nothing.
for (const scheme of ['dark', 'light'] as const) {
  test.describe(`theme toggle on a ${scheme} OS`, () => {
    test.use({ colorScheme: scheme });

    test('switches the page and persists across reload', async ({ page }) => {
      const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const isDark = (rgb: string) => Number(rgb.match(/\d+/g)?.[0]) < 60;

      await page.goto('/en/');
      expect(isDark(await background())).toBe(scheme === 'dark');

      const toggle = page.locator('[data-slot="theme-toggle"]').first();
      await toggle.click();
      await expect.poll(async () => isDark(await background())).toBe(scheme !== 'dark');
      await expect(toggle).toHaveAttribute('aria-pressed', String(scheme !== 'dark'));

      await page.reload();
      expect(isDark(await background())).toBe(scheme !== 'dark');

      await page.locator('[data-slot="theme-toggle"]').first().click();
      await expect.poll(async () => isDark(await background())).toBe(scheme === 'dark');
    });
  });
}

test('tool pages link to listing history in each language', async ({ page }) => {
  for (const [lang, id, reference] of [
    ['en', 'launch-automation-redesign', 'pull/579'],
    ['fr', 'comfyui', 'issues/11'],
    ['ar', 'ollama', 'blob/'],
    ['ja', 'ideoy', 'commit/'],
  ]) {
    await page.goto('/' + lang + '/tools/' + id + '/');
    const link = page.locator(
      '.spec a[lang="' +
        lang +
        '"][href^="https://github.com/aliammari1/awesome-ai-tools/' +
        reference +
        '"]',
    );
    await expect(link).toBeVisible();
    await expect(link).toHaveText(/\S/);
  }
});

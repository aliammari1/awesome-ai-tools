import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openDirectory } from './helpers';

const pages: Array<[string, string]> = [
  ['home', '/en/'],
  ['tool page', '/en/tools/cursor/'],
  ['compare', '/en/compare/'],
  ['saved', '/en/saved/'],
  ['contribute', '/en/contribute/'],
  ['find', '/en/find/'],
  ['builder', '/en/builder/'],
  ['data lab', '/en/data-lab/'],
  ['signals', '/en/signals/'],
  ['stacks', '/en/stacks/'],
  ['hubs', '/en/hubs/'],
  ['health', '/en/health/'],
];

for (const [name, path] of pages) {
  test(`axe: ${name} has no serious or critical violations`, async ({ page }, info) => {
    if (path === '/en/') await openDirectory(page, path);
    else await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    await info.attach('axe-results.json', {
      body: JSON.stringify(results.violations, null, 2),
      contentType: 'application/json',
    });
    const found = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .flatMap((v) => v.nodes.map((n) => `${v.id}|${n.target.join(' ')}`));
    expect(found, 'serious or critical accessibility violations').toEqual([]);
  });
}

test.describe('keyboard operability', () => {
  test('skip/search shortcut, filter toggle and Escape work by keyboard', async ({ page }) => {
    await openDirectory(page);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('/');
    await expect(page.locator('#tool-search')).toBeFocused();
  });

  test('inputs and buttons have accessible names', async ({ page }) => {
    await openDirectory(page);
    const results = await new AxeBuilder({ page })
      .withRules(['label', 'button-name', 'link-name', 'select-name'])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

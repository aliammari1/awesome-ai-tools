import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSitemapOptions,
  sitemapFilter,
  sitemapLocales,
} from '../src/lib/sitemap-options.mjs';
import { htmlLang, locales } from '../src/lib/locales.ts';

const o = 'https://docs.aliammari.dev';

test('sitemap locale map matches the site locales', () => {
  assert.deepEqual(sitemapLocales, htmlLang);
  assert.deepEqual(Object.keys(sitemapLocales), [...locales]);
});

test('noindex utility pages, root redirect and 404 are excluded', () => {
  for (const p of ['/', '/404/', '/en/compare/', '/fr/saved/', '/de/privacy/']) {
    assert.equal(sitemapFilter(o + p), false, p);
  }
  for (const p of ['/en/', '/en/tools/adalo/', '/ja/categories/ai-agents/', '/en/collections/']) {
    assert.equal(sitemapFilter(o + p), true, p);
  }
});

test('serialize adds x-default and a catalog-derived lastmod', () => {
  const { serialize } = createSitemapOptions();
  const item = serialize({
    url: `${o}/fr/tools/adalo/`,
    links: [
      { url: `${o}/en/tools/adalo/`, lang: 'en' },
      { url: `${o}/fr/tools/adalo/`, lang: 'fr' },
    ],
  });
  assert.deepEqual(item.links.at(-1), { url: `${o}/en/tools/adalo/`, lang: 'x-default' });
  assert.match(item.lastmod, /^\d{4}-\d{2}-\d{2}$/);
});

test('serialize does not duplicate x-default on a shared links array', () => {
  const { serialize } = createSitemapOptions();
  const links = [
    { url: `${o}/en/`, lang: 'en' },
    { url: `${o}/fr/`, lang: 'fr' },
  ];
  const out = [`${o}/en/`, `${o}/fr/`].map((url) => serialize({ url, links }));
  for (const item of out) assert.equal(item.links.filter((l) => l.lang === 'x-default').length, 1);
  assert.equal(links.length, 2);
});

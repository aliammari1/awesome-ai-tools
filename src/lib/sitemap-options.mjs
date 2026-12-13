// Options for @astrojs/sitemap. Plain .mjs so astro.config.mjs can import it
// (the config cannot use astro:content). Reads the catalog JSON directly.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { entryDate } from './provenance.ts';
import { isStale, translationSchema } from './translations-schema.ts';

import { SITE_URL } from './site.ts';

export const SITE = SITE_URL;

// Keep in sync with src/lib/locales.ts (htmlLang). Covered by tests/seo-sitemap.test.mjs.
export const sitemapLocales = {
  en: 'en',
  fr: 'fr',
  ar: 'ar',
  es: 'es',
  de: 'de',
  zh: 'zh-Hans',
  ja: 'ja',
};

// Utility pages that are noindex (or a bare redirect) never belong in the sitemap.
const EXCLUDED = new Set(['compare', 'saved', 'privacy', 'data-lab']);

// Hubs that currently have no tools are rendered noindex, so they stay out of the sitemap. When
// a hub gains tools, remove it here. tests/built-site-noindex.test.mjs fails if this drifts.
const EMPTY_HUBS = new Set([
  'agent-ready',
  'self-hosted',
  'local-ai',
  'checked',
  'changed',
  'retired',
]);

const FLOOR_DATE = '2026-09-21';

function loadDates(root = process.cwd()) {
  const dir = join(root, 'catalog', 'tools');
  const toolDates = new Map();
  const categoryDates = new Map();
  const descriptions = new Map();
  let newest = FLOOR_DATE;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const tool = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    if (tool.status && tool.status !== 'listed') continue;
    if (!tool.source && !tool.provenance) continue;
    const date = entryDate(tool);
    toolDates.set(file.replace(/\.json$/, ''), date);
    descriptions.set(file.replace(/\.json$/, ''), tool.description);
    if (date > (categoryDates.get(tool.category) ?? '')) categoryDates.set(tool.category, date);
    if (date > newest) newest = date;
  }
  return { toolDates, categoryDates, descriptions, newest };
}

/**
 * Tool pages in a non-English locale are only real (indexable, in hreflang clusters) when a
 * reviewed, current, non-illustrative translation exists. Mirrors hasReviewedTranslation() in
 * src/lib/translations.ts, reading catalog/translations directly (the config cannot use astro:content).
 */
export function loadReviewedTranslations(root = process.cwd(), descriptions = new Map()) {
  const reviewed = new Set(); // `${locale}/${toolId}`
  const base = join(root, 'catalog', 'translations');
  let locales;
  try {
    locales = readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return reviewed;
  }
  for (const dir of locales) {
    for (const file of readdirSync(join(base, dir.name)).filter((f) => f.endsWith('.json'))) {
      const id = file.replace(/\.json$/, '');
      const english = descriptions.get(id);
      if (english === undefined) continue;
      let parsed;
      try {
        parsed = translationSchema.safeParse(
          JSON.parse(readFileSync(join(base, dir.name, file), 'utf8')),
        );
      } catch {
        continue;
      }
      if (!parsed.success || parsed.data.illustrative || isStale(parsed.data, english)) continue;
      reviewed.add(`${dir.name}/${id}`);
    }
  }
  return reviewed;
}
/** Split a sitemap URL into [locale, section, slug], or null for non-locale pages. */
export function parseLocaleUrl(url) {
  const parts = new URL(url).pathname.split('/').filter(Boolean);
  if (!parts.length || !(parts[0] in sitemapLocales)) return null;
  return { locale: parts[0], section: parts[1], slug: parts[2] };
}

export function sitemapFilter(url) {
  const parsed = parseLocaleUrl(url);
  if (!parsed) return false; // root redirect, 404, anything outside a locale
  if (EXCLUDED.has(parsed.section)) return false;
  // Alternatives pages are English-only, so other locales render them noindex.
  if (parsed.section === 'alternatives' && parsed.locale !== 'en') return false;
  if (parsed.section === 'hubs' && parsed.slug && EMPTY_HUBS.has(parsed.slug)) return false;
  // The providers index is noindex until at least one provider record exists. Remove this rule
  // when the first one lands (tests/built-site-noindex.test.mjs fails if it drifts).
  if (parsed.section === 'providers' && !parsed.slug) return false;
  return true;
}

const DISCOVERY_SECTIONS = new Set(['hubs', 'start', 'categories', 'collections', 'stacks']);

/** Home 1.0; discovery dimensions (index and detail) 0.8; alternatives and tools 0.6; rest 0.4. */
export function priorityFor(parsed) {
  if (!parsed) return { priority: 0.4, changefreq: 'monthly' };
  if (!parsed.section) return { priority: 1.0, changefreq: 'daily' };
  if (DISCOVERY_SECTIONS.has(parsed.section))
    return { priority: parsed.slug ? 0.7 : 0.8, changefreq: 'weekly' };
  if (parsed.section === 'tools' || parsed.section === 'alternatives')
    return { priority: 0.6, changefreq: 'weekly' };
  return { priority: 0.4, changefreq: 'monthly' };
}

export function createSitemapOptions(root) {
  const { toolDates, categoryDates, descriptions, newest } = loadDates(root);
  const reviewed = loadReviewedTranslations(root, descriptions);
  const isReviewed = (parsed) =>
    parsed.locale === 'en' || reviewed.has(`${parsed.locale}/${parsed.slug}`);
  return {
    filter(url) {
      if (!sitemapFilter(url)) return false;
      const parsed = parseLocaleUrl(url);
      // Fallback tool pages (English text under a translated locale) are noindex: keep them out.
      if (parsed?.section === 'tools' && parsed.slug && !isReviewed(parsed)) return false;
      return true;
    },
    i18n: { defaultLocale: 'en', locales: sitemapLocales },
    serialize(item) {
      const parsed = parseLocaleUrl(item.url);
      let lastmod = newest;
      if (parsed?.section === 'tools' && parsed.slug)
        lastmod = toolDates.get(parsed.slug) ?? newest;
      else if (parsed?.section === 'categories' && parsed.slug)
        lastmod = categoryDates.get(parsed.slug) ?? newest;
      item.lastmod = lastmod;
      // Advisory only (Google ignores them); engines that read them get a sane hierarchy.
      const rank = priorityFor(parsed);
      item.priority = rank.priority;
      item.changefreq = rank.changefreq;
      if (parsed?.section === 'tools' && parsed.slug && item.links?.length) {
        // Advertise only truly translated variants (English is always one).
        item.links = item.links.filter((link) => {
          const lang = Object.entries(sitemapLocales).find(([, tag]) => tag === link.lang)?.[0];
          return lang === 'en' || (lang && reviewed.has(`${lang}/${parsed.slug}`));
        });
      }
      if (parsed && item.links?.length) {
        const en = item.links.find((link) => link.lang === 'en');
        // Copy: the integration shares one links array across a page's locale variants.
        if (en && !item.links.some((link) => link.lang === 'x-default'))
          item.links = [...item.links, { url: en.url, lang: 'x-default' }];
      }
      return item;
    },
  };
}

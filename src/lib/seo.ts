// Small shared SEO helpers for landing pages (hubs, start goals, categories, collections,
// stacks, alternatives). Pure functions: no Astro imports, so tests and scripts can use them.
//
// Rules applied across the site (ALI-283):
// - A page is its own canonical. Translated pages are canonical to themselves and carry
//   hreflang (see BaseLayout). Sort, filter and pagination state lives in the client and never
//   in a URL, so facet combinations do not create extra indexable URLs.
// - A listing page is indexable only when it has at least MIN_INDEXABLE_ITEMS entries. Thinner
//   pages render `noindex,follow` and stay out of the sitemap.
// - Every landing page links to its parent index and to sibling dimensions (see landingLinks).
import type { Locale } from './locales.ts';
import { buildCollectionPageJsonLd } from './structured-data.ts';

export const MIN_INDEXABLE_ITEMS = 3;

/** True when a facet or list page has enough real entries to deserve indexing. */
export function isIndexableFacet(count: number, min: number = MIN_INDEXABLE_ITEMS): boolean {
  return count >= min;
}

/** Top-level discovery dimensions: URL segment -> breadcrumb label. */
export const dimensionLabels: Record<string, string> = {
  categories: 'Categories',
  collections: 'Collections',
  hubs: 'Hubs',
  start: 'Start Here',
  stacks: 'Stacks',
  alternatives: 'Alternatives',
};

/** Cross-links every landing page should offer, in a stable order (path relative to locale). */
export const dimensionLinks = Object.entries(dimensionLabels).map(([segment, label]) => ({
  label,
  href: `/${segment}/`,
}));

/**
 * Minimal CollectionPage for a dimension page, derived from the URL alone. Used by BaseLayout
 * when a page passes no JSON-LD of its own, so every dimension index and detail page carries
 * CollectionPage without per-page code (BreadcrumbList comes from PageHeader). Pages that know their entries should
 * pass buildCollectionPageJsonLd({ items }) themselves to add the ItemList.
 */
export function deriveLandingJsonLd(opts: {
  origin: string;
  locale: Locale;
  pathname: string;
  title: string;
  description: string;
}): Record<string, unknown> | undefined {
  const parts = opts.pathname.split('/').filter(Boolean);
  const [localePart, segment, slug] = parts;
  if (localePart !== opts.locale || !segment || !(segment in dimensionLabels)) return undefined;
  if (parts.length > 3 || (!slug && parts.length !== 2)) return undefined;
  return buildCollectionPageJsonLd({
    origin: opts.origin,
    locale: opts.locale,
    path: opts.pathname,
    name: opts.title,
    description: opts.description,
  });
}

/** Does a JSON-LD value (single or list) already describe the page as a collection? */
export function hasCollectionPage(
  jsonLd: Record<string, unknown> | Array<Record<string, unknown>> | undefined,
): boolean {
  if (!jsonLd) return false;
  return (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).some(
    (entry) => entry['@type'] === 'CollectionPage',
  );
}

import type { Tool } from './catalog';
import { htmlLang, type Locale } from './locales.ts';
import { SITE_URL } from './site.ts';

export function buildWebSiteJsonLd(
  origin: string,
  locale: Locale,
  siteName: string,
  description: string,
) {
  const baseUrl = origin.replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName,
    url: `${baseUrl}/${locale}/`,
    inLanguage: htmlLang[locale],
    description,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${baseUrl}/${locale}/?q={search_term_string}#directory`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildItemListJsonLd(
  origin: string,
  locale: Locale,
  name: string,
  items: Array<Pick<Tool, 'id' | 'name' | 'description'>>,
) {
  const baseUrl = origin.replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.slice(0, 24).map((tool, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: tool.name,
      description: tool.description,
      url: `${baseUrl}/${locale}/tools/${tool.id}/`,
    })),
  };
}

export function buildBreadcrumbJsonLd(
  origin: string,
  crumbs: Array<{ label: string; href: string }>,
  currentTitle: string,
  currentPathname: string,
) {
  const baseUrl = origin.replace(/\/$/, '');
  const all = [...crumbs, { label: currentTitle, href: currentPathname }];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: all.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.label,
      item: `${baseUrl}${crumb.href.startsWith('/') ? crumb.href : '/' + crumb.href}`,
    })),
  };
}

/**
 * Factual schema.org SoftwareApplication data for a tool page.
 *
 * Rules (see Google's general structured-data guidelines):
 * - Only listed tools are described; deprecated or discontinued ones return undefined.
 * - Every property comes straight from the catalog record. Unknown values are omitted.
 * - No aggregateRating or review: the catalog has no genuine user ratings, and
 *   inventing them would be misleading markup.
 * - No `offers`: a valid Offer needs a verified price and currency, which the catalog
 *   does not record. `isAccessibleForFree` is emitted only for a tool recorded as
 *   "free" whose metadata has a verification date. Open source does not imply free
 *   access to a hosted product, so it is not used for that field.
 * - Google's SoftwareApplication rich result needs ratings or reviews plus offers, so
 *   these pages are not expected to qualify for it; the markup still describes the entity.
 */
export function buildSoftwareApplicationJsonLd(
  origin: string,
  locale: Locale,
  tool: Tool,
  categoryName: string,
): Record<string, unknown> | undefined {
  if (tool.status !== 'listed' || !tool.name || !tool.url || !tool.description) return undefined;
  const baseUrl = origin.replace(/\/$/, '');
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name,
    description: tool.description,
    applicationCategory: categoryName,
    url: `${baseUrl}/${locale}/tools/${tool.id}/`,
    sameAs: tool.url,
  };
  if (tool.subcategory?.name) data.applicationSubCategory = tool.subcategory.name;
  if (tool.pricing === 'free' && tool.lastChecked) data.isAccessibleForFree = true;
  if (tool.tags && tool.tags.length) data.keywords = tool.tags.join(', ');
  return data;
}

type ListEntry = { id: string; name: string; description?: string };

/**
 * CollectionPage for a landing page that lists catalog entries (hub, category, collection,
 * stack, start goal). `mainEntity` is an ItemList of the entries actually shown on the page,
 * so the markup always matches visible content. The list is capped at 24 entries like
 * buildItemListJsonLd; `numberOfItems` is the real total.
 */
export function buildCollectionPageJsonLd(opts: {
  origin?: string;
  locale: Locale;
  /** Site path of this page, for example `/en/hubs/open-source/`. */
  path: string;
  name: string;
  description: string;
  items?: ListEntry[];
  /** Parent pages from the top: label + site path. The current page is appended. */
  crumbs?: Array<{ label: string; href: string }>;
}): Record<string, unknown> {
  const baseUrl = (opts.origin ?? SITE_URL).replace(/\/$/, '');
  const url = `${baseUrl}${opts.path}`;
  const page: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#collection`,
    name: opts.name,
    description: opts.description,
    url,
    inLanguage: htmlLang[opts.locale],
    isPartOf: { '@type': 'WebSite', name: 'Awesome AI Tools', url: `${baseUrl}/${opts.locale}/` },
  };
  if (opts.crumbs)
    page.breadcrumb = buildBreadcrumbJsonLd(baseUrl, opts.crumbs, opts.name, opts.path);
  if (opts.items && opts.items.length) {
    page.mainEntity = {
      '@type': 'ItemList',
      numberOfItems: opts.items.length,
      itemListOrder: 'https://schema.org/Unordered',
      itemListElement: opts.items.slice(0, 24).map((tool, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: tool.name,
        url: `${baseUrl}/${opts.locale}/tools/${tool.id}/`,
      })),
    };
  }
  return page;
}

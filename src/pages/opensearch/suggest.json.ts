import type { APIRoute } from 'astro';
import { getCatalog } from '../../lib/catalog';
import { siteOrigin } from '../../lib/site';

export const prerender = true;

/**
 * Search suggestions in the OpenSearch Suggestions 1.1 shape:
 * [query, completions, descriptions, urls]. Generated at build time from listed tool names.
 * A static file cannot filter by prefix, so `query` is empty and the full list is returned;
 * clients are expected to filter by prefix themselves.
 */
export const GET: APIRoute = async ({ site }) => {
  const origin = siteOrigin(site);
  const { tools, categories } = await getCatalog();
  const categoryName = new Map(categories.map((category) => [category.id, category.name]));
  const sorted = [...tools].sort(
    (a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'),
  );
  const body = [
    '',
    sorted.map((tool) => tool.name),
    sorted.map((tool) => categoryName.get(tool.category) ?? tool.category),
    sorted.map((tool) => `${origin}/en/tools/${tool.id}/`),
  ];
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/x-suggestions+json; charset=utf-8' },
  });
};

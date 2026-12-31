import type { APIRoute } from 'astro';
import { getCatalog, newestCatalogDate } from '../lib/catalog';
import { siteOrigin } from '../lib/site';

export const prerender = true;

/**
 * Whole catalog as plain Markdown for agents. Generated from the same records as
 * /api/tools.json at build time, so it cannot drift from the source data.
 */
export const GET: APIRoute = async ({ site }) => {
  const { tools, categories } = await getCatalog();
  const origin = siteOrigin(site);
  const NR = 'not recorded';
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

  const lines = [
    '# Awesome AI Tools: full catalog',
    '',
    '> Every listed catalog record, grouped by domain and sorted alphabetically (order is not a quality signal). Records are not endorsements. "not recorded" means unknown, not "no".',
    '',
    `- Records: ${tools.length}`,
    `- Last catalog update: ${newestCatalogDate(tools)}`,
    `- Overview and data formats: ${origin}/llms.txt`,
    `- Structured data: ${origin}/api/tools.json`,
    '',
    'Line format: `- [Name](url) (id: slug) - description. pricing: P; open source: O; tags: T; last checked: D`',
    '',
  ];

  for (const category of categories) {
    const inCategory = tools.filter((t) => t.category === category.id).sort(byName);
    if (inCategory.length === 0) continue;
    lines.push(`## ${category.name}`, '', category.description, '');
    for (const t of inCategory) {
      const open =
        t.openSource === null || t.openSource === undefined ? NR : t.openSource ? 'yes' : 'no';
      const sub = t.subcategory ? `${t.subcategory.name}. ` : '';
      const status = t.status === 'listed' ? '' : ` status: ${t.status};`;
      lines.push(
        `- [${t.name}](${t.url}) (id: ${t.id}) - ${sub}${t.description}${status} pricing: ${t.pricing ?? NR}; open source: ${open}; tags: ${t.tags?.length ? t.tags.join(', ') : NR}; last checked: ${t.lastChecked ?? NR}`,
      );
    }
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

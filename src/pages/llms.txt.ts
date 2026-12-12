import type { APIRoute } from 'astro';
import { countByCategory, getCatalog, newestCatalogDate } from '../lib/catalog';
import { curatedCollections } from '../lib/collections';
import { siteOrigin } from '../lib/site';

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const { tools, categories } = await getCatalog();
  const origin = siteOrigin(site);
  const counts = countByCategory(tools);
  const openSourceCount = tools.filter((t) => t.openSource === true).length;
  const lastUpdated = newestCatalogDate(tools);

  const lines = [
    '# Awesome AI Tools',
    '',
    '> An open, plainly described catalog of AI tools. Maintained as JSON records under CC0 1.0 Public Domain, with zero rankings, zero paid placements and zero affiliate links.',
    '',
    `- Listed tools: ${tools.length}`,
    `- Primary domains: ${categories.length}`,
    `- Open-source tools: ${openSourceCount}`,
    `- Last catalog update: ${lastUpdated}`,
    '',
    '## How to read the data',
    '',
    '- Each tool is one JSON record in `catalog/tools/<id>.json`; `<id>` is the stable slug used in URLs and the API.',
    '- Core fields: `name`, `url`, `description`, `category` (primary domain), `subcategory`, `pricing` (free | freemium | paid | contact-sales), `openSource` (true | false), `tags`, `lastChecked`, `metadataSourceUrl`, `status` (listed | deprecated | discontinued).',
    '- Optional v2 / v2.1 fields (absent means unknown): `provenance`, `entityType`, `providerId`, `openness` (kind, SPDX license, sourceUrl, selfHostable), `protocols` (MCP, Agent Skills, A2A, OpenAPI, WebMCP, REST/GraphQL), `interfaces`, `platforms`, `deployment`, `pricingDetail`, `lifecycle`, `capabilities`, `useCases`, `relationships`, `bestFor`, `privacy`, `modelCompatibility`, `evidence`, `verification`, `awesomePick`.',
    '- `null` or absent means unknown, not "no". Unknown metadata is never guessed or inferred. Say "not recorded" when quoting it.',
    '- Listing is not endorsement. There are no rankings, scores or "best" labels, and order is not a quality signal.',
    '- No sponsored slots and no affiliate or tracking parameters in any URL.',
    '- Records are CC0 1.0. Freshness: see `lastChecked`, `verification`, and `evidence` per record and the catalog update date above.',
    '',
    '## Machine-readable endpoints',
    '',
    `- [Full tools JSON](${origin}/api/tools.json): All ${tools.length} listed catalog records (including v2 fields).`,
    `- [Categories JSON](${origin}/api/categories.json): All ${categories.length} domain definitions and counts.`,
    `- [Tools CSV](${origin}/api/tools.csv): Spreadsheet export of listed tools.`,
    `- [Catalog Parquet](${origin}/data/latest/catalog.parquet): Columnar dataset for DuckDB, Polars, or browser exploration ([manifest](${origin}/data/latest/manifest.json)).`,
    `- [Catalog JSON Schema](${origin}/api/schema.json): Validation schema for v1 and v2 tool entries.`,
    `- [Full catalog as Markdown](${origin}/llms-full.txt): Every listed record, one line each, generated from the same data at build time.`,
    `- [Global Atom Feed](${origin}/feed.xml): Recent catalog additions.`,
    `- [Sitemap](${origin}/sitemap-index.xml): Localized URLs across 7 languages.`,
    '',
    '## Primary pages',
    '',
    `- [Directory Home](${origin}/en/)`,
    `- [Find My Tool](${origin}/en/find/): Plain-language deterministic intent parser over recorded fields.`,
    `- [Stack Builder](${origin}/en/builder/): Assemble and share a custom AI tool stack.`,
    `- [Compare Tools](${origin}/en/compare/): Side-by-side comparison of up to four tools.`,
    `- [Saved Workspace](${origin}/en/saved/): Local-only lists, notes, tags and shareable links.`,
    `- [Curated Collections](${origin}/en/collections/)`,
    `- [Start Here: task-based journeys](${origin}/en/start/)`,
    `- [Hubs: open-source, self-hosted, local, agent-ready & recent tools](${origin}/en/hubs/)`,
    `- [Stacks: community-contributed tool combinations](${origin}/en/stacks/)`,
    `- [Alternatives: same-type tools from recorded data, unranked](${origin}/en/alternatives/)`,
    `- [Providers: model providers and organizations](${origin}/en/providers/)`,
    `- [Signals: protocol, openness and freshness coverage](${origin}/en/signals/)`,
    `- [Data Lab: browser Parquet explorer and DuckDB SQL generator](${origin}/en/data-lab/)`,
    `- [Tool of the Week: weekly editorial pick with recorded facts](${origin}/en/tool-of-the-week/)`,
    `- [Catalog Health: how complete the recorded data is](${origin}/en/health/)`,
    `- [Link-Health Report](${origin}/en/link-health/)`,
    `- [Atom Feeds: new, updated, open source and per category](${origin}/feeds/)`,
    `- [Catalog Insights](${origin}/en/insights/)`,
    `- [Catalog Changelog](${origin}/en/changelog/)`,
    `- [Curation Methodology](${origin}/en/about/methodology/)`,
    `- [Privacy & Local Storage](${origin}/en/privacy/)`,
    `- [Contribute / Add a Tool](${origin}/en/contribute/)`,
    '- [Source repository](https://github.com/aliammari1/awesome-ai-tools): Catalog records, schema, contribution guide (CONTRIBUTING.md) and validation scripts.',
    '',
    '## Domains',
    '',
    ...categories.map(
      (cat) =>
        `- [${cat.name}](${origin}/en/categories/${cat.id}/) (${counts[cat.id] ?? 0} tools): ${cat.description} · [Feed](${origin}/feeds/${cat.id}.xml)`,
    ),
    '',
    '## Curated collections',
    '',
    ...curatedCollections.map(
      (col) => `- [${col.title}](${origin}/en/collections/${col.slug}/): ${col.lead}`,
    ),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

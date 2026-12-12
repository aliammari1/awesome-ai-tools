import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../../lib/catalog';
import { pricingLabels } from '../../../lib/pricing';
import { SITE_HOST } from '../../../lib/site';
import { pngResponse, renderCard } from '../_card';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const { tools } = await getCatalog();
  return tools.map((tool) => ({ params: { tool: tool.id } }));
};

export const GET: APIRoute = async ({ params }) => {
  const { tools, categories } = await getCatalog();
  const tool = tools.find((entry) => entry.id === params.tool);
  if (!tool) return new Response('Not found', { status: 404 });
  const category = categories.find((entry) => entry.id === tool.category)?.name ?? tool.category;

  // The panel shows the same four facts as the tool page; unknown ones read "Not recorded".
  const rows = [
    { left: 'Pricing', right: tool.pricing ? pricingLabels[tool.pricing] : null },
    {
      left: 'Open source',
      right: tool.openSource === true ? 'Yes' : tool.openSource === false ? 'No' : null,
    },
    { left: 'Type', right: tool.subcategory?.name ?? category },
    { left: 'Last checked', right: tool.lastChecked ?? null },
  ];

  return pngResponse(
    await renderCard({
      kind: 'tool',
      title: tool.name,
      description: tool.description,
      rowsTitle: 'Recorded facts',
      rows,
      footer: `${SITE_HOST}/en/tools/${tool.id}/`,
    }),
  );
};

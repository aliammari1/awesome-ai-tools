import type { APIRoute } from 'astro';
import { getCatalog, recentTools } from '../../lib/catalog';
import { SITE_HOST } from '../../lib/site';
import { listRows, pngResponse, renderCard } from './_card';

export const prerender = true;

export const GET: APIRoute = async () => {
  const { tools, categories } = await getCatalog();
  return pngResponse(
    await renderCard({
      kind: 'home',
      title: `${tools.length} AI tools, plainly described.`,
      description: `An open catalog across ${categories.length} domains. No rankings, no sponsored slots.`,
      rowsTitle: 'Newest additions',
      rows: recentTools(tools, 4).map((tool) => listRows([tool], 1)[0]),
      footer: SITE_HOST,
    }),
  );
};

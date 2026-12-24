import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../../lib/catalog';
import { SITE_HOST } from '../../../lib/site';
import { listRows, pngResponse, renderCard } from '../_card';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const { categories } = await getCatalog();
  return categories.map((category) => ({ params: { category: category.id } }));
};

export const GET: APIRoute = async ({ params }) => {
  const { tools, categories } = await getCatalog();
  const category = categories.find((entry) => entry.id === params.category);
  if (!category) return new Response('Not found', { status: 404 });
  const members = tools.filter((tool) => tool.category === category.id);
  const count = members.length;
  return pngResponse(
    await renderCard({
      kind: 'category',
      title: category.name,
      description: category.description,
      rowsTitle: `${count} ${count === 1 ? 'tool' : 'tools'} · unranked`,
      rows: listRows(members),
      footer: `${SITE_HOST}/en/categories/${category.id}/`,
    }),
  );
};

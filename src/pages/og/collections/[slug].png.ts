import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../../lib/catalog';
import { curatedCollections } from '../../../lib/collections';
import { SITE_HOST } from '../../../lib/site';
import { listRows, pngResponse, renderCard } from '../_card';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () =>
  curatedCollections.map((collection) => ({ params: { slug: collection.slug } }));

export const GET: APIRoute = async ({ params }) => {
  const collection = curatedCollections.find((entry) => entry.slug === params.slug);
  if (!collection) return new Response('Not found', { status: 404 });
  const { tools } = await getCatalog();
  const members = tools.filter(collection.match);
  const count = members.length;
  return pngResponse(
    await renderCard({
      kind: 'collection',
      title: collection.title,
      description: collection.lead,
      rowsTitle: `${count} ${count === 1 ? 'tool' : 'tools'} · unranked`,
      rows: listRows(members),
      footer: `${SITE_HOST}/en/collections/${collection.slug}/`,
    }),
  );
};

import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { getCatalog, newestCatalogDate } from '../../../lib/catalog';
import { hubBySlug, hubs } from '../../../lib/hubs';
import { SITE_HOST } from '../../../lib/site';
import { listRows, pngResponse, renderCard } from '../_card';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () =>
  hubs.map((hub) => ({ params: { hub: hub.slug } }));

export const GET: APIRoute = async ({ params }) => {
  const hub = hubBySlug(params.hub ?? '');
  if (!hub) return new Response('Not found', { status: 404 });
  const { tools } = await getCatalog();
  const retired = (await getCollection('tools'))
    .map((entry) => ({ id: entry.id, ...entry.data }))
    .filter((tool) => tool.status !== 'listed');
  const members = hub.select({
    tools,
    retired: retired as never,
    newest: newestCatalogDate(tools),
  });
  const count = members.length;
  return pngResponse(
    await renderCard({
      kind: 'hub',
      title: hub.title,
      description: hub.lead,
      rowsTitle:
        count === 0
          ? 'No tool qualifies yet'
          : `${count} ${count === 1 ? 'tool' : 'tools'} · unranked`,
      rows:
        count === 0
          ? [
              { left: 'Recorded for', right: '0 tools' },
              { left: 'Needs', right: 'recorded data' },
            ]
          : listRows(members as never),
      footer: `${SITE_HOST}/en/hubs/${hub.slug}/`,
    }),
  );
};

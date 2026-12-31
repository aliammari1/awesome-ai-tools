import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../../lib/catalog';
import { SITE_HOST } from '../../../lib/site';
import { loadStacks, toolsForStack } from '../../../lib/stacks';
import { listRows, pngResponse, renderCard } from '../_card';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () =>
  loadStacks().map((stack) => ({ params: { slug: stack.slug } }));

export const GET: APIRoute = async ({ params }) => {
  const stack = loadStacks().find((entry) => entry.slug === params.slug);
  if (!stack) return new Response('Not found', { status: 404 });
  const { tools } = await getCatalog();
  const members = toolsForStack(stack, tools);
  return pngResponse(
    await renderCard({
      kind: 'stack',
      title: stack.title,
      description: stack.summary,
      rowsTitle: `${members.length} tools in this stack`,
      rows: listRows(members),
      footer: `${SITE_HOST}/en/stacks/${stack.slug}/`,
    }),
  );
};

import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../../lib/catalog';
import { guidedGoals } from '../../../lib/collections';
import { buildStartGoals, goalBySlug, toolsForGoal } from '../../../lib/hubs';
import { SITE_HOST } from '../../../lib/site';
import { listRows, pngResponse, renderCard } from '../_card';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () =>
  buildStartGoals(guidedGoals).map((goal) => ({ params: { goal: goal.id } }));

export const GET: APIRoute = async ({ params }) => {
  const goal = goalBySlug(buildStartGoals(guidedGoals), params.goal ?? '');
  if (!goal) return new Response('Not found', { status: 404 });
  const { tools } = await getCatalog();
  const members = toolsForGoal(tools, goal);
  const count = members.length;
  return pngResponse(
    await renderCard({
      kind: 'start',
      title: goal.title,
      description: goal.description,
      rowsTitle: `${count} ${count === 1 ? 'tool' : 'tools'} · unranked`,
      rows: listRows(members),
      footer: `${SITE_HOST}/en/start/${goal.id}/`,
    }),
  );
};

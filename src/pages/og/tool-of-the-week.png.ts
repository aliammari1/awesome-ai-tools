import type { APIRoute } from 'astro';
import { getCatalog } from '../../lib/catalog';
import { weeklyPicks } from '../../lib/editorial';
import { SITE_HOST } from '../../lib/site';
import { clip, pngResponse, renderCard } from './_card';

export const prerender = true;

/** Card for the newest Tool of the Week. Facts and the recorded reason only, never a ranking. */
export const GET: APIRoute = async () => {
  const { tools, categories } = await getCatalog();
  const pick = weeklyPicks()[0];
  const tool = pick && tools.find((entry) => entry.id === pick.toolId);
  if (!pick || !tool) {
    return pngResponse(
      await renderCard({
        kind: 'totw',
        eyebrow: 'Tool of the Week',
        title: 'Tool of the Week',
        description: 'One catalog entry a week, with the reason written down.',
        badges: ['Not an endorsement'],
        footer: `${SITE_HOST}/en/tool-of-the-week/`,
      }),
    );
  }
  const category = categories.find((entry) => entry.id === tool.category)?.name ?? tool.category;
  return pngResponse(
    await renderCard({
      kind: 'totw',
      title: tool.name,
      description: clip(
        pick.conflictOfInterest === 'declared' ? 'Disclosure: ' + pick.disclosure : pick.reason,
        96,
      ),
      rowsTitle: 'Tool of the Week',
      rows: [
        { left: 'Week', right: pick.week },
        { left: 'Type', right: category },
        { left: 'Status', right: pick.illustrativeSeed ? 'Illustrative' : 'Editor pick' },
        { left: 'Endorsement', right: 'None' },
      ],
      footer: `${SITE_HOST}/en/tool-of-the-week/`,
    }),
  );
};

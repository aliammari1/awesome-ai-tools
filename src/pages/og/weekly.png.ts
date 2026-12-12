import type { APIRoute } from 'astro';
import { getCatalog, newestCatalogDate } from '../../lib/catalog';
import { addedDate } from '../../lib/provenance.ts';
import { SITE_HOST } from '../../lib/site';
import { pngResponse, renderCard } from './_card';

export const prerender = true;

const DAY = 86_400_000;

/** Weekly update card: counts of real additions in the last 7 days of recorded dates. */
export const GET: APIRoute = async () => {
  const { tools } = await getCatalog();
  const newest = newestCatalogDate(tools);
  const since = new Date(Date.parse(newest) - 6 * DAY).toISOString().slice(0, 10);
  const added = tools.filter((tool) => {
    const date = addedDate(tool);
    return date !== null && date >= since && date <= newest;
  }).length;
  return pngResponse(
    await renderCard({
      kind: 'weekly',
      title: 'What changed this week',
      description: 'Additions and corrections, each linked to the commit that made it.',
      rowsTitle: `Data as of ${newest}`,
      rows: [
        { left: 'Added', right: `${added}` },
        { left: 'Window', right: `${since.slice(5)} to ${newest.slice(5)}` },
        { left: 'Tools listed', right: `${tools.length}` },
      ],
      footer: `${SITE_HOST}/en/changelog/`,
    }),
  );
};

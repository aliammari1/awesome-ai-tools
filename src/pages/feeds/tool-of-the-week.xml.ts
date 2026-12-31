import type { APIRoute } from 'astro';
import { getCatalog } from '../../lib/catalog';
import { weeklyPicks, weekEnd } from '../../lib/editorial';
import { TAG_AUTHORITY, dayToIso, renderAtom, tagId, type AtomEntry } from '../../lib/feeds';

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const { tools, categories } = await getCatalog();
  const origin = (site ?? new URL('https://' + TAG_AUTHORITY)).toString();
  const picks = weeklyPicks();
  const entries: AtomEntry[] = [];
  for (const pick of picks) {
    const tool = tools.find((t) => t.id === pick.toolId);
    if (!tool) continue;
    const category = categories.find((c) => c.id === tool.category);
    const coi =
      pick.conflictOfInterest === 'declared'
        ? ` Disclosure: ${pick.disclosure ?? 'conflict of interest declared'}.`
        : ' No conflict of interest declared.';
    entries.push({
      id: tagId('tool-of-the-week', pick.week),
      title: `Tool of the Week ${pick.week}: ${tool.name}`,
      updated: dayToIso(weekEnd(pick.week)),
      link: `https://${TAG_AUTHORITY}/en/tools/${tool.id}/`,
      related: `https://${TAG_AUTHORITY}/en/tool-of-the-week/`,
      category: category ? { term: category.id, label: category.name } : undefined,
      summary:
        (pick.illustrativeSeed ? 'Illustrative seed entry, not a real selection. ' : '') +
        pick.reason +
        coi +
        ' A selection is a documented editorial pick, not an endorsement or ranking.',
    });
  }
  const feed = {
    slug: 'tool-of-the-week',
    title: 'Awesome AI Tools: Tool of the Week',
    subtitle:
      'One catalog entry per week, chosen from recorded facts. Not an endorsement, cannot be bought.',
    selfPath: '/feeds/tool-of-the-week.xml',
    updated: entries[0]?.updated ?? dayToIso('2026-09-21'),
    entries,
  };
  return new Response(renderAtom(feed, origin), {
    headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' },
  });
};

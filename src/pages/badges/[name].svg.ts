import type { APIRoute, GetStaticPaths } from 'astro';
import { getCatalog } from '../../lib/catalog';
import { checkedBadge, listedBadge } from './_badge';

export const prerender = true;

/**
 * /badges/<tool-id>.svg          Listed on Awesome AI Tools (every listed tool)
 * /badges/<tool-id>-checked.svg  Source-checked <date> (only tools with a verification record)
 * Tools that are not listed have no badge, so stale embeds 404 instead of asserting a listing.
 */
export const getStaticPaths: GetStaticPaths = async () => {
  const { tools } = await getCatalog();
  const paths = new Map<string, { id: string; kind: 'listed' | 'checked' }>();
  const add = (name: string, id: string, kind: 'listed' | 'checked') => {
    if (paths.has(name) || name === 'listed')
      throw new Error(`Badge path collision for "${name}" (tool ${id})`);
    paths.set(name, { id, kind });
  };
  for (const tool of tools) {
    if (listedBadge(tool)) add(tool.id, tool.id, 'listed');
    if (checkedBadge(tool)) add(`${tool.id}-checked`, tool.id, 'checked');
  }
  return [...paths].map(([name, props]) => ({ params: { name }, props }));
};

export const GET: APIRoute = async ({ props }) => {
  const { tools } = await getCatalog();
  const { id, kind } = props as { id: string; kind: 'listed' | 'checked' };
  const tool = tools.find((entry) => entry.id === id);
  const svg = tool && (kind === 'checked' ? checkedBadge(tool) : listedBadge(tool));
  if (!svg) return new Response('Not found', { status: 404 });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
};
